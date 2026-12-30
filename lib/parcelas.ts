import type { GeoJSONSource, Map as MapaMapLibre } from 'maplibre-gl';

/**
 * Parcelas catastrales superpuestas en los mapas del panel donde se marca un punto (pedido del testeo del
 * 09/10/2026: "SOLO GRÁFICAMENTE sin datos ni nada", para ubicar el pin en la propiedad correcta).
 *
 * Los archivos salen de scripts/generar-parcelas.py: solo geometría, repartida en celdas de una grilla y en
 * un formato compacto (ver el script). El mapa pide las celdas que ve y solo con zoom cercano.
 */

/** Mismos valores que CELDA y ESCALA en scripts/generar-parcelas.py. */
export const CELDA_PARCELAS = 0.005;
export const ESCALA_PARCELAS = 1_000_000;
/** Desde este zoom se ven las parcelas: más lejos son ruido y obligarían a bajar media ciudad. */
export const ZOOM_MIN_PARCELAS = 16;
/** Tope de celdas por vista. Con el zoom mínimo una pantalla grande pide ~30. */
export const MAX_CELDAS_POR_VISTA = 60;
/** Una parcela va a la celda de su primer vértice: se pide un margen para no perder las que asoman del borde. */
const MARGEN_GRADOS = 0.0015;

const RUTA = '/data/parcelas';
export const ID_CAPA_PARCELAS = 'parcelas-linea';
const ID_FUENTE = 'parcelas';
export const COLOR_PARCELAS = '#6b7280';
export const COLOR_PARCELAS_SATELITE = '#ffffff';

export interface Limites { oeste: number; sur: number; este: number; norte: number; }

/** Esquina suroeste de la celda en millonésimas de grado, a partir de su nombre ("-12144_-6320"). */
function origenDe(clave: string): [number, number] {
  const [cx, cy] = clave.split('_').map(Number);
  return [Math.round(cx * CELDA_PARCELAS * ESCALA_PARCELAS), Math.round(cy * CELDA_PARCELAS * ESCALA_PARCELAS)];
}

/** Pasa una celda del formato compacto a features GeoJSON (sin propiedades). */
export function decodificarCeldaParcelas(clave: string, datos: { p: number[][][][] }): GeoJSON.Feature<GeoJSON.MultiPolygon>[] {
  const [ox, oy] = origenDe(clave);
  return datos.p.map((parcela) => ({
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'MultiPolygon',
      coordinates: parcela.map((poligono) =>
        poligono.map((plano) => {
          const anillo: GeoJSON.Position[] = [];
          let x = ox;
          let y = oy;
          for (let i = 0; i + 1 < plano.length; i += 2) {
            x += plano[i];
            y += plano[i + 1];
            anillo.push([x / ESCALA_PARCELAS, y / ESCALA_PARCELAS]);
          }
          if (anillo.length) anillo.push(anillo[0]);
          return anillo;
        }),
      ),
    },
  }));
}

/**
 * Celdas que cubren la vista (con margen) y que tienen parcelas. Devuelve `null` si son más que `max`:
 * la vista es demasiado amplia y no se pide nada.
 */
export function celdasDeLaVista(l: Limites, existentes: ReadonlySet<string>, max = MAX_CELDAS_POR_VISTA): string[] | null {
  const x0 = Math.floor((l.oeste - MARGEN_GRADOS) / CELDA_PARCELAS);
  const x1 = Math.floor((l.este + MARGEN_GRADOS) / CELDA_PARCELAS);
  const y0 = Math.floor((l.sur - MARGEN_GRADOS) / CELDA_PARCELAS);
  const y1 = Math.floor((l.norte + MARGEN_GRADOS) / CELDA_PARCELAS);
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > max) return null;
  const claves: string[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      const clave = `${x}_${y}`;
      if (existentes.has(clave)) claves.push(clave);
    }
  }
  return claves;
}

// Caché compartido por todos los mapas de la página: las celdas no cambian mientras se usa el panel.
let indice: Promise<Set<string>> | null = null;
const celdas = new Map<string, Promise<GeoJSON.Feature[]>>();

function cargarIndice(): Promise<Set<string>> {
  indice ??= fetch(`${RUTA}/indice.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((d: { celdas: string[] }) => new Set(d.celdas))
    .catch((e) => {
      indice = null; // reintentar en el próximo movimiento
      throw e;
    });
  return indice;
}

function cargarCelda(clave: string): Promise<GeoJSON.Feature[]> {
  let p = celdas.get(clave);
  if (!p) {
    p = fetch(`${RUTA}/${clave}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d) => decodificarCeldaParcelas(clave, d))
      .catch((e) => {
        celdas.delete(clave);
        throw e;
      });
    celdas.set(clave, p);
  }
  return p;
}

/** Prende o apaga las líneas (botón "Parcelas"). No hace nada si la capa todavía no existe. */
export function mostrarParcelas(map: MapaMapLibre, visible: boolean): void {
  if (map.getLayer(ID_CAPA_PARCELAS)) map.setLayoutProperty(ID_CAPA_PARCELAS, 'visibility', visible ? 'visible' : 'none');
}

/**
 * Agrega la capa (líneas finas, sin relleno ni interacción: los clics siguen yendo al mapa) y la mantiene
 * al día con la vista. Llamar en el `load` del mapa; `antesDe` deja las parcelas debajo de esa capa.
 * Si los archivos no están, el mapa sigue igual sin parcelas.
 */
export function agregarCapaParcelas(map: MapaMapLibre, antesDe?: string): void {
  if (map.getSource(ID_FUENTE)) return;
  map.addSource(ID_FUENTE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  map.addLayer(
    {
      id: ID_CAPA_PARCELAS,
      type: 'line',
      source: ID_FUENTE,
      minzoom: ZOOM_MIN_PARCELAS,
      paint: { 'line-color': COLOR_PARCELAS, 'line-width': ['interpolate', ['linear'], ['zoom'], ZOOM_MIN_PARCELAS, 0.7, 18, 1.4], 'line-opacity': 0.9 },
    },
    antesDe && map.getLayer(antesDe) ? antesDe : undefined,
  );

  let pedido = 0;
  let cerrado = false;
  map.once('remove', () => { cerrado = true; });
  const actualizar = () => {
    if (map.getZoom() < ZOOM_MIN_PARCELAS) return;
    const b = map.getBounds();
    const actual = ++pedido;
    cargarIndice()
      .then((existentes) => {
        const claves = celdasDeLaVista({ oeste: b.getWest(), sur: b.getSouth(), este: b.getEast(), norte: b.getNorth() }, existentes);
        if (!claves) return;
        return Promise.allSettled(claves.map(cargarCelda)).then((res) => {
          // Un movimiento posterior ya pidió su propia vista, o el mapa se cerró.
          if (actual !== pedido || cerrado) return;
          const features = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
          (map.getSource(ID_FUENTE) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features });
        });
      })
      .catch(() => { /* sin parcelas: el mapa funciona igual */ });
  };
  map.on('moveend', actualizar);
  actualizar();
}
