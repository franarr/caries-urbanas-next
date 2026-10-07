/** Largo máximo del enlace al SIEM que acepta el backend (§8.13). */
export const MAX_ENLACE_SIEM = 500;

/**
 * Enlace al expediente en el SIEM: vacío es `null` (sin enlace, o borrarlo en una edición); solo `http`/`https`
 * y hasta 500 caracteres. Mismo criterio que el backend, para avisar antes de un 400 (`javascript:`, `ftp:`
 * o texto suelto).
 */
export function normalizarEnlaceSiem(texto: string): { valor: string | null } | { error: string } {
  const t = texto.trim();
  if (t === '') return { valor: null };
  if (t.length > MAX_ENLACE_SIEM) return { error: `El enlace al SIEM no puede pasar de ${MAX_ENLACE_SIEM} caracteres.` };
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return { error: 'El enlace al SIEM no es una dirección válida. Tiene que empezar con http:// o https://.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { error: 'El enlace al SIEM tiene que empezar con http:// o https://.' };
  }
  return { valor: t };
}

/** Un `enlace_siem` solo se muestra como link si es `http`/`https` (nunca `javascript:`, aunque llegara así del backend). */
export function enlaceSiemSeguro(enlace: string | null | undefined): string | null {
  if (!enlace) return null;
  const r = normalizarEnlaceSiem(enlace);
  return 'valor' in r ? r.valor : null;
}
