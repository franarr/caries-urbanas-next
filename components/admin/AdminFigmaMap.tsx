'use client';

import React, { useEffect, useRef, useState } from 'react';
import { getImageProps } from 'next/image';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { RelevamientoResumen, estadoInfo, pendientesLabel } from '@/lib/api-admin';
import { colorTipo, TOKENS, tipoVisual, type TipoInmueble } from '@/lib/admin-tokens';
import { formatearNroCaso } from '@/lib/ficha-vista';
import { escapeHtml } from '@/lib/html-escape';
import { FUENTE_SATELITE, agregarCapaSatelite, mostrarSatelite } from '@/lib/mapa-base';
import { TOLERANCIA_TOQUE_PX, agregarDistritos, cargarFotosPorCaso, masCercano, pintarDistritos, radioPunto } from '@/lib/mapa-panel';
import { ZOOM_MIN_PARCELAS, agregarCapaParcelas, mostrarParcelas } from '@/lib/parcelas';
import { AdminMapaBaseToggle } from './AdminMapaBaseToggle';

// Worker para Turbopack
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

interface AdminFigmaMapProps {
  items: RelevamientoResumen[];
  onSelectCase: (id: number) => void;
  /** Clic en un lugar vacío del mapa → "Agregar relevamiento acá". Ausente si el rol no puede escribir. */
  onAgregarAqui?: (coordenada: { lat: number; lng: number }) => void;
}

const TIPO_ETIQUETA: Record<TipoInmueble, string> = {
  carie: 'Carie urbana',
  vacancia: 'Vacancia',
};

/**
 * Versión liviana de la foto (384 px, ~70 KB). Una sola medida para todas las pantallas: el servidor la prepara la
 * primera vez que alguien la pide (1 a 3 s) y después la entrega al instante; con más medidas habría más "primeras veces".
 */
const urlFoto = (src: string) => getImageProps({ src, alt: '', width: 192, height: 108 }).props.src;
/** Fotos que se adelantan por movimiento del mapa: pocas, para no gastar datos del celular. */
const MAX_PRECARGA = 8;

/** Pastilla aparte para la marca de patrimonio: acompaña al tipo, no lo reemplaza. */
const PASTILLA_PATRIMONIAL = '<span class="pill pill-tipo-patrimonio">Patrimonial</span>';
const PASTILLA_BAJA = '<span class="pill">Baja</span>';

/** GeoJSON de los puntos. `tv` (tipo) y `pat` (marca de patrimonio) viajan como propiedades: la capa y los popups las usan sin recalcular. */
function featuresDe(items: RelevamientoResumen[]) {
  return {
    type: 'FeatureCollection' as const,
    features: items
      .filter((i) => i.lat != null && i.lng != null)
      .map((i) => ({
        type: 'Feature' as const,
        id: i.id,
        geometry: { type: 'Point' as const, coordinates: [i.lng!, i.lat!] },
        properties: {
          id: i.id,
          nro: i.nro_relevamiento,
          direccion: i.direccion || i.nombre || 'Sin dirección',
          // MapLibre aplana los arrays de `properties` a texto: se manda ya unido.
          otras: (i.direcciones_adicionales ?? []).join(' · '),
          distrito: i.distrito || '',
          tv: tipoVisual(i.tipo),
          pat: Boolean(i.patrimonio),
          baja: i.estado_registro === 'eliminada',
          estado: i.estado_registro || 'carga',
          pendientes: i.pendientes ?? 0,
        },
      })),
  };
}

/**
 * Todo texto que viene de los datos se escapa acá, antes de armar el HTML del popup:
 * una dirección con `<` no puede inyectar markup (ver `lib/html-escape`).
 */
function htmlTooltip(p: Record<string, unknown>): string {
  const tv = (p.tv as TipoInmueble) ?? 'carie';
  return `
    <div class="hover-tooltip">
      <strong class="hover-address">${escapeHtml(p.direccion)}</strong>
      <span class="hover-datos">
        <span class="legend-dot ${p.baja ? 'dot-baja' : `dot-${tv}`}"></span>
        ${escapeHtml([formatearNroCaso(Number(p.nro || p.id)), TIPO_ETIQUETA[tv], p.pat ? 'Patrimonial' : '', p.baja ? 'Baja' : ''].filter(Boolean).join(' · '))}
      </span>
    </div>`;
}

