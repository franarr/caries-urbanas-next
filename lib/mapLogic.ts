import * as maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import { gsap } from 'gsap';
import { origenDeApi } from './media-publica';
import { siguienteMedicion, type AccionMedicion } from './medicion';
import { arrastreCierra, direccionesAdicionalesDe, ANCHO_TARJETA_PX, esMobile, fotoDeListado, fotosDeFicha, marcarSinFoto, moverFoto, tarjetaDebeCerrarPorZoom, ALTO_PICO_POPUP_PX, OFFSET_TARJETA_PX, planEncuadre, textoContadorFotos } from './tarjeta-publica';
import { MAX_FOTOS_DENUNCIA, subirFotosDenuncia, validarFotoDenuncia } from './denuncia-foto';
import { limpiarImagen } from './media-imagen';
import { contarPatrimoniales, contarVacancias, textoActualizado, topZonasConOtras } from './estadisticas-publicas';
import { casillaDistritoHtml, encabezadoLugaresHtml, filaDistritoHtml, filaZonaHtml, resultadoBusquedaHtml, resultadoLugarHtml } from './mapa-publico-html';
import { MIN_CARACTERES_BUSQUEDA, MAPBOX_TOKEN, buscarDirecciones, type SugerenciaDireccion } from './geocodificacion';
import { dentroDeSantaFe } from './api-admin';
import { colorDePuntos } from './mapa-publico-capas';
import { CHIPS_PUBLICOS } from './publico-config';
import { RECORRIDO_ACTIVO } from './funcionalidades';
import { EVENTO_ABRIR_BIENVENIDA, EVENTO_MAPA_LISTO, datosBienvenida, type DatosBienvenida } from './bienvenida';

// FIX PARA NEXT.JS TURBOPACK: Forzar la ruta del Web Worker
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://cariesbackend-production.up.railway.app/api';
const ORIGEN_API = origenDeApi(API_URL);

