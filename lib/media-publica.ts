/** Dominio del backend (sin `/api`): las fotos públicas vienen como ruta relativa de la API (§7.3). */
export function origenDeApi(apiUrl: string): string | null {
  try {
    return new URL(apiUrl).origin;
  } catch {
    return null;
  }
}

/**
 * `src` de una foto pública. El backend manda `/api/public/media/<id>`; cualquier otra cosa (otra ruta, un
 * dominio ajeno, un `javascript:`) se descarta en vez de pasarla a un `<img>`. Devuelve `null` si no sirve.
 */
export function urlFotoPublica(origenApi: string | null, ruta: unknown): string | null {
  if (!origenApi || typeof ruta !== 'string' || !/^\/api\/public\/media\/\d+$/.test(ruta)) return null;
  return `${origenApi}${ruta}`;
}
