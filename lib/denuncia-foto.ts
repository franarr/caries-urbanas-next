import { MAX_MEDIA_BYTES } from './media-form';

/** El casillero `orden` del presign público va de 1 a 3: una denuncia no puede tener más (§7.6). */
export const MAX_FOTOS_DENUNCIA = 3;

/** Una foto de un vecino es JPG, PNG o WebP: nada de PDF (a diferencia del panel). */
export const TIPOS_FOTO_DENUNCIA = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Error para mostrar si el archivo no sirve como foto de denuncia, o `null`. */
export function validarFotoDenuncia(archivo: { type: string; size: number }): string | null {
  if (!(TIPOS_FOTO_DENUNCIA as readonly string[]).includes(archivo.type)) return 'Solo se pueden adjuntar fotos JPG, PNG o WebP.';
  if (archivo.size <= 0) return 'La foto está vacía.';
  if (archivo.size > MAX_MEDIA_BYTES) return `La foto pesa más de ${MAX_MEDIA_BYTES / 1024 / 1024} MB.`;
  return null;
}

export interface ResultadoSubidaFotos {
  /** UUID que une las fotos con la denuncia; `null` si no se subió ninguna (entonces no se manda). */
  token: string | null;
  subidas: number;
  fallidas: number;
  /** El `503` del presign: el bucket no está configurado. Es del entorno, así que no se insiste con el resto. */
  sinAlmacenamiento: boolean;
}

interface OpcionesSubida {
  onProgreso?: (actual: number, total: number) => void;
  fetchFn?: typeof fetch;
}

/**
 * Sube las fotos de una denuncia ciudadana (§7.6): presign anónimo (`orden` 1..n; sin `token` en la primera,
 * el mismo después) y `PUT` directo al bucket. El `PUT` va solo con el `Content-Type` del presign: ninguna
 * cabecera más, porque rompe la firma. Que una foto falle no frena a las demás, y la denuncia se envía igual.
 */
export async function subirFotosDenuncia(
  urlPresign: string,
  archivos: Blob[],
  { onProgreso, fetchFn = fetch }: OpcionesSubida = {},
): Promise<ResultadoSubidaFotos> {
  let token: string | null = null;
  let subidas = 0;
  let fallidas = 0;
  let sinAlmacenamiento = false;

  for (let i = 0; i < archivos.length; i++) {
    const archivo = archivos[i];
    onProgreso?.(i + 1, archivos.length);
    try {
      const respuesta: Response = await fetchFn(urlPresign, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orden: i + 1, tipo_contenido: archivo.type, tamano_bytes: archivo.size, ...(token ? { token } : {}) }),
      });
      if (respuesta.status === 503) {
        sinAlmacenamiento = true;
        fallidas += archivos.length - i;
        break;
      }
      if (!respuesta.ok) { fallidas++; continue; }
      const p: { token?: unknown; url_subida?: unknown; metodo?: string; content_type?: string } = await respuesta.json();
      if (typeof p?.url_subida !== 'string' || typeof p?.token !== 'string' || typeof p?.content_type !== 'string') { fallidas++; continue; }
      // El token ya existe aunque esta subida falle: las demás fotos tienen que usar el mismo.
      token ??= p.token;
      const subida = await fetchFn(p.url_subida, { method: p.metodo ?? 'PUT', headers: { 'Content-Type': p.content_type }, body: archivo });
      if (!subida.ok) { fallidas++; continue; }
      subidas++;
    } catch {
      fallidas++;
    }
  }

  return { token: subidas > 0 ? token : null, subidas, fallidas, sinAlmacenamiento };
}
