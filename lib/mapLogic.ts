import * as maplibregl from 'maplibre-gl';
import * as turf from '@turf/turf';
import { gsap } from 'gsap';
import { origenDeApi } from './media-publica';
import { siguienteMedicion, type AccionMedicion } from './medicion';
import { arrastreCierra, ANCHO_TARJETA_PX, esMobile, fotosDeFicha, moverFoto, textoContadorFotos } from './tarjeta-publica';
import { MAX_FOTOS_DENUNCIA, subirFotosDenuncia, validarFotoDenuncia } from './denuncia-foto';
import { limpiarImagen } from './media-imagen';
import { contarPatrimoniales, contarVacancias, textoActualizado, topZonasConOtras } from './estadisticas-publicas';
import { casillaDistritoHtml, filaDistritoHtml, filaZonaHtml, resultadoBusquedaHtml } from './mapa-publico-html';
import { colorDePuntos } from './mapa-publico-capas';
import { CHIPS_PUBLICOS } from './publico-config';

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
    function checkEmptyState(count: number) {
        let toast = document.getElementById('empty-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'empty-toast';
            toast.style.cssText = `position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#1A1A2E;color:white;padding:10px 20px;border-radius:100px;font-size:13px;font-weight:500;font-family:var(--font);z-index:200;box-shadow:0 4px 20px rgba(0,0,0,0.3);transition:opacity 0.3s;opacity:0;pointer-events:none;white-space:nowrap;`;
            document.body.appendChild(toast);
        }
        if (emptyToastTimeout) clearTimeout(emptyToastTimeout);
        if (count === 0) {
            toast.textContent = 'Sin resultados con los filtros actuales';
            toast.style.opacity = '1';
            emptyToastTimeout = setTimeout(() => { toast!.style.opacity = '0'; }, 3500);
        } else {
            toast.style.opacity = '0';
        }
    }

    // ─── UI COMPONENTS ───────────────────────────────────
    function setupSearch() {
        const input = document.getElementById('search-input') as HTMLInputElement;
        const results = document.getElementById('search-results');
        if(!input || !results) return;

        input.addEventListener('input', () => {
            const q = input.value.trim().toLowerCase();
            if (q.length < 2) { results.classList.add('hidden'); results.innerHTML = ''; return; }
            const matches = State.geojson.features
                .filter((f: any) =>
                    (f.properties.direccion || '').toLowerCase().includes(q) ||
                    (f.properties.nombre || '').toLowerCase().includes(q) ||
                    (f.properties.distrito || '').toLowerCase().includes(q) ||
                    String(f.properties.nro_relevamiento).includes(q)
                )
                .slice(0, 10);
            if (!matches.length) { results.classList.add('hidden'); results.innerHTML = ''; return; }

            // El texto viene de los datos: se arma con escapeHtml (lib/mapa-publico-html)
            results.innerHTML = matches.map((f: any) => resultadoBusquedaHtml({
                id: f.id,
                nro: f.properties.nro_relevamiento,
                texto: f.properties.direccion || f.properties.nombre,
                distrito: f.properties.distrito,
            })).join('');
            results.classList.remove('hidden');

            results.querySelectorAll('.search-result-item').forEach((item: any) => {
                item.addEventListener('click', () => {
                    const feat = State.geojson.features.find((f: any) => String(f.id) === item.dataset.id);
                    if (feat) { openDetail(feat); State.map.flyTo({ center: feat.geometry.coordinates, zoom: 16, duration: 1200 }); }
                    results.classList.add('hidden'); input.value = '';
                });
            });
        });
        document.addEventListener('click', (e: any) => { if (!e.target.closest('#top-ui')) results.classList.add('hidden'); });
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

    /**
     * Fotos públicas del lote (§7.3). `fotos` es `[]` si no hay: entonces no se muestra ningún recuadro.
     * Con más de una hay contador "1/3" y flechas. Si la imagen no carga, el recuadro se oculta solo.
     */
    function mostrarFotosDetalle(fotos: any) {
        const cont = document.getElementById('detail-image-container');
        const img = document.getElementById('detail-image') as HTMLImageElement | null;
        const cap = document.getElementById('detail-image-caption');
        const cnt = document.getElementById('detail-image-count');
        const prev = document.getElementById('detail-image-prev');
        const next = document.getElementById('detail-image-next');
        if (!cont || !img) return;

        const ocultar = () => {
            cont.classList.remove('detail-photo--on', 'detail-photo--cargando');
            img.classList.remove('detail-photo-img--lista');
            img.removeAttribute('src');
            cap?.classList.remove('detail-photo-caption--on');
            cnt?.classList.remove('detail-photo-count--on');
            prev?.classList.remove('detail-photo-nav--on');
            next?.classList.remove('detail-photo-nav--on');
        };

        const lista = fotosDeFicha(ORIGEN_API, fotos);
        if (lista.length === 0) { ocultar(); return; }

        let i = 0;
        // Cada pedido lleva un número: si se cambia de foto antes de que cargue la anterior, su evento se descarta.
        let pedido = 0;
        const pintar = () => {
            const mio = ++pedido;
            const actual = lista[i];
            // Mientras carga: recuadro del tamaño final con fondo gris y brillo suave; la foto aparece con un fundido.
            cont.classList.add('detail-photo--cargando');
            img.classList.remove('detail-photo-img--lista');
            img.onload = () => {
                if (mio !== pedido) return;
                cont.classList.remove('detail-photo--cargando');
                img.classList.add('detail-photo-img--lista');
                encuadrarPopup();
                // Mientras se ve esta foto se precarga la siguiente, con prioridad normal para no competir con la visible.
                if (lista.length > 1) { const sig = new Image(); sig.decoding = 'async'; sig.src = lista[moverFoto(i, lista.length, 1)].src; }
            };
            img.onerror = () => { if (mio === pedido) { ocultar(); encuadrarPopup(); } };
            // La foto visible se pide enseguida y con prioridad alta (nunca lazy).
            img.loading = 'eager';
            img.decoding = 'async';
            img.fetchPriority = 'high';
            img.src = actual.src;
            img.alt = actual.desc || 'Vista del inmueble';
            if (cap) {
                cap.textContent = actual.desc;
                cap.classList.toggle('detail-photo-caption--on', !!actual.desc);
            }
            if (cnt) {
                cnt.textContent = textoContadorFotos(i, lista.length);
                cnt.classList.toggle('detail-photo-count--on', lista.length > 1);
            }
        };
        const mover = (paso: 1 | -1) => { i = moverFoto(i, lista.length, paso); pintar(); };

        img.onclick = lista.length > 1 ? () => mover(1) : null;
        if (prev) { prev.onclick = () => mover(-1); prev.classList.toggle('detail-photo-nav--on', lista.length > 1); }
        if (next) { next.onclick = () => mover(1); next.classList.toggle('detail-photo-nav--on', lista.length > 1); }
        cont.classList.add('detail-photo--on');
        pintar();
    }

    async function openDetail(feat: any) {
        const seq = ++detalleSeq;
        const p = feat.properties;
        const featureId = feat.id; // El id está a nivel Feature, no en properties
        const detailEl = document.getElementById('feature-detail');
        if(!detailEl) return;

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
        setTxt('detail-district', p.distrito || '—');
        setTxt('detail-rou', p.rou || '—');
        setTxt('detail-vecinal', p.vecinal || '—');
        setTxt('detail-zone', `Zona ${p.zona_inmobiliaria || '—'}`);

        // Debajo de la dirección va el nombre del lote; si no tiene, la descripción corta (llega con la ficha).
        const descEl = document.getElementById('detail-desc');
        const textoDebajo = p.nombre && p.nombre !== p.direccion ? p.nombre : (p.descripcion || '');
        const pintarDesc = (txt: string) => {
            if (!descEl) return;
            descEl.textContent = txt;
            descEl.classList.toggle('detail-desc--on', !!txt);
        };
        pintarDesc(textoDebajo);

        // Fetch de la ficha pública ampliada (lazy)
        if (featureId) {
            fetch(`${CONFIG.fichaPublicaPath}/${featureId}`, { priority: 'high' } as RequestInit)
                .then(r => r.ok ? r.json() : null)
                .then(ficha => {
                    if (!ficha || seq !== detalleSeq) return;
                    mostrarFotosDetalle(ficha.fotos);
                    if (!textoDebajo && ficha.descripcion) pintarDesc(ficha.descripcion);
                    if (ficha.rou) {
                        setTxt('detail-rou', ficha.rou);
                    }
                })
                .catch(() => {});
        }

        const btnFly = document.getElementById('detail-btn-fly');
        if(btnFly) {
            const addr = encodeURIComponent(`${p.direccion || ''}, Santa Fe, Argentina`);
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${addr}`;
            btnFly.textContent = 'Ver en Google Maps ↗';
            btnFly.onclick = () => window.open(mapsUrl, '_blank', 'noopener');
        }
        
        // Sin fotos hasta que llegue la ficha pública: se oculta lo del lote anterior.
        mostrarFotosDetalle([]);

        // Función para renderizar la tarjeta de forma limpia y estable
        const showCardAtCoords = (coords: any) => {
            if (!esMobile(window.innerWidth)) {
                if (currentPopup) currentPopup.remove();
                detailEl.classList.remove('hidden');

                // Se mide la tarjeta para abrirla debajo del punto si entra (nunca bajo el buscador) o arriba si no.
                detailEl.classList.add('detail-midiendo');
                const alto = detailEl.getBoundingClientRect().height;
                detailEl.classList.remove('detail-midiendo');
                const { top, bottom } = margenesMapa();
                const pt = State.map.project(coords);
                const abajo = State.map.getContainer().clientHeight - bottom - pt.y - OFFSET_POPUP_PX;
                const arriba = pt.y - top - OFFSET_POPUP_PX;
                const anchor = alto <= abajo || (alto > arriba && abajo >= arriba) ? 'top' : 'bottom';

                currentPopup = new maplibregl.Popup({
                    closeButton: false,
                    closeOnClick: true,
                    maxWidth: `${ANCHO_TARJETA_PX}px`,
                    offset: OFFSET_POPUP_PX,
                    anchor,
                })
                    .setLngLat(coords)
                    .setDOMContent(detailEl)
                    .addTo(State.map);

                currentPopup.on('close', () => {
                    clearHighlight();
                    document.body.appendChild(detailEl);
                    detailEl.classList.add('hidden');
                });
                encuadrarPopup();
            } else {
                document.body.appendChild(detailEl);
                detailEl.classList.remove('hidden');
                detailEl.scrollTop = 0;
                document.body.classList.add('detail-open');
            }
            setHighlight(coords);
        };

        // Manejo del zoom ágil y apertura inmediata sin esperas lentas
        if (feat.geometry?.coordinates) {
            const coords = feat.geometry.coordinates;
            const currentZoom = State.map.getZoom();
            const isMobile = esMobile(window.innerWidth);

            setHighlight(coords);

            if (currentZoom < 15.5) {
                // Si estamos lejos, transición suave y rápida de 400ms
                if (currentPopup) {
                    currentPopup.remove();
                    currentPopup = null;
                }

                State.map.easeTo({
                    center: coords,
                    zoom: 16.5,
                    offset: isMobile ? [0, -Math.round(window.innerHeight * 0.28)] : [0, 0],
                    duration: 400,
                    essential: true,
                });

                if (isMobile) {
                    // Abrir la tarjeta rápidamente (250ms) sin esperar 2 segundos de flyTo
                    setTimeout(() => showCardAtCoords(coords), 250);
                } else {
                    // Escritorio: se abre con el mapa quieto para poder encuadrar la tarjeta bajo el buscador.
                    State.map.once('moveend', () => { if (seq === detalleSeq) showCardAtCoords(coords); });
                }
            } else if (isMobile) {
                // Si ya estamos cerca, micro-centrado de 200ms y apertura instantánea
                State.map.easeTo({
                    center: coords,
                    offset: [0, -Math.round(window.innerHeight * 0.28)],
                    duration: 200,
                });
                showCardAtCoords(coords);
            } else {
                showCardAtCoords(coords);
            }
        }
    }

    const OFFSET_POPUP_PX = 14;
    const MARGEN_LATERAL_PX = 12;

    /** Espacio que la tarjeta de escritorio debe respetar arriba (por debajo del buscador y sus filtros) y abajo. */
    function margenesMapa() {
        const cont = State.map.getContainer().getBoundingClientRect();
        const buscador = document.getElementById('top-ui')?.getBoundingClientRect();
        return { top: Math.max(buscador ? buscador.bottom - cont.top : 0, 0) + 8, bottom: 12 };
    }

    /** Escritorio: desplaza el mapa con animación hasta que la tarjeta entre completa, bajo el buscador y dentro de los costados. */
    function encuadrarPopup() {
        if (!currentPopup || esMobile(window.innerWidth)) return;
        const el = currentPopup.getElement()?.querySelector('.feature-detail') as HTMLElement | null;
        if (!el) return;
        const cont = State.map.getContainer().getBoundingClientRect();
        const r = el.getBoundingClientRect();
        const { top, bottom } = margenesMapa();
        const dx = r.left - cont.left < MARGEN_LATERAL_PX ? r.left - cont.left - MARGEN_LATERAL_PX
            : r.right - cont.left > cont.width - MARGEN_LATERAL_PX ? r.right - cont.left - (cont.width - MARGEN_LATERAL_PX) : 0;
        const dy = r.top - cont.top < top ? r.top - cont.top - top
            : r.bottom - cont.top > cont.height - bottom ? r.bottom - cont.top - (cont.height - bottom) : 0;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) State.map.panBy([dx, dy], { duration: 300 });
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
            if (!tipo) { msgEl.textContent = 'Seleccioná un tipo de denuncia.'; msgEl.style.color = 'var(--red)'; return; }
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
                    if (r.sinAlmacenamiento) avisoFotos = ' Ahora no podemos recibir fotos: enviamos tu denuncia sin ellas.';
                    else if (r.fallidas > 0) avisoFotos = ` ${r.fallidas === 1 ? '1 foto no se pudo subir' : `${r.fallidas} fotos no se pudieron subir`}.`;
                }

                const res = await fetch(CONFIG.denunciasPath, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });

                if (res.status === 202) {
                    msgEl.textContent = `✅ ¡Denuncia recibida! El equipo la va a revisar.${avisoFotos}`;
                    msgEl.style.color = avisoFotos ? 'var(--orange-status)' : 'var(--green)';
                    form.reset();
                    fotos = [];
                    pintarFotos();
                } else if (res.status === 429) {
                    msgEl.textContent = 'Ya enviaste varias denuncias. Probá más tarde.';
                    msgEl.style.color = 'var(--orange-status)';
                } else {
                    const err = await res.json().catch(() => ({}));
                    const detail = err.message ?? err.mensaje ?? 'Error al enviar la denuncia.';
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
                
                initTour();
            }, 600);
        } catch (err: any) { 
            console.error('>>> Error crítico en init():', err); 
            const loaderText = document.querySelector('.loader-text');
            if (loaderText) loaderText.textContent = 'Error al cargar: ' + err.message;
        }
    }

    init();
}
