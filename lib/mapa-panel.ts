import type { ExpressionSpecification, GeoJSONSource, Map as MapaMapLibre } from 'maplibre-gl';
import { API_URL } from './api-admin';

/**
 * Lo que el mapa del panel comparte con el público (límites de distritos y foto de portada), para que se lean
 * igual. Usa solo rutas públicas: no suma lecturas auditadas.
 */

/** Radio del punto según el zoom: de lejos no se tapan entre sí, de cerca se tocan fácil con el dedo. */
const PASOS_RADIO = [[11, 3], [13, 5], [15, 7.5], [18, 11]] as const;

/** `extra` agranda el punto en píxeles fijos (para el borde blanco por fuera del aro de patrimonio). */
export function radioPunto(extra = 0): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], ...PASOS_RADIO.flatMap(([zoom, radio]) => [zoom, radio + extra])] as unknown as ExpressionSpecification;
}

/** Tolerancia del toque alrededor de un punto, en píxeles. */
export const TOLERANCIA_TOQUE_PX = 12;

/** De los puntos que caen cerca del toque, el más próximo (en píxeles de pantalla). */
export function masCercano<T>(candidatos: readonly { item: T; x: number; y: number }[], x: number, y: number): T | null {
  let mejor: { item: T; d: number } | null = null;
  for (const c of candidatos) {
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (!mejor || d < mejor.d) mejor = { item: c.item, d };
  }
  return mejor?.item ?? null;
}

/** Id del caso → URL de su foto pública de portada. Los casos sin foto no están. */
export function fotosPorCaso(features: unknown, apiUrl: string): Map<number, string> {
  const fotos = new Map<number, string>();
  if (!Array.isArray(features)) return fotos;
  for (const f of features) {
    const id = Number(f?.id);
    const foto = f?.properties?.foto_id;
    if (Number.isInteger(id) && Number.isInteger(foto) && foto > 0) fotos.set(id, `${apiUrl}/public/media/${foto}`);
  }
  return fotos;
}

let fotos: Promise<Map<number, string>> | null = null;

/** Una sola descarga por visita. Si falla, los popups salen sin foto y se reintenta en el próximo. */
export function cargarFotosPorCaso(): Promise<Map<number, string>> {
  fotos ??= fetch(`${API_URL}/public/inmuebles.geojson`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d) => fotosPorCaso(d?.features, API_URL))
    .catch(() => {
      fotos = null;
      return new Map<number, string>();
    });
  return fotos;
}

const ID_DISTRITOS = 'distritos';
const LINEA_DISTRITOS = 'distritos-linea';
const NOMBRE_DISTRITOS = 'distritos-nombre';

/** Límites (debajo de `antesDe`) y nombres de los distritos. Sin red, el mapa queda igual que antes. */
export function agregarDistritos(map: MapaMapLibre, antesDe: string, satelite: () => boolean): void {
  if (map.getSource(ID_DISTRITOS)) return;
  map.addSource(ID_DISTRITOS, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer({ id: LINEA_DISTRITOS, type: 'line', source: ID_DISTRITOS, paint: { 'line-width': 1.6, 'line-dasharray': [4, 3] } }, antesDe);
  map.addLayer({
    id: NOMBRE_DISTRITOS,
    type: 'symbol',
    source: ID_DISTRITOS,
    maxzoom: 15,
    layout: { 'text-field': ['get', 'distrito'], 'text-font': ['Open Sans Bold'], 'text-size': 13, 'text-transform': 'uppercase', 'text-letter-spacing': 0.1 },
    paint: { 'text-halo-width': 2 },
  }); // el nombre va encima de los puntos: si no, lo tapan
  pintarDistritos(map, satelite());

  let cerrado = false;
  map.once('remove', () => { cerrado = true; });
  fetch(`${API_URL}/public/heatmap`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d && !cerrado) (map.getSource(ID_DISTRITOS) as GeoJSONSource | undefined)?.setData(d); })
    .catch(() => { /* sin distritos: el mapa funciona igual */ });
}

/** Sobre la foto satelital van en blanco; sobre el mapa de calles, en gris oscuro. */
export function pintarDistritos(map: MapaMapLibre, satelite: boolean): void {
  if (!map.getLayer(LINEA_DISTRITOS)) return;
  map.setPaintProperty(LINEA_DISTRITOS, 'line-color', satelite ? 'rgba(255,255,255,0.85)' : 'rgba(55,65,81,0.55)');
  map.setPaintProperty(NOMBRE_DISTRITOS, 'text-color', satelite ? 'white' : 'rgb(55,65,81)');
  map.setPaintProperty(NOMBRE_DISTRITOS, 'text-halo-color', satelite ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.9)');
}
