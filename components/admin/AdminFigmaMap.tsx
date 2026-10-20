'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { RelevamientoResumen, estadoInfo } from '@/lib/api-admin';
import { colorTipo, TOKENS, tipoVisual, type TipoInmueble } from '@/lib/admin-tokens';
import { formatearNroCaso } from '@/lib/ficha-vista';
import { escapeHtml } from '@/lib/html-escape';
import { FUENTE_SATELITE, agregarCapaSatelite, mostrarSatelite } from '@/lib/mapa-base';
import { agregarCapaParcelas } from '@/lib/parcelas';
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
      <div class="hover-top">
        <span class="hover-id">${escapeHtml(formatearNroCaso(Number(p.nro || p.id)))}</span>
        <span class="pill pill-tipo-${tv}">${escapeHtml(TIPO_ETIQUETA[tv])}</span>
        ${p.pat ? PASTILLA_PATRIMONIAL : ''}
        ${p.baja ? PASTILLA_BAJA : ''}
      </div>
      <div class="hover-address">${escapeHtml(p.direccion)}</div>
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
      <button type="button" id="${escapeHtml(idBoton)}" class="link-accion map-popup-link">Abrir ficha</button>
    </div>`;
}

/** Popup del clic en un lugar vacío: un solo botón, para no abrir el alta con un clic suelto sobre el mapa. */
const HTML_AGREGAR = (idBoton: string) => `
    <div class="map-popup">
      <button type="button" id="${escapeHtml(idBoton)}" class="link-accion map-popup-link">+ Agregar relevamiento acá</button>
    </div>`;

export function AdminFigmaMap({ items, onSelectCase, onAgregarAqui }: AdminFigmaMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const onSelectRef = useRef(onSelectCase);
  const onAgregarRef = useRef(onAgregarAqui);
  const itemsRef = useRef(items);
  const [satelite, setSatelite] = useState(false);
  const sateliteRef = useRef(satelite);

  useEffect(() => {
    sateliteRef.current = satelite;
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded()) mostrarSatelite(map, satelite);
    else map.once('load', () => mostrarSatelite(map, satelite));
  }, [satelite]);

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

    map.on('load', () => {
      map.addSource('figma-points', { type: 'geojson', data: featuresDe(itemsRef.current) });

      // Un punto chico del color de su tipo. Si es patrimonial, lleva un aro del color de patrimonio y conserva
      // el color base. Las bajas (vista "Ver bajas") van en gris tenue. Borde blanco fino el resto
      // (MapLibre no acepta var(): ver lib/admin-tokens)
      map.addLayer({
        id: 'figma-points-dot',
        type: 'circle',
        source: 'figma-points',
        paint: {
          'circle-radius': ['case', ['get', 'baja'], 3.5, ['get', 'pat'], 4, 3.5],
          'circle-color': ['case', ['get', 'baja'], colorTipo('baja'), ['match', ['get', 'tv'], 'vacancia', colorTipo('vacancia'), colorTipo('carie')]],
          'circle-stroke-width': ['case', ['get', 'baja'], 1, ['get', 'pat'], 2, 1],
          'circle-stroke-color': ['case', ['get', 'baja'], TOKENS['--surface'], ['get', 'pat'], colorTipo('patrimonio'), TOKENS['--surface']],
          // Las bajas se ven, pero tenues: no compiten con los casos vivos.
          'circle-opacity': ['case', ['get', 'baja'], 0.55, 1],
          'circle-stroke-opacity': ['case', ['get', 'baja'], 0.55, 1],
        },
      });

      // Vista satelital opcional (si hay una fuente configurada), debajo de los puntos
      if (FUENTE_SATELITE) {
        agregarCapaSatelite(map, FUENTE_SATELITE, 'figma-points-dot');
      }
      // Parcelas (solo el dibujo, con zoom cercano): entre la foto y los puntos
      agregarCapaParcelas(map, 'figma-points-dot');
      mostrarSatelite(map, sateliteRef.current);

      // ─── Tooltip al pasar el mouse ──────────────────────────────────────────
      const hoverPopup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 8,
        className: 'figma-hover-popup',
      });

      map.on('mouseenter', 'figma-points-dot', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const feat = e.features?.[0];
        if (!feat) return;
        const coords = (feat.geometry as GeoJSON.Point).coordinates.slice() as [number, number];
        hoverPopup.setLngLat(coords).setHTML(htmlTooltip(feat.properties ?? {})).addTo(map);
      });

      map.on('mouseleave', 'figma-points-dot', () => {
        map.getCanvas().style.cursor = '';
        hoverPopup.remove();
      });

      // ─── Popup al hacer clic ────────────────────────────────────────────────
      let activeClickPopup: maplibregl.Popup | null = null;

      map.on('click', 'figma-points-dot', (e) => {
        const feat = e.features?.[0];
        if (!feat) return;
        const props = feat.properties ?? {};
        const coords = (feat.geometry as GeoJSON.Point).coordinates.slice() as [number, number];
        const id = Number(props.id);

        hoverPopup.remove();
        activeClickPopup?.remove();

        map.easeTo({
          center: coords,
          zoom: Math.max(map.getZoom(), 15.2),
          offset: window.innerWidth <= 768 ? [0, -100] : [0, 0],
          duration: 400,
        });

        const idBoton = `btn-open-detail-${id}`;
        const container = document.createElement('div');
        container.innerHTML = htmlPopup(props, idBoton);
        container.querySelector(`#${idBoton}`)?.addEventListener('click', () => {
          activeClickPopup?.remove();
          onSelectRef.current(id);
        });

        activeClickPopup = new maplibregl.Popup({
          closeButton: true,
          closeOnClick: true,
          maxWidth: '260px',
          offset: 10,
          className: 'figma-click-popup',
        })
          .setLngLat(coords)
          .setDOMContent(container)
          .addTo(map);
      });

      // ─── Clic en un lugar vacío: agregar un relevamiento con ese punto ──────
      map.on('click', (e) => {
        if (!onAgregarRef.current) return;
        // El clic sobre un punto lo maneja su capa (abre el popup del caso).
        if (map.queryRenderedFeatures(e.point, { layers: ['figma-points-dot'] }).length > 0) return;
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
        activeClickPopup = new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: '240px', offset: 6, className: 'figma-click-popup' })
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

    const updateSource = () => {
      const source = map.getSource('figma-points') as maplibregl.GeoJSONSource | undefined;
      source?.setData(featuresDe(items));
    };

    if (map.isStyleLoaded()) {
      updateSource();
    } else {
      map.once('load', updateSource);
    }
  }, [items]);

  return (
    <div className="map-fill map-fill-rel">
      <div ref={mapContainerRef} className="map-fill" />
      <AdminMapaBaseToggle activo={satelite} onChange={setSatelite} />
    </div>
  );
}
