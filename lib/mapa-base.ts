import type { Map as MapaMapLibre } from 'maplibre-gl';
import { COLOR_PARCELAS, COLOR_PARCELAS_SATELITE, ID_CAPA_PARCELAS } from './parcelas';

/**
 * Vista satelital opcional de los mapas del panel.
 *
 * Por defecto usa la imagen satelital de 2017 que publica la Municipalidad en su servidor de mapas. Ahí mismo hay un
 * vuelo de drone de toda la ciudad (`sitmax:sf_completo`, 5 cm por píxel), mucho mejor, pero el servidor no lo tiene
 * preparado por teselas y tarda más de 18 s por recuadro: no se puede usar hasta que lo publiquen en caché.
 * Alternativa con licencia explícita de reutilización, pero de 2013: IGN, capa `mosaicos_vuelos`.
 * Con variables de entorno se puede cambiar por otro proveedor más actual, que suele pedir cuenta o clave y
 * tener condiciones propias. Ver .env.example.
 */
export interface FuenteSatelite {
  /** Plantilla de teselas XYZ (https://…/{z}/{x}/{y}.jpg) o WMS (con {bbox-epsg-3857}). */
  url: string;
  /** Texto de atribución que exige el proveedor. Sin atribución la fuente no se activa. */
  atribucion: string;
  /** Zoom máximo real de las teselas; por encima MapLibre amplía la última (borrosa pero sin errores 404). */
  maxZoom: number;
}

/** Valida la configuración. Devuelve `null` si falta algo o es insegura: mejor sin botón que con una fuente a medias. */
export function leerFuenteSatelite(url?: string, atribucion?: string, maxZoom?: string): FuenteSatelite | null {
  const u = url?.trim();
  const a = atribucion?.trim();
  if (!u || !a) return null;
  if (!/^https:\/\//i.test(u)) return null;
  if (!['{z}', '{x}', '{y}'].every((marca) => u.includes(marca))) return null;
  const mz = Number(maxZoom);
  return { url: u, atribucion: a, maxZoom: Number.isInteger(mz) && mz >= 1 && mz <= 22 ? mz : 19 };
}

const FUENTE_MUNICIPAL: FuenteSatelite = {
  url: 'https://geoserver.santafeciudad.gov.ar/geoserver/sitmax/wms?service=WMS&version=1.1.1&request=GetMap&layers=sitmax:infosat_2017&styles=&srs=EPSG:3857&bbox={bbox-epsg-3857}&width=256&height=256&format=image/jpeg',
  atribucion: 'Imagen 2017 · Municipalidad de Santa Fe',
  maxZoom: 19,
};

// Las variables NEXT_PUBLIC_* se reemplazan al compilar solo si se leen por su nombre completo, una por una.
export const FUENTE_SATELITE: FuenteSatelite = leerFuenteSatelite(
  process.env.NEXT_PUBLIC_SATELITE_URL,
  process.env.NEXT_PUBLIC_SATELITE_ATRIBUCION,
  process.env.NEXT_PUBLIC_SATELITE_MAXZOOM,
) ?? FUENTE_MUNICIPAL;

const ID_SATELITE = 'base-satelite';

/** Agrega la capa de imágenes, oculta, debajo de `antesDe` (la capa de puntos, para que los puntos queden encima). */
export function agregarCapaSatelite(map: MapaMapLibre, fuente: FuenteSatelite, antesDe?: string): void {
  if (map.getSource(ID_SATELITE)) return;
  map.addSource(ID_SATELITE, { type: 'raster', tiles: [fuente.url], tileSize: 256, maxzoom: fuente.maxZoom });
  map.addLayer(
    { id: ID_SATELITE, type: 'raster', source: ID_SATELITE, layout: { visibility: 'none' } },
    antesDe && map.getLayer(antesDe) ? antesDe : undefined,
  );
}

/** Muestra u oculta las imágenes. No hace nada si la capa todavía no existe. */
export function mostrarSatelite(map: MapaMapLibre, visible: boolean): void {
  if (map.getLayer(ID_SATELITE)) map.setLayoutProperty(ID_SATELITE, 'visibility', visible ? 'visible' : 'none');
  // Las líneas grises de las parcelas no se ven sobre la foto: ahí van en blanco.
  if (map.getLayer(ID_CAPA_PARCELAS)) map.setPaintProperty(ID_CAPA_PARCELAS, 'line-color', visible ? COLOR_PARCELAS_SATELITE : COLOR_PARCELAS);
}
