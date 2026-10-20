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

/**
 * Foto de portada según el listado (el pin trae `foto_id`, §7.1). `reservar` dice si la tarjeta se abre ya con el
 * recuadro de foto: sin `foto_id` en el pin (el listado no lo informa) se asume que hay foto; con `foto_id: null`, no hay.
 * `src` es la portada lista para pedir, o `null` si todavía no se sabe cuál es.
 */
export function fotoDeListado(origenApi: string | null, props: Record<string, unknown> | null | undefined): { reservar: boolean; src: string | null } {
  if (!props || !('foto_id' in props)) return { reservar: true, src: null };
  const id = props.foto_id;
  if (id === null || id === undefined || id === '') return { reservar: false, src: null };
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return { reservar: false, src: null };
  return { reservar: true, src: urlFotoPublica(origenApi, `/api/public/media/${n}`) };
}

export const OFFSET_TARJETA_PX = 14;
/** Alto del piquito del popup de MapLibre: se suma al offset entre el punto y la tarjeta. */
export const ALTO_PICO_POPUP_PX = 10;

/**
 * Escritorio: dónde poner el punto en pantalla para que la tarjeta, con su alto final, quede completa entre el margen
 * de arriba (debajo del buscador) y el de abajo, moviendo el mapa lo menos posible. Devuelve el lado del popup
 * (`top` = la tarjeta va debajo del punto, `bottom` = arriba) y `dy`, cuánto se corre el punto respecto del centro.
 */
export function planEncuadre(o: { alto: number; contAlto: number; top: number; bottom: number; offset?: number }): { anchor: 'top' | 'bottom'; dy: number } {
  const off = o.offset ?? OFFSET_TARJETA_PX;
  const centro = o.contAlto / 2;
  const rangos = {
    top: { min: o.top - off, max: o.contAlto - o.bottom - o.alto - off },
    bottom: { min: o.top + o.alto + off, max: o.contAlto - o.bottom + off },
  };
  const eleccion = (['top', 'bottom'] as const).map((anchor) => {
    const { min, max } = rangos[anchor];
    if (min > max) return { anchor, y: null as number | null, dist: Infinity };
    const y = Math.min(Math.max(centro, min), max);
    return { anchor, y, dist: Math.abs(y - centro) };
  });
  const mejor = eleccion[0].dist <= eleccion[1].dist ? eleccion[0] : eleccion[1];
  // Si no entra por ningún lado (tarjeta más alta que el espacio), arriba contra el margen.
  if (mejor.y === null) return { anchor: 'top', dy: rangos.top.min - centro };
  return { anchor: mejor.anchor, dy: mejor.y - centro };
}

/**
 * MapLibre descarta las propiedades en `null` al cargar el geojson, y después "sin foto" no se distingue de "el listado
 * no informa foto". Antes de dárselo al mapa, un `foto_id: null` pasa a `0` (que `fotoDeListado` lee como sin foto).
 */
export function marcarSinFoto(features: unknown): void {
  if (!Array.isArray(features)) return;
  for (const f of features) {
    const props = f?.properties;
    if (props && typeof props === 'object' && 'foto_id' in props && props.foto_id == null) props.foto_id = 0;
  }
}

/** Zoom por debajo del cual la tarjeta abierta se cierra (se abre en 16.5; más lejos que esto la tarjeta se ve desproporcionada). */
export const ZOOM_CIERRE_TARJETA = 14.5;

export function tarjetaDebeCerrarPorZoom(zoom: number): boolean {
  return zoom < ZOOM_CIERRE_TARJETA;
}

/**
 * Otros domicilios del caso (§8.4) desde las `properties` de un punto. Del geojson llegan como lista, pero
 * MapLibre entrega las propiedades de un punto clickeado con las listas pasadas a texto JSON: se aceptan las dos.
 */
export function direccionesAdicionalesDe(valor: unknown): string[] {
  let lista: unknown = valor;
  if (typeof valor === 'string') {
    try {
      lista = JSON.parse(valor);
    } catch {
      return [];
    }
  }
  return Array.isArray(lista) ? lista.filter((d): d is string => typeof d === 'string' && d.trim() !== '') : [];
}