function htmlPopup(p: Record<string, unknown>, idBoton: string): string {
  const tv = (p.tv as TipoInmueble) ?? 'carie';
  const estado = estadoInfo(String(p.estado ?? 'carga')).label;
  const distrito = p.distrito ? ` · ${escapeHtml(p.distrito)}` : '';
  return `
    <div class="map-popup">
      <div class="map-popup-top">
        <span class="map-popup-nro">${escapeHtml(formatearNroCaso(Number(p.nro || p.id)))}</span>
        <span class="pill pill-tipo-${tv}">${escapeHtml(TIPO_ETIQUETA[tv])}</span>
        ${p.pat ? PASTILLA_PATRIMONIAL : ''}
        ${p.baja ? PASTILLA_BAJA : ''}
      </div>
      <div class="map-popup-address">${escapeHtml(p.direccion)}</div>
      ${p.otras ? `<div class="map-popup-meta">También: ${escapeHtml(p.otras)}</div>` : ''}
      <div class="map-popup-meta">${escapeHtml(estado)}${distrito}</div>
      ${Number(p.pendientes) > 0 ? `<div class="map-popup-falta">${escapeHtml(pendientesLabel(Number(p.pendientes), { singular: 'dato', plural: 'datos' }))}</div>` : ''}
      <button type="button" id="${escapeHtml(idBoton)}" class="btn-main map-popup-abrir">Abrir ficha</button>
    </div>`;
}

/** Descarga la foto por adelantado: al abrir la tarjeta ya está en la caché del navegador. */
function precargarFoto(src: string) {
  new window.Image().src = urlFoto(src);
}

/**
 * Foto pública de portada arriba de la tarjeta. El recuadro existe desde que se abre, así la tarjeta no crece ni se
 * mueve cuando llega la foto. Si se sabe que no hay foto, o falla, el recuadro se saca.
 */
function agregarFoto(contenedor: HTMLElement, foto: string | undefined | Promise<string | undefined>, alt: string) {
  const marco = document.createElement('div');
  marco.className = 'map-popup-foto';
  contenedor.prepend(marco);
  const mostrar = (src: string | undefined) => {
    if (!src) { marco.remove(); return; }
    const img = document.createElement('img');
    img.alt = alt;
    img.onload = () => marco.classList.add('lista');
    img.onerror = () => marco.remove();
    img.src = urlFoto(src);
    marco.append(img);
  };
  if (foto instanceof Promise) foto.then(mostrar);
  else mostrar(foto);
}

/** Popup del clic en un lugar vacío: un solo botón, para no abrir el alta con un clic suelto sobre el mapa. */
const HTML_AGREGAR = (idBoton: string) => `
    <div class="map-popup map-popup-agregar">
      <button type="button" id="${escapeHtml(idBoton)}" class="link-accion map-popup-link">+ Agregar relevamiento acá</button>
    </div>`;