export function initMapApp() {
    /**
     * =====================================================
     * CARIES URBANAS — WebGIS v3.0 (API Real)
     * Observatorio Urbano · Santa Fe, Argentina
     * =====================================================
     */

    const CONFIG = {
        center: [-60.700, -31.630],
        zoom: 12.5,
        minZoom: 10,
        maxZoom: 18,
        geojsonPath: `${API_URL}/public/inmuebles.geojson`,
        heatmapPath: `${API_URL}/public/heatmap`,
        fichaPublicaPath: `${API_URL}/public/inmuebles`,
        denunciasPath: `${API_URL}/public/denuncias`,
        tileStyle: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
        satelliteTiles: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        districtCenters: {
            'TODOS':    { center: [-60.700, -31.630], zoom: 12.5 },
            'CENTRO':   { center: [-60.710, -31.648], zoom: 13.5 },
            'ESTE':     { center: [-60.685, -31.612], zoom: 13 },
            'OESTE':    { center: [-60.720, -31.610], zoom: 13 },
            'SUROESTE': { center: [-60.727, -31.655], zoom: 13.5 },
            'NOROESTE': { center: [-60.740, -31.582], zoom: 13 },
            'NORESTE':  { center: [-60.680, -31.585], zoom: 13 },
            'NORTE':    { center: [-60.712, -31.590], zoom: 13 },
            'LA COSTA': { center: [-60.660, -31.650], zoom: 12 }
        },
        // Mapeo de estado_registro de la API a colores y labels de la UI
        statusMap: {
            carga:       { color: '#E85D26', label: 'En carga',     chipLabel: 'En carga' },
            en_revision: { color: '#F9A825', label: 'En revisión',  chipLabel: 'En revisión' },
            confirmada:  { color: '#34A853', label: 'Confirmada',   chipLabel: 'Confirmadas' },
        } as Record<string, { color: string; label: string; chipLabel: string }>
    };

    const State = {
        map: null as any,
        geojson: null as any,
        heatmapData: null as any,
        activeDistricts: [] as string[],
        activeStatus: 'all',
        isMeasuring: false,
        measureFinished: false,
        measurePts: [] as any[],
        carouselIndex: 0,
        carouselTotal: 4
    };

    // ─── UTILITIES ───────────────────────────────────────
    function animateNum(el: any, target: number, dur = 1000) {
        if(!el) return;
        const start = parseInt(el.textContent) || 0;
        const diff = target - start;
        const startTime = performance.now();
        function step(now: number) {
            const p = Math.min((now - startTime) / dur, 1);
            const e = 1 - Math.pow(1 - p, 3);
            el.textContent = Math.round(start + diff * e);
            if (p < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
    }

    function getFiltered() {
        let features = State.geojson.features;
        if (State.activeDistricts.length > 0) {
            features = features.filter((f: any) => State.activeDistricts.includes(f.properties.distrito));
        }
        if (State.activeStatus !== 'all') {
            features = features.filter((f: any) => f.properties.estado_registro === State.activeStatus);
        }
        return { type: 'FeatureCollection', features };
    }

    // ─── MAP INIT ────────────────────────────────────────
    async function initMap() {
        State.map = new maplibregl.Map({
            container: 'map',
            style: CONFIG.tileStyle,
            center: CONFIG.center as any,
            zoom: CONFIG.zoom,
            minZoom: CONFIG.minZoom,
            maxZoom: CONFIG.maxZoom,
            attributionControl: false
        });
        State.map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
        return new Promise(r => State.map.on('load', r));
    }

    async function safeFetchJson(url: string, retries = 2, delay = 1000): Promise<any> {
        for (let i = 0; i <= retries; i++) {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 12000);
                const res = await fetch(url, { signal: controller.signal });
                clearTimeout(timeoutId);
                if (res.ok) {
                    return await res.json();
                }
            } catch (err) {
                if (i === retries) {
                    console.warn(`[API] No se pudo descargar ${url}:`, err);
                    return null;
                }
                await new Promise(r => setTimeout(r, delay));
            }
        }
        return null;
    }

    async function loadData() {
        const [geoJson, heatJson] = await Promise.all([
            safeFetchJson(CONFIG.geojsonPath),
            safeFetchJson(CONFIG.heatmapPath)
        ]);

        if (geoJson && geoJson.features) {
            marcarSinFoto(geoJson.features);
            State.geojson = geoJson;
        } else {
            console.warn('[API] Datos no disponibles temporalmente. Usando colección segura.');
            State.geojson = { type: 'FeatureCollection', features: [] };
        }

        if (heatJson) {
            State.heatmapData = heatJson;
        }
    }

    // ─── MAP LAYERS ──────────────────────────────────────
    function addSourcesAndLayers() {
        const map = State.map;

        map.addSource('satellite', {
            type: 'raster',
            tiles: [CONFIG.satelliteTiles],
            tileSize: 256
        });
        map.addLayer({
            id: 'satellite-layer',
            type: 'raster',
            source: 'satellite',
            layout: { visibility: 'visible' }
        }, map.getStyle().layers.find((l: any) => l.id.includes('water'))?.id);

        // Distritos del heatmap (polígonos reales del backend con peso normalizado)
        if (State.heatmapData) {
            map.addSource('distritos', { type: 'geojson', data: State.heatmapData });
            map.addLayer({
                id: 'distritos-fill',
                type: 'fill',
                source: 'distritos',
                paint: {
                    'fill-color': [
                        'interpolate', ['linear'], ['get', 'peso'],
                        0, 'rgba(232, 93, 38, 0.05)',
                        0.25, 'rgba(232, 93, 38, 0.12)',
                        0.5, 'rgba(232, 93, 38, 0.22)',
                        0.75, 'rgba(255, 122, 69, 0.35)',
                        1, 'rgba(255, 82, 82, 0.45)'
                    ],
                    'fill-opacity': 0.85
                }
            });
            map.addLayer({
                id: 'distritos-line',
                type: 'line',
                source: 'distritos',
                paint: { 'line-color': 'rgba(255,255,255,0.8)', 'line-width': 2, 'line-dasharray': [4, 3] }
            });
            map.addLayer({
                id: 'distritos-label',
                type: 'symbol',
                source: 'distritos',
                layout: {
                    'text-field': ['get', 'distrito'],
                    'text-font': ['Open Sans Bold'],
                    'text-size': 13,
                    'text-transform': 'uppercase',
                    'text-letter-spacing': 0.1
                },
                paint: {
                    'text-color': '#ffffff',
                    'text-halo-color': 'rgba(0,0,0,0.8)',
                    'text-halo-width': 2
                }
            });
        }

        map.addSource('caries-points', { type: 'geojson', data: State.geojson });
        map.addSource('caries-heat', { type: 'geojson', data: State.geojson });
        map.addSource('caries-clusters', { type: 'geojson', data: State.geojson, cluster: true, clusterMaxZoom: 14, clusterRadius: 50 });
        map.addSource('measure', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

        map.addLayer({
            id: 'heatmap',
            type: 'heatmap',
            source: 'caries-heat',
            maxzoom: 16,
            paint: {
                'heatmap-weight': 1,
                'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 15, 2],
                'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.15, 'rgba(232,93,38,0.08)', 0.35, 'rgba(232,93,38,0.25)', 0.55, 'rgba(255,122,69,0.45)', 0.75, 'rgba(255,170,110,0.65)', 1, 'rgba(255,220,180,0.9)'],
                'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 25, 14, 40, 16, 55],
                'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0.8, 14, 0.4, 16, 0]
            },
            layout: { visibility: 'none' }
        });

        map.addLayer({
            id: 'points',
            type: 'circle',
            source: 'caries-points',
            paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 3.5, 13, 6, 16, 10],
                // Un solo color para todos los puntos (el naranja de la marca, variable CSS --punto): el público no ve estados
                'circle-color': colorDePuntos(getComputedStyle(document.documentElement).getPropertyValue('--punto')),
                'circle-opacity': 0.95,
                // Solo un borde blanco fino, para que se distingan sobre el satélite. Patrimonio no se marca acá:
                // el aro de patrimonio es del panel admin.
                'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 2],
                'circle-stroke-color': 'rgba(255,255,255,0.6)'
            }
        });

        map.addLayer({
            id: 'clusters',
            type: 'circle',
            source: 'caries-clusters',
            filter: ['has', 'point_count'],
            paint: {
                'circle-color': ['step', ['get', 'point_count'], '#E85D26', 10, '#C44A1A', 30, '#9A3515'],
                'circle-radius': ['step', ['get', 'point_count'], 18, 10, 24, 30, 32],
                'circle-opacity': 0.9,
                'circle-stroke-width': 2,
                'circle-stroke-color': 'rgba(255,255,255,0.4)'
            },
            layout: { visibility: 'none' }
        });
        map.addLayer({
            id: 'cluster-count',
            type: 'symbol',
            source: 'caries-clusters',
            filter: ['has', 'point_count'],
            layout: { 'text-field': '{point_count_abbreviated}', 'text-font': ['Open Sans Bold'], 'text-size': 13, visibility: 'none' },
            paint: { 'text-color': '#ffffff' }
        });

        map.addLayer({ id: 'measure-fill', type: 'fill', source: 'measure', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#4AABB5', 'fill-opacity': 0.2 } });
        map.addLayer({ id: 'measure-line', type: 'line', source: 'measure', filter: ['==', '$type', 'LineString'], paint: { 'line-color': '#4AABB5', 'line-width': 3, 'line-dasharray': [3, 2] } });
        map.addLayer({ id: 'measure-pts', type: 'circle', source: 'measure', filter: ['==', '$type', 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#4AABB5', 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
    }

    function setupMapEvents() {
        const map = State.map;
        map.on('click', 'points', (e: any) => { if (!State.isMeasuring) openDetail(e.features[0]); });
        // Al alejar mucho el mapa la tarjeta quedaría enorme frente a los puntos: se cierra pasado cierto zoom.
        // Solo cuenta el zoom de la persona (rueda, pellizco, botones): el que hace la propia apertura de la tarjeta no trae `originalEvent`.
        map.on('zoom', (e: any) => {
            const abierta = currentPopup || document.body.classList.contains('detail-open');
            if (abierta && e.originalEvent && tarjetaDebeCerrarPorZoom(map.getZoom())) closeDetail();
        });
        // En mobile la hoja también se cierra tocando el mapa (en escritorio lo hace el popup solo).
        map.on('click', (e: any) => {
            if (State.isMeasuring || !esMobile(window.innerWidth)) return;
            if (document.getElementById('feature-detail')?.classList.contains('hidden')) return;
            const capas = ['points', 'clusters'].filter(id => map.getLayer(id));
            if (map.queryRenderedFeatures(e.point, { layers: capas }).length === 0) closeDetail();
        });
        map.on('click', 'clusters', (e: any) => {
            const clusterId = e.features[0].properties.cluster_id;
            map.getSource('caries-clusters').getClusterExpansionZoom(clusterId, (err: any, zoom: any) => {
                if (!err) map.easeTo({ center: e.features[0].geometry.coordinates, zoom: zoom + 1, duration: 600 });
            });
        });
        ['points', 'clusters'].forEach(layer => {
            map.on('mouseenter', layer, () => { if (!State.isMeasuring) map.getCanvas().style.cursor = 'pointer'; });
            map.on('mouseleave', layer, () => { if (!State.isMeasuring) map.getCanvas().style.cursor = ''; });
        });
    }

    function updateMapData() {
        const filtered = getFiltered();
        State.map.getSource('caries-points')?.setData(filtered);
        State.map.getSource('caries-heat')?.setData(filtered);
        State.map.getSource('caries-clusters')?.setData(filtered);
        updateChipCounts();
        checkEmptyState(filtered.features.length);
    }

    // ─── CHIP COUNTS ─────────────────────────────────────
    function updateChipCounts() {
        const all = State.geojson.features;
        document.querySelectorAll('.quick-filters .chip[data-status]').forEach((chip: any) => {
            const status = chip.dataset.status;
            let base = all;
            if (State.activeDistricts.length > 0) {
                base = all.filter((f: any) => State.activeDistricts.includes(f.properties.distrito));
            }
            const count = base.filter((f: any) => f.properties.estado_registro === status).length;
            const dot = chip.querySelector('.chip-dot');
            const labelText = CONFIG.statusMap[status]?.chipLabel || status;
            chip.innerHTML = '';
            if (dot) chip.appendChild(dot);
            chip.appendChild(document.createTextNode(`${labelText} · ${count}`));
            if (dot) chip.insertBefore(dot, chip.firstChild);
        });
    }

    // ─── EMPTY STATE TOAST ───────────────────────────────
    let emptyToastTimeout: any = null;
    /** Aviso corto abajo, al centro (sin resultados, ubicación no disponible…). */
    function avisar(texto: string | null) {
        let toast = document.getElementById('empty-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'empty-toast';
            toast.style.cssText = `position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#1A1A2E;color:white;padding:10px 20px;border-radius:100px;font-size:13px;font-weight:500;font-family:var(--font);z-index:200;box-shadow:0 4px 20px rgba(0,0,0,0.3);transition:opacity 0.3s;opacity:0;pointer-events:none;white-space:nowrap;`;
            document.body.appendChild(toast);
        }
        if (emptyToastTimeout) clearTimeout(emptyToastTimeout);
        if (texto) {
            toast.textContent = texto;
            toast.style.opacity = '1';
            emptyToastTimeout = setTimeout(() => { toast!.style.opacity = '0'; }, 3500);
        } else {
            toast.style.opacity = '0';
        }
    }
    function checkEmptyState(count: number) {
        avisar(count === 0 ? 'Sin resultados con los filtros actuales' : null);
    }

    // ─── UI COMPONENTS ───────────────────────────────────
    /** Marca del lugar buscado o de la ubicación del dispositivo: una sola a la vez. */
    let marcaLugar: maplibregl.Marker | null = null;
    function marcarLugar(lng: number, lat: number, clase: string, zoom: number) {
        marcaLugar?.remove();
        const el = document.createElement('div');
        el.className = clase;
        marcaLugar = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(State.map);
        State.map.flyTo({ center: [lng, lat], zoom, duration: 1200 });
    }

    function setupSearch() {
        const input = document.getElementById('search-input') as HTMLInputElement;
        const results = document.getElementById('search-results');
        if(!input || !results) return;

        // Además de los relevamientos, cualquier dirección de la ciudad (pedido del 08/10: "ver qué hay a mi
        // alrededor"). Solo con NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN; sin él el buscador busca solo en los datos.
        let lugares: SugerenciaDireccion[] = [];
        let pedidoLugares: AbortController | null = null;
        let esperaLugares: ReturnType<typeof setTimeout> | null = null;

        const pintar = (q: string) => {
            const matches = State.geojson.features
                .filter((f: any) =>
                    (f.properties.direccion || '').toLowerCase().includes(q) ||
                    (f.properties.nombre || '').toLowerCase().includes(q) ||
                    (f.properties.distrito || '').toLowerCase().includes(q) ||
                    // Los otros domicilios del caso (§8.4) también lo encuentran.
                    direccionesAdicionalesDe(f.properties.direcciones_adicionales).some((d) => d.toLowerCase().includes(q)) ||
                    String(f.properties.nro_relevamiento).includes(q)
                )
                .slice(0, 10);
            if (!matches.length && !lugares.length) { results.classList.add('hidden'); results.innerHTML = ''; return; }

            // El texto viene de los datos: se arma con escapeHtml (lib/mapa-publico-html)
            results.innerHTML = matches.map((f: any) => resultadoBusquedaHtml({
                id: f.id,
                nro: f.properties.nro_relevamiento,
                texto: f.properties.direccion || f.properties.nombre,
                distrito: f.properties.distrito,
            })).join('') + (lugares.length ? encabezadoLugaresHtml() + lugares.map((l, i) => resultadoLugarHtml({ indice: i, texto: l.direccion, detalle: l.detalle })).join('') : '');
            results.classList.remove('hidden');

            results.querySelectorAll('.search-result-item[data-id]').forEach((item: any) => {
                item.addEventListener('click', () => {
                    const feat = State.geojson.features.find((f: any) => String(f.id) === item.dataset.id);
                    if (feat) { openDetail(feat); State.map.flyTo({ center: feat.geometry.coordinates, zoom: 16, duration: 1200 }); }
                    results.classList.add('hidden'); input.value = '';
                });
            });
            results.querySelectorAll<HTMLElement>('.search-result-item[data-lugar]').forEach((item) => {
                item.addEventListener('click', () => {
                    const lugar = lugares[Number(item.dataset.lugar)];
                    if (lugar) marcarLugar(lugar.lng, lugar.lat, 'marca-lugar', 16.5);
                    results.classList.add('hidden'); input.value = '';
                });
            });
        };

        input.addEventListener('input', () => {
            const q = input.value.trim().toLowerCase();
            lugares = [];
            pedidoLugares?.abort();
            if (esperaLugares) clearTimeout(esperaLugares);
            if (q.length < 2) { results.classList.add('hidden'); results.innerHTML = ''; return; }
            pintar(q);
            if (!MAPBOX_TOKEN || q.length < MIN_CARACTERES_BUSQUEDA) return;
            // Se espera a que se deje de tipear: cada pedido a Mapbox se cobra.
            esperaLugares = setTimeout(() => {
                const ctrl = new AbortController();
                pedidoLugares = ctrl;
                buscarDirecciones(input.value, ctrl.signal)
                    .then((r) => {
                        if (ctrl.signal.aborted) return;
                        lugares = r;
                        pintar(input.value.trim().toLowerCase());
                    })
                    .catch(() => { /* sin sugerencias de direcciones: quedan los relevamientos */ });
            }, 350);
        });
        document.addEventListener('click', (e: any) => { if (!e.target.closest('#top-ui')) results.classList.add('hidden'); });
    }

    /** "Mi ubicación": centra el mapa en el dispositivo para ver qué relevamientos hay alrededor. */
    function setupUbicacion() {
        const boton = document.getElementById('fab-ubicacion') as HTMLButtonElement | null;
        if (!boton) return;
        if (!('geolocation' in navigator)) { boton.closest('.fab-item')?.remove(); return; }
        boton.addEventListener('click', () => {
            boton.classList.add('fab-cargando');
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    boton.classList.remove('fab-cargando');
                    const { latitude: lat, longitude: lng } = pos.coords;
                    if (!dentroDeSantaFe(lat, lng)) { avisar('Tu ubicación queda fuera de la ciudad de Santa Fe.'); return; }
                    marcarLugar(lng, lat, 'marca-ubicacion', 15.5);
                },
                (err) => {
                    boton.classList.remove('fab-cargando');
                    avisar(err.code === err.PERMISSION_DENIED ? 'No diste permiso para usar tu ubicación.' : 'No se pudo obtener tu ubicación.');
                },
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
            );
        });
    }

    function setupStatusChips() {
        document.querySelectorAll('.quick-filters .chip[data-status]').forEach((c: any) => {
            c.addEventListener('click', () => {
                const status = c.dataset.status;
                if (State.activeStatus === status) {
                    State.activeStatus = 'all';
                    c.classList.remove('chip-active');
                } else {
                    State.activeStatus = status;
                    document.querySelectorAll('.quick-filters .chip[data-status]').forEach((x: any) => x.classList.toggle('chip-active', x === c));
                }
                updateMapData(); updateStats();
            });
        });
        // Set initial counts
        updateChipCounts();
    }

    function setupLayersModal() {
        document.querySelectorAll('input[name="base-map"]').forEach((radio: any) => {
            radio.addEventListener('change', (e: any) => {
                const isSat = e.target.value === 'satellite';
                State.map.setLayoutProperty('satellite-layer', 'visibility', isSat ? 'visible' : 'none');

                const baseLayers = State.map.getStyle().layers;
                baseLayers.forEach((layer: any) => {
                    const ownLayers = ['satellite-layer','distritos-fill','distritos-line','distritos-label',
                        'heatmap','points','clusters','cluster-count','measure-fill','measure-line',
                        'measure-pts','highlight-ring'];
                    if (!ownLayers.includes(layer.id)) {
                        State.map.setLayoutProperty(layer.id, 'visibility', isSat ? 'none' : 'visible');
                    }
                });
            });
        });

        document.getElementById('layer-heatmap')?.addEventListener('change', (e: any) => {
            State.map.setLayoutProperty('heatmap', 'visibility', e.target.checked ? 'visible' : 'none');
        });
        document.getElementById('layer-clusters')?.addEventListener('change', (e: any) => {
            const isChecked = e.target.checked;
            const v = isChecked ? 'visible' : 'none';
            State.map.setLayoutProperty('clusters', 'visibility', v);
            State.map.setLayoutProperty('cluster-count', 'visibility', v);
            
            const ptsVis = isChecked ? 'none' : 'visible';
            State.map.setLayoutProperty('points', 'visibility', ptsVis);
        });
        document.getElementById('layer-districts')?.addEventListener('change', (e: any) => {
            const v = e.target.checked ? 'visible' : 'none';
            if (State.heatmapData) {
                State.map.setLayoutProperty('distritos-fill', 'visibility', v);
                State.map.setLayoutProperty('distritos-line', 'visibility', v);
                State.map.setLayoutProperty('distritos-label', 'visibility', v);
            }
        });
    }

    function setupFiltersModal() {
        const container = document.getElementById('district-checkboxes');
        if (!container) return;
        
        const districts = [...new Set(State.geojson.features.map((f: any) => f.properties.distrito).filter(Boolean))].sort() as string[];
        State.activeDistricts = [...districts];
        
        container.innerHTML = districts.map((d) => casillaDistritoHtml(d)).join('');

        container.querySelectorAll('.dist-check').forEach((chk: any) => {
            chk.addEventListener('change', () => {
                State.activeDistricts = Array.from(container.querySelectorAll('.dist-check:checked')).map((c: any) => c.value);
                updateMapData(); 
                updateStats();
            });
        });
    }

    // ─── RIGHT SIDEBAR & FABs ──────────────────────────────
    function setupSidebar() {
        document.getElementById('fab-layers')?.addEventListener('click', () => openModal('modal-layers'));
        document.getElementById('fab-participate')?.addEventListener('click', () => openModal('modal-participate'));
        document.getElementById('fab-info')?.addEventListener('click', () => openModal('modal-info'));
        document.getElementById('info-ver-bienvenida')?.addEventListener('click', () => {
            closeModal(document.getElementById('modal-info'));
            window.dispatchEvent(new Event(EVENTO_ABRIR_BIENVENIDA));
        });

        const btnMeasure = document.getElementById('fab-measure');
        // La regla activa o desactiva la herramienta; la cruz de la barra la cierra y borra la medición en un solo toque.
        const aplicarMedicion = (accion: AccionMedicion) => {
            const { activa } = siguienteMedicion(State.isMeasuring, accion);
            const bar = document.getElementById('measure-bar');
            const mapEl = document.getElementById('map');
            if (!bar || !mapEl) return;
            if (activa === State.isMeasuring) return;
            State.isMeasuring = activa;
            btnMeasure?.classList.toggle('active', activa);

            if (activa) {
                bar.classList.remove('hidden');
                document.getElementById('measure-banner')?.classList.remove('hidden');
                mapEl.classList.add('measure-cursor');
                const measureText = document.getElementById('measure-text');
                if(measureText) measureText.textContent = 'Clic en el mapa para medir';
                State.measurePts = []; State.measureFinished = false; updateMeasure();
                State.map.on('click', handleMeasureClick);
            } else {
                bar.classList.add('hidden');
                document.getElementById('measure-banner')?.classList.add('hidden');
                mapEl.classList.remove('measure-cursor');
                State.map.off('click', handleMeasureClick);
                clearMeasure();
            }
        };
        btnMeasure?.addEventListener('click', (e) => {
            e.stopPropagation();
            aplicarMedicion('regla');
        });
        document.getElementById('measure-clear')?.addEventListener('click', (e) => {
            e.stopPropagation();
            aplicarMedicion('cruz');
        });
        document.getElementById('measure-finish')?.addEventListener('click', () => {
            const textEl = document.getElementById('measure-text');
            if(!textEl) return;
            if (State.measurePts.length >= 3) {
                State.measureFinished = true;
                updateMeasure();
                const area = turf.area(turf.polygon([[...State.measurePts, State.measurePts[0]]]));
                const areaText = area >= 10000 ? `${(area / 10000).toFixed(2)} ha` : `${area.toFixed(1)} m²`;
                textEl.textContent = `✅ Área: ${areaText}`;
            } else if (State.measurePts.length === 2) {
                State.measureFinished = true;
                updateMeasure();
                const dist = turf.length(turf.lineString(State.measurePts), { units: 'meters' });
                const distText = dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${dist.toFixed(1)} m`;
                textEl.textContent = `✅ Distancia: ${distText}`;
            }
        });

        document.getElementById('btn-open-stats')?.addEventListener('click', () => { updateStats(); openModal('modal-stats'); });
    }

    // ─── MEASURE LOGIC ───────────────────────────────────
    function handleMeasureClick(e: any) {
        if (!State.isMeasuring || State.measureFinished) return;
        State.measurePts.push([e.lngLat.lng, e.lngLat.lat]);
        updateMeasure(); updateMeasureText();
    }
    function updateMeasure() {
        const feats: any[] = [];
        State.measurePts.forEach(c => feats.push({ type: 'Feature', geometry: { type: 'Point', coordinates: c } }));
        
        let lineCoords = [...State.measurePts];
        if (State.measureFinished && State.measurePts.length >= 3) {
            lineCoords.push(State.measurePts[0]);
        }
        if (lineCoords.length >= 2) {
            feats.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: lineCoords } });
        }
        if (State.measurePts.length >= 3) {
            feats.push({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...State.measurePts, State.measurePts[0]]] } });
        }
        State.map.getSource('measure')?.setData({ type: 'FeatureCollection', features: feats });
    }
    function updateMeasureText() {
        if (State.measureFinished) return;
        const el = document.getElementById('measure-text');
        if(!el) return;
        if (State.measurePts.length < 2) { el.textContent = `${State.measurePts.length} punto(s) — clic para agregar`; return; }
        const dist = turf.length(turf.lineString(State.measurePts), { units: 'meters' });
        let text = dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${dist.toFixed(1)} m`;
        if (State.measurePts.length >= 3) {
            const area = turf.area(turf.polygon([[...State.measurePts, State.measurePts[0]]]));
            text += area >= 10000 ? ` · ${(area / 10000).toFixed(2)} ha` : ` · ${area.toFixed(1)} m²`;
        }
        el.textContent = `📏 ${text} (${State.measurePts.length} vértices)`;
    }
    function clearMeasure() {
        State.measurePts = []; 
        State.measureFinished = false;
        updateMeasure();
        const el = document.getElementById('measure-text');
        if(el) el.textContent = 'Clic en el mapa para medir';
    }

    // ─── FEATURE DETAIL ──────────────────────────────────
    let currentPopup: any = null;
    // Cada apertura de la tarjeta lleva un número: si llega la ficha de un lote que ya no está abierto, se descarta.
    let detalleSeq = 0;

    const sinMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /**
     * Cierra un bloque de la tarjeta con una transición de alto de ~200ms (nunca de golpe). Con "reducir movimiento"
     * solo se desvanece y después desaparece. `alTerminar` corre al final.
     */
    function colapsarSuave(el: HTMLElement, alTerminar: () => void) {
        if (el.offsetHeight === 0) { alTerminar(); return; }
        const fin = () => { el.classList.remove('detail-colapsando', 'detail-desvaneciendo'); el.style.removeProperty('height'); alTerminar(); };
        if (sinMovimiento()) {
            el.classList.add('detail-desvaneciendo');
            setTimeout(fin, 200);
            return;
        }
        el.style.height = `${el.offsetHeight}px`;
        void el.offsetHeight;
        el.classList.add('detail-colapsando');
        el.style.height = '0px';
        setTimeout(fin, 220);
    }

    // ─── Fotos de la tarjeta ─────────────────────────────
    // Cada pedido de imagen lleva un número: si se abre otro lote o se cambia de foto, los eventos viejos se descartan.
    let pedidoFoto = 0;
    let fotoFallida = '';
    let fotosLote: { src: string; desc: string }[] = [];
    let indiceFoto = 0;

    function elementosFoto() {
        return {
            cont: document.getElementById('detail-image-container'),
            img: document.getElementById('detail-image') as HTMLImageElement | null,
            cap: document.getElementById('detail-image-caption'),
            cnt: document.getElementById('detail-image-count'),
            prev: document.getElementById('detail-image-prev'),
            next: document.getElementById('detail-image-next'),
        };
    }

    /** Deja el recuadro de foto sin nada y oculto (sin transición). */
    function ocultarFotoYa() {
        const { cont, img, cap, cnt, prev, next } = elementosFoto();
        if (!cont || !img) return;
        cont.classList.remove('detail-photo--on', 'detail-photo--cargando', 'detail-colapsando', 'detail-desvaneciendo');
        cont.style.removeProperty('height');
        img.classList.remove('detail-photo-img--lista');
        img.removeAttribute('src');
        img.onclick = null;
        cap?.classList.remove('detail-photo-caption--on');
        cnt?.classList.remove('detail-photo-count--on');
        prev?.classList.remove('detail-photo-nav--on');
        next?.classList.remove('detail-photo-nav--on');
        if (prev) prev.onclick = null;
        if (next) next.onclick = null;
    }

    /** Sin foto (o la foto falló): el recuadro se cierra con una transición de alto suave. */
    function cerrarFotoSuave() {
        const { cont } = elementosFoto();
        if (!cont || !cont.classList.contains('detail-photo--on')) return;
        const mio = pedidoFoto;
        colapsarSuave(cont, () => { if (mio === pedidoFoto) ocultarFotoYa(); });
    }

    function precargarSiguienteFoto() {
        if (fotosLote.length < 2) return;
        // Prioridad normal: no compite con la foto que se está viendo.
        const sig = new Image();
        sig.decoding = 'async';
        sig.src = fotosLote[moverFoto(indiceFoto, fotosLote.length, 1)].src;
    }

    /** Pide una imagen: la foto visible va con prioridad alta y sin lazy; el recuadro pasa por gris y aparece con un fundido. */
    function cargarFoto(src: string) {
        const { cont, img } = elementosFoto();
        if (!cont || !img) return;
        const mio = ++pedidoFoto;
        cont.classList.add('detail-photo--cargando');
        img.classList.remove('detail-photo-img--lista');
        img.onload = () => {
            if (mio !== pedidoFoto) return;
            cont.classList.remove('detail-photo--cargando');
            img.classList.add('detail-photo-img--lista');
            precargarSiguienteFoto();
        };
        img.onerror = () => {
            if (mio !== pedidoFoto) return;
            fotoFallida = src;
            cerrarFotoSuave();
        };
        img.loading = 'eager';
        img.decoding = 'async';
        img.fetchPriority = 'high';
        img.src = src;
    }

    /**
     * Al abrir la tarjeta, con lo que trae el pin (`foto_id`): si hay foto, el recuadro 16:9 ya queda reservado, con la
     * animación de carga, y la portada empieza a pedirse enseguida. Sin foto, no hay recuadro.
     */
    function iniciarFotoDetalle(props: any) {
        pedidoFoto++;
        fotoFallida = '';
        fotosLote = [];
        indiceFoto = 0;
        ocultarFotoYa();
        const { cont, img } = elementosFoto();
        if (!cont || !img) return;
        const { reservar, src } = fotoDeListado(ORIGEN_API, props);
        if (!reservar) return;
        cont.classList.add('detail-photo--on', 'detail-photo--cargando');
        if (src) cargarFoto(src);
    }

    /**
     * Fotos públicas del lote (§7.3), cuando llega la ficha. `fotos` es `[]` si no hay: el recuadro reservado se cierra.
     * Con más de una hay contador "1/3" y flechas. Si la portada ya se está pidiendo, no se vuelve a pedir.
     */
    function mostrarFotosDetalle(fotos: any) {
        const { cont, img, cap, cnt, prev, next } = elementosFoto();
        if (!cont || !img) return;

        const lista = fotosDeFicha(ORIGEN_API, fotos);
        fotosLote = lista;
        indiceFoto = 0;
        if (lista.length === 0 || lista[0].src === fotoFallida) { cerrarFotoSuave(); return; }

        const pintar = (conservar: boolean) => {
            const actual = lista[indiceFoto];
            img.alt = actual.desc || 'Vista del inmueble';
            if (cap) {
                cap.textContent = actual.desc;
                cap.classList.toggle('detail-photo-caption--on', !!actual.desc);
            }
            if (cnt) {
                cnt.textContent = textoContadorFotos(indiceFoto, lista.length);
                cnt.classList.toggle('detail-photo-count--on', lista.length > 1);
            }
            if (conservar) {
                // La portada ya está en camino (o ya llegó): se deja como está.
                if (img.complete && img.naturalWidth > 0) {
                    cont.classList.remove('detail-photo--cargando');
                    img.classList.add('detail-photo-img--lista');
                    precargarSiguienteFoto();
                }
                return;
            }
            cargarFoto(actual.src);
        };
        const mover = (paso: 1 | -1) => { indiceFoto = moverFoto(indiceFoto, lista.length, paso); pintar(false); };

        img.onclick = lista.length > 1 ? () => mover(1) : null;
        if (prev) { prev.onclick = () => mover(-1); prev.classList.toggle('detail-photo-nav--on', lista.length > 1); }
        if (next) { next.onclick = () => mover(1); next.classList.toggle('detail-photo-nav--on', lista.length > 1); }
        // Si el pin no traía foto pero la ficha sí, el recuadro aparece recién ahora.
        cont.classList.add('detail-photo--on');
        pintar(img.getAttribute('src') === lista[0].src);
    }

    async function openDetail(feat: any) {
        const seq = ++detalleSeq;
        const p = feat.properties;
        const featureId = feat.id; // El id está a nivel Feature, no en properties
        const detailEl = document.getElementById('feature-detail');
        if(!detailEl) return;
        // Una tarjeta abierta se cierra antes de armar la nueva: así se mide ya con su alto final.
        if (currentPopup) { currentPopup.remove(); currentPopup = null; }

        const statusInfo = CONFIG.statusMap[p.estado_registro] || { color: '#E85D26', label: p.estado_registro };
        
        // El estado (en carga, en revisión, confirmada) solo se muestra con NEXT_PUBLIC_PUBLICO_CHIPS=1. Apagado,
        // no hay pastilla de estado y el rótulo del lote usa el color de los puntos, no el del estado.
        const colorRotulo = CHIPS_PUBLICOS ? statusInfo.color : colorDePuntos(getComputedStyle(document.documentElement).getPropertyValue('--punto'));

        const badge = document.getElementById('detail-badge');
        if(badge) {
            badge.textContent = `Relevamiento #${p.nro_relevamiento || '—'}`;
            badge.style.background = `${colorRotulo}18`;
            badge.style.color = colorRotulo;
        }

        const statusPill = document.getElementById('detail-status-pill');
        if (statusPill) {
            statusPill.classList.toggle('detail-status-pill--on', CHIPS_PUBLICOS);
            if (CHIPS_PUBLICOS) {
                statusPill.textContent = statusInfo.label.toUpperCase();
                statusPill.style.background = `${statusInfo.color}18`;
                statusPill.style.color = statusInfo.color;
            } else {
                statusPill.textContent = '';
            }
        }

        const setTxt = (id: string, txt: string) => { const e = document.getElementById(id); if(e) e.textContent = txt; };
        setTxt('detail-title', p.direccion || p.nombre || 'Sin dirección');
        // Otros domicilios del caso (§8.4), en el renglón de abajo; sin ellos el renglón no ocupa lugar.
        const otrasEl = document.getElementById('detail-otras');
        if (otrasEl) {
            const otras = direccionesAdicionalesDe(p.direcciones_adicionales);
            otrasEl.textContent = otras.length ? `También: ${otras.join(' · ')}` : '';
            otrasEl.hidden = otras.length === 0;
        }
        setTxt('detail-district', p.distrito || '—');
        setTxt('detail-rou', p.rou || '—');
        setTxt('detail-vecinal', p.vecinal || '—');
        setTxt('detail-zone', `Zona ${p.zona_inmobiliaria || '—'}`);

        // Debajo de la dirección va el nombre del lote; si no tiene, la descripción corta (llega con la ficha).
        // Mientras llega, ese renglón es una línea gris (esqueleto) para que la tarjeta no cambie de alto al completarse.
        const descEl = document.getElementById('detail-desc');
        const textoDebajo = p.nombre && p.nombre !== p.direccion ? p.nombre : (p.descripcion || '');
        const esperaDescripcion = !textoDebajo && !!featureId;
        if (descEl) {
            descEl.classList.remove('detail-colapsando', 'detail-desvaneciendo', 'detail-desc--esqueleto');
            descEl.style.removeProperty('height');
        }
        const pintarDesc = (txt: string) => {
            if (!descEl) return;
            descEl.textContent = txt;
            descEl.classList.remove('detail-desc--esqueleto');
            descEl.classList.toggle('detail-desc--on', !!txt);
        };
        pintarDesc(textoDebajo);
        if (esperaDescripcion && descEl) descEl.classList.add('detail-desc--on', 'detail-desc--esqueleto');
        // Si la ficha no trae descripción, el renglón gris se cierra con una transición de alto suave.
        const cerrarDesc = () => {
            if (!descEl || !descEl.classList.contains('detail-desc--esqueleto')) return;
            colapsarSuave(descEl, () => {
                if (seq === detalleSeq) descEl.classList.remove('detail-desc--on', 'detail-desc--esqueleto');
            });
        };

        // Foto: el recuadro se reserva ya con lo que trae el pin (`foto_id`), sin esperar la ficha.
        iniciarFotoDetalle(p);

        // Fetch de la ficha pública ampliada (lazy)
        if (featureId) {
            fetch(`${CONFIG.fichaPublicaPath}/${featureId}`, { priority: 'high' } as RequestInit)
                .then(r => r.ok ? r.json() : null)
                .then(ficha => {
                    if (seq !== detalleSeq) return;
                    if (!ficha) { cerrarDesc(); return; }
                    mostrarFotosDetalle(ficha.fotos);
                    if (!textoDebajo && ficha.descripcion) pintarDesc(ficha.descripcion);
                    else cerrarDesc();
                    if (ficha.rou) {
                        setTxt('detail-rou', ficha.rou);
                    }
                })
                .catch(() => { if (seq === detalleSeq) cerrarDesc(); });
        }

        const btnFly = document.getElementById('detail-btn-fly');
        if(btnFly) {
            const addr = encodeURIComponent(`${p.direccion || ''}, Santa Fe, Argentina`);
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${addr}`;
            btnFly.textContent = 'Ver en Google Maps ↗';
            btnFly.onclick = () => window.open(mapsUrl, '_blank', 'noopener');
        }
        
        // Función para renderizar la tarjeta de forma limpia y estable
        const showCardAtCoords = (coords: any, anchor?: 'top' | 'bottom') => {
            if (!esMobile(window.innerWidth)) {
                detailEl.classList.remove('hidden');

                // Escritorio: el lado (debajo o arriba del punto) viene del plan de encuadre, calculado con el alto final.
                currentPopup = new maplibregl.Popup({
                    closeButton: false,
                    closeOnClick: true,
                    maxWidth: `${ANCHO_TARJETA_PX}px`,
                    offset: OFFSET_TARJETA_PX,
                    ...(anchor ? { anchor } : {}),
                })
                    .setLngLat(coords)
                    .setDOMContent(detailEl)
                    .addTo(State.map);

                currentPopup.on('close', () => {
                    clearHighlight();
                    document.body.appendChild(detailEl);
                    detailEl.classList.add('hidden');
                });
            } else {
                document.body.appendChild(detailEl);
                detailEl.classList.remove('hidden');
                detailEl.scrollTop = 0;
                document.body.classList.add('detail-open');
            }
            setHighlight(coords);
        };

        // La tarjeta se abre una sola vez, con su forma final; el mapa se mueve una sola vez.
        if (feat.geometry?.coordinates) {
            const coords = feat.geometry.coordinates;
            const lejos = State.map.getZoom() < 15.5;
            const isMobile = esMobile(window.innerWidth);
            const quieto = sinMovimiento();

            setHighlight(coords);

            if (isMobile) {
                const offset: [number, number] = [0, -Math.round(window.innerHeight * 0.28)];
                if (lejos) {
                    State.map.easeTo({ center: coords, zoom: 16.5, offset, duration: quieto ? 0 : 400, essential: !quieto });
                    // Abrir la hoja rápidamente (250ms) sin esperar el final del zoom
                    setTimeout(() => { if (seq === detalleSeq) showCardAtCoords(coords); }, quieto ? 0 : 250);
                } else {
                    State.map.easeTo({ center: coords, offset, duration: quieto ? 0 : 200 });
                    showCardAtCoords(coords);
                }
            } else {
                // Se monta el popup (aún sin dibujar nada) para medir la tarjeta con su alto final, con la foto reservada y
                // el esqueleto incluidos, y decidir de una vez si va debajo o arriba del punto y dónde queda el punto.
                showCardAtCoords(coords, 'top');
                const { top, bottom } = margenesMapa();
                const plan = planEncuadre({
                    alto: detailEl.offsetHeight,
                    contAlto: State.map.getContainer().clientHeight,
                    top,
                    bottom,
                    offset: OFFSET_TARJETA_PX + ALTO_PICO_POPUP_PX,
                });
                if (plan.anchor !== 'top') {
                    currentPopup.remove();
                    currentPopup = null;
                    showCardAtCoords(coords, plan.anchor);
                }
                State.map.easeTo({
                    center: coords,
                    ...(lejos ? { zoom: 16.5 } : {}),
                    offset: [0, plan.dy],
                    duration: quieto ? 0 : (lejos ? 400 : 300),
                    essential: !quieto,
                });
            }
        }
    }

    /** Espacio que la tarjeta de escritorio debe respetar arriba (debajo del buscador y sus filtros) y abajo (sobre la barra inferior). */
    function margenesMapa() {
        const cont = State.map.getContainer().getBoundingClientRect();
        const buscador = document.getElementById('top-ui')?.getBoundingClientRect();
        const barra = document.getElementById('bottom-bar-container')?.getBoundingClientRect();
        return {
            top: Math.max(buscador ? buscador.bottom - cont.top : 0, 0) + 8,
            bottom: Math.max(barra && barra.height > 0 ? cont.bottom - barra.top + 8 : 0, 12),
        };
    }

    function closeDetail() {
        if (currentPopup) {
            currentPopup.remove();
            currentPopup = null;
        } else {
            document.getElementById('feature-detail')?.classList.add('hidden');
            clearHighlight();
        }
        document.body.classList.remove('detail-open');
    }
    document.getElementById('detail-close')?.addEventListener('click', closeDetail);

    // Hoja mobile: se cierra arrastrándola hacia abajo (desde el tirador o desde el borde superior del contenido).
    (() => {
        const hoja = document.getElementById('feature-detail');
        if (!hoja) return;
        let inicioY: number | null = null;
        let dy = 0;
        hoja.addEventListener('touchstart', (e) => {
            if (!esMobile(window.innerWidth) || hoja.scrollTop > 0) { inicioY = null; return; }
            inicioY = e.touches[0].clientY;
            dy = 0;
        }, { passive: true });
        hoja.addEventListener('touchmove', (e) => {
            if (inicioY === null) return;
            dy = Math.max(0, e.touches[0].clientY - inicioY);
            hoja.classList.add('detail-arrastrando');
            hoja.style.setProperty('--arrastre', `${dy}px`);
        }, { passive: true });
        const soltar = () => {
            if (inicioY === null) return;
            const cierra = arrastreCierra(0, dy);
            hoja.classList.remove('detail-arrastrando');
            hoja.style.removeProperty('--arrastre');
            inicioY = null;
            if (cierra) closeDetail();
        };
        hoja.addEventListener('touchend', soltar);
        hoja.addEventListener('touchcancel', soltar);
    })();

    function setHighlight(coords: any) {
        clearHighlight();
        State.map.addSource('highlight', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Point', coordinates: coords } } });
        State.map.addLayer({ id: 'highlight-ring', type: 'circle', source: 'highlight', paint: { 'circle-radius': 18, 'circle-color': 'transparent', 'circle-stroke-width': 3, 'circle-stroke-color': '#fff', 'circle-stroke-opacity': 0.9 } });
    }
    function clearHighlight() {
        if (State.map.getLayer('highlight-ring')) { State.map.removeLayer('highlight-ring'); State.map.removeSource('highlight'); }
    }

    // ─── STATS & MODALS ──────────────────────────────────
    function updateStats() {
        const features = getFiltered().features;
        const dc: any = {}; features.forEach((f: any) => { dc[f.properties.distrito] = (dc[f.properties.distrito] || 0) + 1; });
        const rouCounts: any = {}; features.forEach((f: any) => { if (f.properties.rou) rouCounts[f.properties.rou] = (rouCounts[f.properties.rou] || 0) + 1; });
        
        let maxD = '—', maxC = 0; for (const [d, c] of Object.entries(dc) as any) { if (c > maxC) { maxC = c; maxD = d; } }
        
        animateNum(document.getElementById('stat-total'), features.length);
        // Vacancias y patrimoniales cambian con el relevamiento (y con el filtro de distrito, como los demás totales)
        animateNum(document.getElementById('stat-vacancias'), contarVacancias(features));
        animateNum(document.getElementById('stat-patrimoniales'), contarPatrimoniales(features));
        const stCrit = document.getElementById('stat-critical');
        if(stCrit) stCrit.textContent = maxD;

        // "Actualizado: mes año" con la fecha más reciente de los datos que ya recibe el mapa (todos los casos,
        // no solo los filtrados). Si los datos no traen fecha, se quita el texto.
        const actualizadoEl = document.getElementById('stats-updated');
        if (actualizadoEl) {
            const textoFecha = textoActualizado(State.geojson.features);
            if (textoFecha) {
                const fuerte = document.createElement('strong');
                fuerte.textContent = textoFecha;
                actualizadoEl.replaceChildren(' · ', fuerte);
            } else {
                actualizadoEl.replaceChildren();
            }
        }

        const sortedD = Object.entries(dc).sort((a: any, b: any) => b[1] - a[1]);
        const maxDVal = sortedD[0] ? (sortedD[0][1] as number) : 1;
        const dChart = document.getElementById('district-chart');
        if(dChart) {
            dChart.innerHTML = sortedD.map(([name, count]: any) => filaDistritoHtml(name, count, maxDVal)).join('');
            dChart.querySelectorAll<HTMLElement>('.chart-bar[data-ancho]').forEach((barra) => {
                barra.style.width = `${barra.dataset.ancho}%`;
            });
        }

        // Zonificación: las 5 zonas con más casos y el resto agrupado en "Otras"
        const barrasR = topZonasConOtras(rouCounts);
        const maxRVal = Math.max(1, ...barrasR.map((b) => b.cantidad));
        const rChart = document.getElementById('rou-chart');
        if(rChart) {
            rChart.innerHTML = barrasR.map((b) => filaZonaHtml(b, maxRVal)).join('');
            // El ancho de cada barra se asigna acá (no viaja como estilo dentro del HTML)
            rChart.querySelectorAll<HTMLElement>('.chart-bar[data-ancho]').forEach((barra) => {
                barra.style.width = `${barra.dataset.ancho}%`;
            });
        }
    }

    function openModal(id: string) {
        document.getElementById(id)?.classList.remove('hidden');
        const bBar = document.getElementById('bottom-bar-container');
        if(bBar) {
            bBar.style.opacity = '0';
            bBar.style.pointerEvents = 'none';
        }

        if (id === 'modal-layers' && State.map) {
            const isSat = State.map.getLayoutProperty('satellite-layer', 'visibility') === 'visible';
            const radioVal = isSat ? 'satellite' : 'vector';
            const radio = document.querySelector(`input[name="base-map"][value="${radioVal}"]`) as HTMLInputElement;
            if (radio) radio.checked = true;

            const heatVis = State.map.getLayoutProperty('heatmap', 'visibility');
            const hChk = document.getElementById('layer-heatmap') as HTMLInputElement;
            if(hChk) hChk.checked = (heatVis === 'visible');

            const clustVis = State.map.getLayoutProperty('clusters', 'visibility');
            const cChk = document.getElementById('layer-clusters') as HTMLInputElement;
            if(cChk) cChk.checked = (clustVis === 'visible');

            if (State.heatmapData) {
                const distVis = State.map.getLayoutProperty('distritos-fill', 'visibility');
                const dChk = document.getElementById('layer-districts') as HTMLInputElement;
                if(dChk) dChk.checked = (distVis === 'visible');
            }
        }
    }
    function closeModal(el: any) {
        if(!el) return;
        el.classList.add('hidden');
        const anyOpen = document.querySelector('.modal:not(.hidden)');
        if (!anyOpen) {
            const bBar = document.getElementById('bottom-bar-container');
            if(bBar) {
                bBar.style.opacity = '1';
                bBar.style.pointerEvents = 'auto';
            }
        }
    }
    document.querySelectorAll('.modal-close').forEach((btn: any) => btn.addEventListener('click', () => closeModal(btn.closest('.modal'))));
    document.querySelectorAll('.modal-overlay').forEach((ov: any) => ov.addEventListener('click', () => closeModal(ov.closest('.modal'))));

    // ─── DENUNCIAS ───────────────────────────────────────
    function setupDenunciaForm() {
        const form = document.getElementById('denuncia-form') as HTMLFormElement;
        if (!form) return;
        const btnSubmit = document.getElementById('denuncia-submit') as HTMLButtonElement;
        const msgEl = document.getElementById('denuncia-msg');
        const inputFotos = document.getElementById('denuncia-fotos') as HTMLInputElement | null;
        const listaFotos = document.getElementById('denuncia-fotos-lista');

        // Fotos ya limpiadas (sin EXIF), listas para subir. Nunca se guarda la original (§7.6).
        let fotos: File[] = [];
        let preparandoFotos = false;

        const pintarFotos = () => {
            if (!listaFotos) return;
            listaFotos.replaceChildren(...fotos.map((f, i) => {
                const li = document.createElement('li');
                li.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 0';
                const nombre = document.createElement('span');
                nombre.textContent = f.name;
                const quitar = document.createElement('button');
                quitar.type = 'button';
                quitar.textContent = 'Quitar';
                quitar.style.cssText = 'background:none;border:none;color:var(--red);cursor:pointer;font-size:12px;text-decoration:underline';
                quitar.addEventListener('click', () => { fotos = fotos.filter((_, j) => j !== i); pintarFotos(); });
                li.append(nombre, quitar);
                return li;
            }));
        };

        inputFotos?.addEventListener('change', async () => {
            const elegidas = Array.from(inputFotos.files ?? []);
            inputFotos.value = ''; // permite volver a elegir la misma foto
            if (!msgEl || elegidas.length === 0) return;
            msgEl.textContent = '';
            const avisos: string[] = [];
            preparandoFotos = true;
            btnSubmit.disabled = true;
            try {
                for (const f of elegidas) {
                    if (fotos.length >= MAX_FOTOS_DENUNCIA) { avisos.push(`Máximo ${MAX_FOTOS_DENUNCIA} fotos.`); break; }
                    const problema = validarFotoDenuncia(f);
                    if (problema) { avisos.push(`${f.name}: ${problema}`); continue; }
                    msgEl.textContent = 'Preparando fotos…';
                    msgEl.style.color = 'var(--text-secondary)';
                    const limpia = await limpiarImagen(f);
                    if (!limpia) { avisos.push(`${f.name}: no se pudo preparar la foto.`); continue; }
                    const tamanio = validarFotoDenuncia(limpia);
                    if (tamanio) { avisos.push(`${f.name}: ${tamanio}`); continue; }
                    fotos.push(limpia);
                }
            } finally {
                preparandoFotos = false;
                btnSubmit.disabled = false;
            }
            pintarFotos();
            msgEl.textContent = avisos.join(' ');
            msgEl.style.color = 'var(--orange-status)';
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!btnSubmit || !msgEl) return;
            if (preparandoFotos) { msgEl.textContent = 'Esperá un momento: estamos preparando las fotos.'; msgEl.style.color = 'var(--orange-status)'; return; }

            const tipo = (form.querySelector('[name="tipo"]') as HTMLSelectElement)?.value;
            const descripcion = (form.querySelector('[name="descripcion"]') as HTMLTextAreaElement)?.value?.trim();
            const direccion = (form.querySelector('[name="direccion"]') as HTMLInputElement)?.value?.trim();
            const contacto = (form.querySelector('[name="contacto"]') as HTMLInputElement)?.value?.trim();

            // Validación client-side
            if (!tipo) { msgEl.textContent = 'Seleccioná el tipo de aporte.'; msgEl.style.color = 'var(--red)'; return; }
            if (!descripcion || descripcion.length < 10) { msgEl.textContent = 'La descripción debe tener al menos 10 caracteres.'; msgEl.style.color = 'var(--red)'; return; }
            if (descripcion.length > 1000) { msgEl.textContent = 'La descripción no puede superar los 1000 caracteres.'; msgEl.style.color = 'var(--red)'; return; }

            btnSubmit.disabled = true;
            btnSubmit.textContent = 'Enviando...';
            msgEl.textContent = '';

            const body: any = { tipo, descripcion };
            if (direccion) body.direccion = direccion;
            if (contacto) body.contacto = contacto;

            try {
                // Las fotos se suben antes (directo al bucket) y la denuncia se manda igual aunque alguna falle (§7.6).
                let avisoFotos = '';
                if (fotos.length > 0) {
                    const r = await subirFotosDenuncia(`${CONFIG.denunciasPath}/fotos/presign`, fotos, {
                        onProgreso: (actual, total) => { msgEl.textContent = `Subiendo foto ${actual} de ${total}…`; msgEl.style.color = 'var(--text-secondary)'; },
                    });
                    if (r.token) body.token = r.token;
                    if (r.sinAlmacenamiento) avisoFotos = ' Ahora no podemos recibir fotos: enviamos tu aporte sin ellas.';
                    else if (r.fallidas > 0) avisoFotos = ` ${r.fallidas === 1 ? '1 foto no se pudo subir' : `${r.fallidas} fotos no se pudieron subir`}.`;
                }

                const res = await fetch(CONFIG.denunciasPath, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });

                if (res.status === 202) {
                    msgEl.textContent = `✅ ¡Aporte recibido! El equipo lo va a revisar.${avisoFotos}`;
                    msgEl.style.color = avisoFotos ? 'var(--orange-status)' : 'var(--green)';
                    form.reset();
                    fotos = [];
                    pintarFotos();
                } else if (res.status === 429) {
                    msgEl.textContent = 'Ya enviaste varios aportes. Probá más tarde.';
                    msgEl.style.color = 'var(--orange-status)';
                } else {
                    const err = await res.json().catch(() => ({}));
                    const detail = err.message ?? err.mensaje ?? 'Error al enviar el aporte.';
                    msgEl.textContent = Array.isArray(detail) ? detail.join('. ') : detail;
                    msgEl.style.color = 'var(--red)';
                }
            } catch {
                msgEl.textContent = 'Error de conexión. Verificá tu internet.';
                msgEl.style.color = 'var(--red)';
            } finally {
                btnSubmit.disabled = false;
                btnSubmit.textContent = 'Enviar';
            }
        });
    }

    // ─── CAROUSEL ────────────────────────────────────────
    function setupCarousel() {
        const slides = document.querySelectorAll('#info-carousel .carousel-slide');
        State.carouselTotal = slides.length;
        const dotsEl = document.getElementById('carousel-dots');
        if(!dotsEl) return;
        dotsEl.innerHTML = Array.from({ length: State.carouselTotal }, (_, i) => `<div class="carousel-dot ${i===0?'active':''}" data-idx="${i}"></div>`).join('');

        function goTo(idx: number) {
            State.carouselIndex = ((idx % State.carouselTotal) + State.carouselTotal) % State.carouselTotal;
            slides.forEach((s, i) => s.classList.toggle('active', i === State.carouselIndex));
            dotsEl?.querySelectorAll('.carousel-dot').forEach((d, i) => d.classList.toggle('active', i === State.carouselIndex));
        }
        document.getElementById('carousel-prev')?.addEventListener('click', () => goTo(State.carouselIndex - 1));
        document.getElementById('carousel-next')?.addEventListener('click', () => goTo(State.carouselIndex + 1));
        dotsEl.querySelectorAll('.carousel-dot').forEach((d: any) => d.addEventListener('click', () => goTo(parseInt(d.dataset.idx))));
    }

    // ─── ONBOARDING TOUR ──────────────────────────────────
    function initTour() {
        if (localStorage.getItem('caries_tour_done')) return;
        
        setTimeout(() => {
            const modal = document.getElementById('onboarding-tour');
            if (!modal) return;
            modal.classList.remove('hidden');
            
            // Sin el botón "Participar" (NEXT_PUBLIC_PARTICIPACION=0) ese paso no tiene a qué apuntar: se omite y se renumera.
            const steps = [
                { el: '#fab-layers', text: 'Aquí puedes cambiar el mapa base, encender los clusters y filtrar por Distrito.' },
                { el: '#fab-participate', text: '¡Sumate! Ayudanos a relevar información sobre caries urbanas en tu barrio.' },
                { el: '#bottom-bar-container', text: 'En este panel inferior verás las estadísticas generales y gráficos detallados del observatorio.' },
                { el: '.quick-filters', text: 'Filtra rápidamente por los estados de tratamiento de cada relevamiento.' }
            ]
                .filter((s) => document.querySelector(s.el))
                .map((s, i) => ({ ...s, text: `${i + 1}. ${s.text}` }));
            
            let currentStep = -1;
            const startBtn = document.getElementById('tour-start');
            const nextBtn = document.getElementById('tour-next');
            const highlightBox = document.getElementById('tour-highlight-box');
            const tooltip = document.getElementById('tour-step-tooltip');
            const card = modal.querySelector('.tour-card') as HTMLElement;
            
            function positionHighlight(elSelector: string) {
                const el = document.querySelector(elSelector);
                if (!el || !highlightBox || !tooltip) return;
                const rect = el.getBoundingClientRect();
                highlightBox.style.display = 'block';
                highlightBox.style.top = (rect.top - 8) + 'px';
                highlightBox.style.left = (rect.left - 8) + 'px';
                highlightBox.style.width = (rect.width + 16) + 'px';
                highlightBox.style.height = (rect.height + 16) + 'px';
                
                tooltip.style.display = 'block';
                if (rect.top > window.innerHeight / 2) {
                    tooltip.style.top = (rect.top - tooltip.offsetHeight - 24) + 'px';
                } else {
                    tooltip.style.top = (rect.bottom + 24) + 'px';
                }
                
                let left = rect.left + (rect.width / 2) - 130;
                if (left < 10) left = 10;
                if (left + 260 > window.innerWidth) left = window.innerWidth - 270;
                tooltip.style.left = left + 'px';
            }
            
            function showStep(idx: number) {
                if (idx >= steps.length) {
                    modal?.classList.add('hidden');
                    localStorage.setItem('caries_tour_done', 'true');
                    return;
                }
                currentStep = idx;
                if(card) card.style.display = 'none';
                const stepText = document.getElementById('tour-step-text');
                const stepCount = document.getElementById('tour-step-count');
                if(stepText) stepText.textContent = steps[idx].text;
                if(stepCount) stepCount.textContent = `${idx + 1}/${steps.length}`;
                if (idx === steps.length - 1 && nextBtn) nextBtn.textContent = 'Finalizar';
                positionHighlight(steps[idx].el);
            }
            
            startBtn?.addEventListener('click', () => {
                const overlay = document.getElementById('tour-overlay');
                if(overlay) overlay.style.background = 'transparent';
                showStep(0);
            });
            
            nextBtn?.addEventListener('click', () => showStep(currentStep + 1));
            
        }, 1200);
    }

    // ─── INIT ────────────────────────────────────────────
    function animateLoader(progress: number) {
        const fill = document.getElementById('loader-bar-fill');
        if (fill) fill.style.width = progress + '%';
    }

    async function init() {
        try {
            console.log('>>> Iniciando initMapApp (API real)...');
            animateLoader(15);
            
            await initMap();
            console.log('>>> Mapa cargado.');
            animateLoader(40);
            
            console.log('>>> Descargando datos de la API...');
            await loadData();
            console.log(`>>> API OK: ${State.geojson.features.length} inmuebles cargados.`);
            animateLoader(70);

            addSourcesAndLayers();
            setupMapEvents();
            
            // Ocultar capas base de CartoDB (satélite es default)
            const ownLayers = ['satellite-layer','distritos-fill','distritos-line','distritos-label',
                'heatmap','points','clusters','cluster-count','measure-fill','measure-line','measure-pts','highlight-ring'];
            State.map.getStyle().layers.forEach((layer: any) => {
                if (!ownLayers.includes(layer.id)) {
                    State.map.setLayoutProperty(layer.id, 'visibility', 'none');
                }
            });
            animateLoader(85);

            setupSearch();
            setupUbicacion();
            setupStatusChips();
            setupLayersModal();
            setupFiltersModal();
            setupSidebar();
            setupCarousel();
            setupDenunciaForm();

            animateLoader(100);
            console.log('>>> Secuencia completada. Ocultando loader...');
            setTimeout(() => {
                const loader = document.getElementById('loading-screen');
                if (loader) {
                    gsap.to(loader, { 
                        opacity: 0, 
                        duration: 0.6, 
                        ease: 'power2.out', 
                        onComplete: () => {
                            loader.style.display = 'none';
                            loader.classList.add('hidden');
                        } 
                    });
                }
                
                gsap.fromTo('#top-ui', { opacity: 0, y: -20 }, { opacity: 1, y: 0, duration: 0.6, delay: 0.2, ease: 'power3.out' });
                gsap.fromTo('#bottom-bar-container', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, delay: 0.3, ease: 'power3.out' });

                // El recorrido quedó detrás de NEXT_PUBLIC_RECORRIDO; por defecto se abre la bienvenida (components/BienvenidaModal.tsx).
                if (RECORRIDO_ACTIVO) initTour();
                else window.dispatchEvent(new CustomEvent<DatosBienvenida>(EVENTO_MAPA_LISTO, {
                    detail: datosBienvenida(State.geojson?.features ?? [], (props) => fotoDeListado(ORIGEN_API, props).src),
                }));
            }, 600);
        } catch (err: any) { 
            console.error('>>> Error crítico en init():', err); 
            const loaderText = document.querySelector('.loader-text');
            if (loaderText) loaderText.textContent = 'Error al cargar: ' + err.message;
        }
    }

    init();
}
