import { describe, expect, it } from 'vitest';
import { MAX_MEDIA_BYTES } from './media-form';
import { subirFotosDenuncia, validarFotoDenuncia } from './denuncia-foto';

const foto = (tipo = 'image/jpeg') => new Blob(['x'.repeat(10)], { type: tipo });

type Llamada = { url: string; init?: RequestInit };

/** `fetch` falso: contesta según una función y registra cada llamada. */
function fetchFalso(responder: (url: string, init: RequestInit | undefined, n: number) => Response | Promise<Response>) {
  const llamadas: Llamada[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    llamadas.push({ url, init });
    return responder(url, init, llamadas.length);
  }) as unknown as typeof fetch;
  return { fn, llamadas };
}

const presignOk = (token = 'tok-1') =>
  new Response(JSON.stringify({ token, url_subida: 'https://bucket.example/x?firma=1', metodo: 'PUT', content_type: 'image/jpeg' }), { status: 200 });

describe('validarFotoDenuncia', () => {
  it('acepta JPG, PNG y WebP', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(validarFotoDenuncia({ type, size: 1000 })).toBeNull();
  });

  it('rechaza PDF, otros tipos, vacías y pasadas de tamaño', () => {
    expect(validarFotoDenuncia({ type: 'application/pdf', size: 1000 })).not.toBeNull();
    expect(validarFotoDenuncia({ type: 'image/heic', size: 1000 })).not.toBeNull();
    expect(validarFotoDenuncia({ type: 'image/jpeg', size: 0 })).toMatch(/vacía/);
    expect(validarFotoDenuncia({ type: 'image/jpeg', size: MAX_MEDIA_BYTES + 1 })).toMatch(/10 MB/);
  });
});

describe('subirFotosDenuncia', () => {
  const URL_PRESIGN = 'https://api.example/api/public/denuncias/fotos/presign';

  it('pide `orden` 1..n, sin token en la primera y el mismo después, y devuelve el token', async () => {
    const { fn, llamadas } = fetchFalso((url) => (url === URL_PRESIGN ? presignOk('tok-1') : new Response(null, { status: 200 })));
    const r = await subirFotosDenuncia(URL_PRESIGN, [foto(), foto(), foto()], { fetchFn: fn });

    expect(r).toEqual({ token: 'tok-1', subidas: 3, fallidas: 0, sinAlmacenamiento: false });
    const presigns = llamadas.filter((l) => l.url === URL_PRESIGN).map((l) => JSON.parse(l.init!.body as string));
    expect(presigns.map((p) => p.orden)).toEqual([1, 2, 3]);
    expect(presigns[0]).not.toHaveProperty('token');
    expect(presigns[1].token).toBe('tok-1');
    expect(presigns[2].token).toBe('tok-1');
    expect(presigns[0]).toMatchObject({ tipo_contenido: 'image/jpeg', tamano_bytes: 10 });
  });

  it('el PUT al bucket lleva solo el Content-Type del presign: sin Authorization ni otras cabeceras', async () => {
    const { fn, llamadas } = fetchFalso((url) => (url === URL_PRESIGN ? presignOk() : new Response(null, { status: 200 })));
    await subirFotosDenuncia(URL_PRESIGN, [foto()], { fetchFn: fn });

    const put = llamadas.find((l) => l.url !== URL_PRESIGN)!;
    expect(put.init?.method).toBe('PUT');
    expect(put.init?.headers).toEqual({ 'Content-Type': 'image/jpeg' });
  });

  it('un 503 del presign corta el resto y avisa que no hay almacenamiento', async () => {
    const { fn, llamadas } = fetchFalso(() => new Response('{}', { status: 503 }));
    const r = await subirFotosDenuncia(URL_PRESIGN, [foto(), foto(), foto()], { fetchFn: fn });

    expect(r).toEqual({ token: null, subidas: 0, fallidas: 3, sinAlmacenamiento: true });
    expect(llamadas).toHaveLength(1);
  });

  it('una foto que falla no frena a las demás, y el token se conserva', async () => {
    let presigns = 0;
    const { fn } = fetchFalso((url) => {
      if (url === URL_PRESIGN) {
        presigns++;
        return presigns === 2 ? new Response('{}', { status: 429 }) : presignOk('tok-9');
      }
      return new Response(null, { status: 200 });
    });
    const r = await subirFotosDenuncia(URL_PRESIGN, [foto(), foto(), foto()], { fetchFn: fn });

    expect(r).toEqual({ token: 'tok-9', subidas: 2, fallidas: 1, sinAlmacenamiento: false });
  });

  it('si falla el PUT de la primera, las otras igual usan su token', async () => {
    let puts = 0;
    const { fn, llamadas } = fetchFalso((url) => {
      if (url === URL_PRESIGN) return presignOk('tok-5');
      puts++;
      return new Response(null, { status: puts === 1 ? 403 : 200 });
    });
    const r = await subirFotosDenuncia(URL_PRESIGN, [foto(), foto()], { fetchFn: fn });

    expect(r).toEqual({ token: 'tok-5', subidas: 1, fallidas: 1, sinAlmacenamiento: false });
    const segundo = JSON.parse(llamadas.filter((l) => l.url === URL_PRESIGN)[1].init!.body as string);
    expect(segundo.token).toBe('tok-5');
  });

  it('si no se subió ninguna, no hay token (la denuncia se manda sin fotos)', async () => {
    const { fn } = fetchFalso((url) => (url === URL_PRESIGN ? presignOk('tok-2') : new Response(null, { status: 403 })));
    const r = await subirFotosDenuncia(URL_PRESIGN, [foto(), foto()], { fetchFn: fn });

    expect(r).toEqual({ token: null, subidas: 0, fallidas: 2, sinAlmacenamiento: false });
  });

  it('un error de red cuenta como foto fallida', async () => {
    const fn = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
    const r = await subirFotosDenuncia(URL_PRESIGN, [foto()], { fetchFn: fn });

    expect(r).toEqual({ token: null, subidas: 0, fallidas: 1, sinAlmacenamiento: false });
  });

  it('informa el progreso', async () => {
    const { fn } = fetchFalso((url) => (url === URL_PRESIGN ? presignOk() : new Response(null, { status: 200 })));
    const visto: [number, number][] = [];
    await subirFotosDenuncia(URL_PRESIGN, [foto(), foto()], { fetchFn: fn, onProgreso: (a, t) => visto.push([a, t]) });

    expect(visto).toEqual([[1, 2], [2, 2]]);
  });
});