export function AdminFigmaMap({ items, onSelectCase, onAgregarAqui }: AdminFigmaMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const onSelectRef = useRef(onSelectCase);
  const onAgregarRef = useRef(onAgregarAqui);
  const itemsRef = useRef(items);
  const [satelite, setSatelite] = useState(false);
  const [parcelas, setParcelas] = useState(true);
  const [cerca, setCerca] = useState(false);
  const sateliteRef = useRef(satelite);

  useEffect(() => {
    sateliteRef.current = satelite;
    const map = mapRef.current;
    if (!map) return;
    // Antes de 'load' las capas no existen y esto no hace nada; al crearlas se usa `sateliteRef`.
    mostrarSatelite(map, satelite);
    pintarDistritos(map, satelite);
  }, [satelite]);

  // Las parcelas solo se dibujan de cerca: de lejos el botón acerca el mapa hasta donde se ven.
  const alternarParcelas = () => {
    const map = mapRef.current;
    if (!map) return;
    const mostrar = !cerca || !parcelas;
    setParcelas(mostrar);
    mostrarParcelas(map, mostrar);
    if (!cerca) map.easeTo({ zoom: ZOOM_MIN_PARCELAS + 0.6, duration: 600 });
  };

  useEffect(() => {
    onSelectRef.current = onSelectCase;
    onAgregarRef.current = onAgregarAqui;
    itemsRef.current = items;
  }, [onSelectCase, onAgregarAqui, items]);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      center: [-60.700, -31.635],
      zoom: 12.8,
      minZoom: 11,
      maxZoom: 18,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    mapRef.current = map;
    map.on('zoomend', () => setCerca(map.getZoom() >= ZOOM_MIN_PARCELAS));

    map.on('load', () => {
      map.addSource('figma-points', { type: 'geojson', data: featuresDe(itemsRef.current) });

      // El punto lleva el color de su tipo y crece al acercarse. Patrimonio suma un aro y, por fuera, un borde
      // blanco para que se distinga también sobre la foto. Las bajas (vista "Ver bajas") van en gris tenue.
      // (MapLibre no acepta var(): ver lib/admin-tokens)
      map.addLayer({
        id: 'figma-points-borde',
        type: 'circle',
        source: 'figma-points',
        filter: ['all', ['get', 'pat'], ['!', ['get', 'baja']]],
        paint: { 'circle-radius': radioPunto(4), 'circle-color': TOKENS['--surface'] },
      });
      map.addLayer({
        id: 'figma-points-dot',
        type: 'circle',
        source: 'figma-points',
        paint: {
          'circle-radius': radioPunto(),
          'circle-color': ['case', ['get', 'baja'], colorTipo('baja'), ['match', ['get', 'tv'], 'vacancia', colorTipo('vacancia'), colorTipo('carie')]],
          'circle-stroke-width': ['case', ['get', 'baja'], 1, ['get', 'pat'], 2.5, 1.5],
          'circle-stroke-color': ['case', ['get', 'baja'], TOKENS['--surface'], ['get', 'pat'], colorTipo('patrimonio'), TOKENS['--surface']],
          // Las bajas se ven, pero tenues: no compiten con los casos vivos.
          'circle-opacity': ['case', ['get', 'baja'], 0.55, 1],
          'circle-stroke-opacity': ['case', ['get', 'baja'], 0.55, 1],
        },
      });

      // Vista satelital opcional (si hay una fuente configurada), debajo de los puntos
      agregarCapaSatelite(map, FUENTE_SATELITE, 'figma-points-borde');
      // Parcelas (solo el dibujo, con zoom cercano): entre la foto y los puntos
      agregarCapaParcelas(map, 'figma-points-borde');
      agregarDistritos(map, 'figma-points-borde', () => sateliteRef.current);
      mostrarSatelite(map, sateliteRef.current);

      let activeClickPopup: maplibregl.Popup | null = null;

      // ─── Tooltip al pasar el mouse ──────────────────────────────────────────
      const hoverPopup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 12,
        maxWidth: '260px',
        className: 'figma-hover-popup',
      });

      // Las fotos se conocen de entrada y se adelantan las que es probable que se abran.
      let fotos: Map<number, string> | null = null;
      const precargadas = new Set<number>();
      const precargar = (id: number) => {
        const src = fotos?.get(id);
        if (!src || precargadas.has(id)) return;
        precargadas.add(id);
        precargarFoto(src);
      };
      const precargarVisibles = () => {
        if (map.getZoom() < 15) return;
        // Primero las más cercanas al centro: son las que se están mirando.
        const centro = map.project(map.getCenter());
        map.queryRenderedFeatures({ layers: ['figma-points-dot'] })
          .map((f) => ({ id: Number(f.properties?.id), d: map.project((f.geometry as GeoJSON.Point).coordinates as [number, number]).dist(centro) }))
          .sort((a, b) => a.d - b.d)
          .slice(0, MAX_PRECARGA)
          .forEach((f) => precargar(f.id));
      };
      const promesaFotos = cargarFotosPorCaso().then((m) => { fotos = m; return m; });
      map.on('moveend', precargarVisibles);

      // Solo con mouse: en el celular el toque abre la tarjeta y el cartelito quedaría encima.
      const conMouse = window.matchMedia('(hover: hover)').matches;
      let idHover: number | null = null;
      map.on('mousemove', 'figma-points-dot', (e) => {
        if (!conMouse) return;
        const feat = e.features?.[0];
        const id = Number(feat?.properties?.id);
        if (!feat || id === idHover) return;
        idHover = id;
        map.getCanvas().style.cursor = 'pointer';
        precargar(id);
        // La tarjeta abierta ya dice lo mismo y más.
        if (activeClickPopup?.isOpen()) return;
        const coords = (feat.geometry as GeoJSON.Point).coordinates.slice() as [number, number];
        hoverPopup.setLngLat(coords).setHTML(htmlTooltip(feat.properties ?? {})).addTo(map);
      });

      map.on('mouseleave', 'figma-points-dot', () => {
        map.getCanvas().style.cursor = '';
        idHover = null;
        hoverPopup.remove();
      });

      // ─── Popup al hacer clic ────────────────────────────────────────────────
      const abrirCaso = (feat: maplibregl.MapGeoJSONFeature) => {
        const props = feat.properties ?? {};
        const coords = (feat.geometry as GeoJSON.Point).coordinates.slice() as [number, number];
        const id = Number(props.id);

        hoverPopup.remove();
        activeClickPopup?.remove();

        map.easeTo({
          center: coords,
          zoom: Math.max(map.getZoom(), 15.2),
          offset: window.innerWidth <= 768 ? [0, 60] : [0, 90],
          duration: 400,
        });

        const idBoton = `btn-open-detail-${id}`;
        const container = document.createElement('div');
        container.innerHTML = htmlPopup(props, idBoton);
        container.querySelector(`#${idBoton}`)?.addEventListener('click', () => {
          activeClickPopup?.remove();
          onSelectRef.current(id);
        });

        agregarFoto(container, fotos ? fotos.get(id) : promesaFotos.then((m) => m.get(id)), `Foto de ${String(props.direccion ?? 'la propiedad')}`);

        activeClickPopup = new maplibregl.Popup({
          // Siempre arriba del punto: si se elige solo, cambia de lado mientras el mapa se acomoda.
          anchor: 'bottom',
          closeButton: true,
          closeOnClick: true,
          maxWidth: '280px',
          offset: 12,
          className: 'figma-click-popup',
        })
          .setLngLat(coords)
          .setDOMContent(container)
          .addTo(map);
      };

      // ─── Clic en el mapa: abre el punto tocado o, en un lugar vacío, ofrece agregar un relevamiento ahí ──────
      map.on('click', (e) => {
        // Con el dedo es difícil acertar justo: vale el punto más cercano al toque.
        const { x, y } = e.point;
        const cerca = map.queryRenderedFeatures(
          [[x - TOLERANCIA_TOQUE_PX, y - TOLERANCIA_TOQUE_PX], [x + TOLERANCIA_TOQUE_PX, y + TOLERANCIA_TOQUE_PX]],
          { layers: ['figma-points-dot'] },
        );
        const elegido = masCercano(cerca.map((item) => ({ item, ...map.project((item.geometry as GeoJSON.Point).coordinates as [number, number]) })), x, y);
        if (elegido) { abrirCaso(elegido); return; }
        // En el celular se toca el mapa todo el tiempo para moverse: ahí se agrega con el botón "+".
        if (!onAgregarRef.current || window.matchMedia('(max-width: 768px)').matches) return;
        hoverPopup.remove();
        activeClickPopup?.remove();
        const { lat, lng } = e.lngLat;
        const idBoton = 'btn-agregar-aqui';
        const container = document.createElement('div');
        container.innerHTML = HTML_AGREGAR(idBoton);
        container.querySelector(`#${idBoton}`)?.addEventListener('click', () => {
          activeClickPopup?.remove();
          onAgregarRef.current?.({ lat, lng });
        });
        activeClickPopup = new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: '280px', offset: 6, className: 'figma-click-popup', focusAfterOpen: false })
          .setLngLat(e.lngLat)
          .setDOMContent(container)
          .addTo(map);
      });
    });

    const timer = setTimeout(() => { map.resize(); }, 250);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Actualizar datos de la fuente cuando items cambie
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // No usar `isStyleLoaded()`: también da false mientras se descargan otras capas, con 'load' ya pasado, y los
    // puntos no aparecían nunca. Si la fuente todavía no existe, 'load' la crea con `itemsRef`.
    const source = map.getSource('figma-points') as maplibregl.GeoJSONSource | undefined;
    source?.setData(featuresDe(items));
  }, [items]);

  return (
    <div className="map-fill map-fill-rel">
      <div ref={mapContainerRef} className="map-fill" />
      <div className="map-botones">
        <AdminMapaBaseToggle activo={satelite} onChange={setSatelite} />
        <button type="button" className="map-base-toggle" aria-pressed={cerca && parcelas} onClick={alternarParcelas}>
          Parcelas
        </button>
      </div>
    </div>
  );
}
