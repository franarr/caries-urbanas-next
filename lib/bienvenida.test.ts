import { describe, expect, it } from 'vitest';
import { datosBienvenida, debeMostrarBienvenida, elegirAlAzar, idDeVideo, marcarBienvenidaVista, urlEmbed, urlMiniatura } from './bienvenida';

describe('elegirAlAzar', () => {
  it('elige hasta n elementos distintos sin tocar la lista', () => {
    const lista = [1, 2, 3, 4, 5];
    const elegidos = elegirAlAzar(lista, 3, () => 0.5);
    expect(elegidos).toHaveLength(3);
    expect(new Set(elegidos).size).toBe(3);
    expect(elegidos.every((x) => lista.includes(x))).toBe(true);
    expect(lista).toEqual([1, 2, 3, 4, 5]);
  });

  it('con menos elementos que n devuelve todos; con n <= 0, ninguno', () => {
    expect(elegirAlAzar(['a', 'b'], 6).sort()).toEqual(['a', 'b']);
    expect(elegirAlAzar(['a', 'b'], 0)).toEqual([]);
    expect(elegirAlAzar([], 3)).toEqual([]);
  });
});

describe('datosBienvenida', () => {
  const url = (props: Record<string, unknown> | null | undefined) => (props?.foto_id ? `/media/${props.foto_id}` : null);

  it('el total cuenta todos los puntos, con foto o sin ella', () => {
    const features = [{ properties: { foto_id: 1 } }, { properties: { foto_id: 0 } }, { properties: null }];
    expect(datosBienvenida(features, url).total).toBe(3);
  });

  it('las fotos salen solo de puntos con foto, sin repetir, hasta n', () => {
    const features = [1, 2, 2, 3, 0, 4, 5].map((id) => ({ properties: { foto_id: id } }));
    const { fotos } = datosBienvenida(features, url, 3);
    expect(fotos).toHaveLength(3);
    expect(new Set(fotos).size).toBe(3);
    expect(fotos.every((f) => /^\/media\/[1-5]$/.test(f))).toBe(true);
  });

  it('sin puntos: total 0 y sin fotos', () => {
    expect(datosBienvenida([], url)).toEqual({ total: 0, fotos: [] });
  });
});

describe('debeMostrarBienvenida', () => {
  it('la primera vez (sin marca) se abre', () => {
    expect(debeMostrarBienvenida(() => null)).toBe(true);
  });

  it('si ya se vio no se abre', () => {
    expect(debeMostrarBienvenida(() => '1')).toBe(false);
    expect(debeMostrarBienvenida(() => '')).toBe(false);
  });

  it('si el almacenamiento falla no se abre (no puede recordarla)', () => {
    expect(debeMostrarBienvenida(() => { throw new Error('SecurityError'); })).toBe(false);
  });

  it('después de marcarla ya no se abre', () => {
    const datos = new Map<string, string>();
    expect(debeMostrarBienvenida(() => datos.get('k') ?? null)).toBe(true);
    marcarBienvenidaVista((v) => datos.set('k', v));
    expect(debeMostrarBienvenida(() => datos.get('k') ?? null)).toBe(false);
  });
});

describe('marcarBienvenidaVista', () => {
  it('si escribir falla no propaga el error', () => {
    expect(() => marcarBienvenidaVista(() => { throw new Error('QuotaExceededError'); })).not.toThrow();
  });
});

describe('video', () => {
  it('acepta IDs de YouTube y rechaza el resto', () => {
    expect(idDeVideo('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(idDeVideo('  a_b-c1234XY ')).toBe('a_b-c1234XY');
    expect(idDeVideo(undefined)).toBeNull();
    expect(idDeVideo('')).toBeNull();
    expect(idDeVideo('corto')).toBeNull();
    expect(idDeVideo('https://youtu.be/dQw4w9WgXcQ')).toBeNull();
  });

  it('arma la miniatura y el embed sin cookies', () => {
    expect(urlMiniatura('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg');
    expect(urlMiniatura('dQw4w9WgXcQ', 'hqdefault')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(urlEmbed('dQw4w9WgXcQ')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&playsinline=1');
  });
});
