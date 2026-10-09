import { urlFotoPublica } from './media-publica';

/**
 * Lógica pura de la tarjeta del mapa público (fotos y gesto de cierre). Sin DOM ni fetch, para poder
 * probarla. El dibujo vive en `lib/mapLogic.ts`.
 */

export interface FotoTarjeta {
  src: string;
  desc: string;
}

/** Fotos públicas de la ficha (§7.3) listas para mostrar. Descarta las que no tienen una ruta válida. */
export function fotosDeFicha(origenApi: string | null, fotos: unknown): FotoTarjeta[] {
  if (!Array.isArray(fotos)) return [];
  const lista: FotoTarjeta[] = [];
  for (const f of fotos) {
    const src = urlFotoPublica(origenApi, f?.url);
    if (src) lista.push({ src, desc: typeof f?.descripcion === 'string' ? f.descripcion : '' });
  }
  return lista;
}

/** Posición de la foto que sigue (+1) o la anterior (-1), dando la vuelta en los extremos. */
export function moverFoto(actual: number, total: number, paso: 1 | -1): number {
  if (total <= 0) return 0;
  return (actual + paso + total) % total;
}

/** "1/3". Con una sola foto (o ninguna) no hay contador. */
export function textoContadorFotos(actual: number, total: number): string {
  return total > 1 ? `${actual + 1}/${total}` : '';
}

/** Cuánto hay que arrastrar la hoja hacia abajo (en px) para que se cierre al soltar. */
export const UMBRAL_CIERRE_PX = 80;

export function arrastreCierra(inicioY: number, finalY: number): boolean {
  return finalY - inicioY >= UMBRAL_CIERRE_PX;
}

/** Ancho de la tarjeta de escritorio, y por debajo de este ancho de pantalla se usa la hoja. */
export const ANCHO_TARJETA_PX = 360;
export const CORTE_MOBILE_PX = 768;

export function esMobile(anchoVentana: number): boolean {
  return anchoVentana < CORTE_MOBILE_PX;
}
