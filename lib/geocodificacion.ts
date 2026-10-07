import { CAJA_SANTA_FE } from './api-admin';

/**
 * Geocodificación con Mapbox (API de lugares v5) para el alta y la edición de relevamientos:
 * - directa: lo que se escribe en "Dirección" sugiere ubicaciones y, al elegir una, se coloca el pin;
 * - inversa: al hacer click en el mapa, se propone la dirección de ese punto.
 *
 * Es opcional: sin `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` el formulario funciona como antes
 * (dirección a mano y pin en el mapa). Ver .env.example.
 */

// Las variables NEXT_PUBLIC_* se reemplazan al compilar solo si se leen por su nombre completo.
export const MAPBOX_TOKEN: string | null = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() || null;

const GEOCODING_URL = 'https://api.mapbox.com/geocoding/v5/mapbox.places';

/** Centro de la ciudad: sesga los resultados hacia acá cuando hay calles homónimas en la caja. */
const PROXIMIDAD = '-60.7,-31.635';

/** Mínimo de caracteres para empezar a buscar (menos devuelve ruido y gasta pedidos). */
export const MIN_CARACTERES_BUSQUEDA = 3;

/** Texto bajo el mapa del alta/edición mientras no hay pin: cambia según haya o no búsqueda de direcciones. */
export function textoAyudaUbicacion(hayBuscador: boolean): string {
  return hayBuscador
    ? 'Hacé clic en el mapa o buscá la dirección más abajo.'
    : 'Hacé clic en el mapa para indicar la ubicación y agregá la dirección más abajo.';
}

export interface FeatureMapbox {
  id: string;
  place_name: string;
  place_type?: string[];
  text: string;
  /** Altura de la calle, solo en resultados de tipo `address`. */
  address?: string;
  center: [number, number]; // [lng, lat]
}

export interface SugerenciaDireccion {
  id: string;
  /** Lo que va al campo "Dirección": calle y altura, sin ciudad ni país (ej. "San Martín 1234"). */
  direccion: string;
  /** Texto completo para distinguir sugerencias en la lista. */
  detalle: string;
  lat: number;
  lng: number;
}

function parametros(token: string, extra: Record<string, string>): string {
  return new URLSearchParams({ access_token: token, language: 'es', country: 'ar', ...extra }).toString();
}

/** URL de búsqueda directa, acotada a la caja de Santa Fe (la misma que valida el guardado). */
export function urlBusqueda(texto: string, token: string): string {
  const caja = [CAJA_SANTA_FE.lngMin, CAJA_SANTA_FE.latMin, CAJA_SANTA_FE.lngMax, CAJA_SANTA_FE.latMax].join(',');
  return `${GEOCODING_URL}/${encodeURIComponent(texto.trim())}.json?${parametros(token, {
    types: 'address,poi',
    bbox: caja,
    proximity: PROXIMIDAD,
    autocomplete: 'true',
    limit: '5',
  })}`;
}

/** URL de geocodificación inversa: la dirección más cercana a un punto. */
export function urlInversa(lat: number, lng: number, token: string): string {
  return `${GEOCODING_URL}/${lng.toFixed(6)},${lat.toFixed(6)}.json?${parametros(token, { types: 'address', limit: '1' })}`;
}

/** "Calle altura" para resultados de tipo dirección; el nombre para el resto (lugares, comercios). */
export function direccionCorta(f: FeatureMapbox): string {
  if (f.place_type?.includes('address') && f.address) return `${f.text} ${f.address}`.trim();
  return f.text.trim();
}

export function aSugerencia(f: FeatureMapbox): SugerenciaDireccion {
  return { id: f.id, direccion: direccionCorta(f), detalle: f.place_name, lat: f.center[1], lng: f.center[0] };
}

async function pedir(url: string, signal?: AbortSignal): Promise<FeatureMapbox[]> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Mapbox respondió ${res.status}`);
  const data = (await res.json()) as { features?: FeatureMapbox[] };
  return data.features ?? [];
}

/** Sugerencias para lo escrito. Sin token o con texto corto devuelve lista vacía. */
export async function buscarDirecciones(texto: string, signal?: AbortSignal): Promise<SugerenciaDireccion[]> {
  if (!MAPBOX_TOKEN || texto.trim().length < MIN_CARACTERES_BUSQUEDA) return [];
  return (await pedir(urlBusqueda(texto, MAPBOX_TOKEN), signal)).map(aSugerencia);
}

/** Dirección del punto, o `null` si no hay token o Mapbox no encuentra una. */
export async function direccionDelPunto(lat: number, lng: number, signal?: AbortSignal): Promise<string | null> {
  if (!MAPBOX_TOKEN) return null;
  const [f] = await pedir(urlInversa(lat, lng, MAPBOX_TOKEN), signal);
  return f ? direccionCorta(f) : null;
}
