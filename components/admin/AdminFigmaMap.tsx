'use client';

import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { RelevamientoResumen, pendientesLabel as calcPendientesLabel } from '@/lib/api-admin';
import { colorTipo, TOKENS, tipoVisual, type TipoInmueble } from '@/lib/admin-tokens';

// Worker para Turbopack
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

interface AdminFigmaMapProps {
  items: RelevamientoResumen[];
  selectedId: number | null;
  onSelectCase: (id: number) => void;
}

const TIPO_ETIQUETA: Record<TipoInmueble, string> = {
  carie: 'Carie urbana',
  vacancia: 'Vacancia',
  patrimonio: 'Patrimonio',
};

export function AdminFigmaMap({ items, selectedId, onSelectCase }: AdminFigmaMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const onSelectRef = useRef(onSelectCase);
  const itemsRef = useRef(items);

  useEffect(() => {
    onSelectRef.current = onSelectCase;
    itemsRef.current = items;
  }, [onSelectCase, items]);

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
      const valid = itemsRef.current.filter((i) => i.lat != null && i.lng != null);

      map.addSource('figma-points', {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: valid.map((i) => ({
            type: 'Feature',
            id: i.id,
            geometry: {
              type: 'Point',
              coordinates: [i.lng!, i.lat!],
            },
            properties: {
              id: i.id,
              nro: i.nro_relevamiento,
              direccion: i.direccion || i.nombre || 'Sin direccion',
              distrito: i.distrito || 'CENTRO',
              tipo: i.tipo || 'carie',
              patrimonio: Boolean(i.patrimonio),
              estado: i.estado_registro || 'carga',
              pendientes: i.pendientes,
            },
          })),
        },
      });

      // Halo blanco exterior
      map.addLayer({
        id: 'figma-points-halo',
        type: 'circle',
        source: 'figma-points',
        paint: {
          'circle-radius': 7,
          'circle-color': TOKENS['--surface'],
          'circle-opacity': 0.9,
          'circle-stroke-width': 1,
          'circle-stroke-color': TOKENS['--border'],
        },
      });

      // Puntos de color segun tipo
      map.addLayer({
        id: 'figma-points-dot',
        type: 'circle',
        source: 'figma-points',
        paint: {
          'circle-radius': 4.5,
          'circle-color': [
            'case',
            ['get', 'patrimonio'], colorTipo('patrimonio'),
            ['==', ['get', 'tipo'], 'vacancia'], colorTipo('vacancia'),
            colorTipo('carie'),
          ],
        },
      });

      // ─── Hover popup ─────────────────────────────────────────────────────────
      const hoverPopup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 8,
        className: 'figma-hover-popup',
      });

      map.on('mouseenter', 'figma-points-dot', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        if (e.features && e.features[0]) {
          const feat = e.features[0];
          const props = feat.properties;
          const coords = (feat.geometry as any).coordinates.slice();

          const caseNum = `#${String(props?.nro || props?.id).padStart(4, '0')}`;
          const address = props?.direccion || 'Sin direccion';
          const tv = tipoVisual(props?.tipo, props?.patrimonio === true || props?.patrimonio === 'true');

          const html = `
            <div class="hover-tooltip">
              <div class="hover-top">
                <span class="hover-id">Caso ${caseNum}</span>
                <span class="hover-action">Ver archivo &rsaquo;</span>
              </div>
              <div class="hover-address">${address}</div>
              <span class="pill pill-tipo-${tv}">${TIPO_ETIQUETA[tv]}</span>
            </div>
          `;

          hoverPopup.setLngLat(coords).setHTML(html).addTo(map);
        }
      });

      map.on('mouseleave', 'figma-points-dot', () => {
        map.getCanvas().style.cursor = '';
        hoverPopup.remove();
      });

      // ─── Click popup ─────────────────────────────────────────────────────────
      let activeClickPopup: maplibregl.Popup | null = null;

      map.on('click', 'figma-points-dot', (e) => {
        if (e.features && e.features[0]) {
          const feat = e.features[0];
          const props = feat.properties;
          const coords = (feat.geometry as any).coordinates.slice();
          const id = Number(props?.id);

          hoverPopup.remove();
          if (activeClickPopup) activeClickPopup.remove();

          map.easeTo({
            center: coords,
            zoom: Math.max(map.getZoom(), 15.2),
            offset: window.innerWidth <= 768 ? [0, -100] : [0, 0],
            duration: 400,
          });

          const caseNum = `#${String(props?.nro || id).padStart(4, '0')}`;
          const address = props?.direccion || 'Sin direccion registrada';
          const distrito = props?.distrito || '';
          const tipo: string = props?.tipo || 'carie';
          const patrimonio: boolean = props?.patrimonio === true || props?.patrimonio === 'true';
          const pendientes = Number(props?.pendientes) || 0;
          const pendientesLabel = calcPendientesLabel(pendientes);

          const tv = tipoVisual(tipo, patrimonio);

          const container = document.createElement('div');
          container.className = 'map-click-card';
          container.innerHTML = `
            <div class="map-click-head tipo-bg-${tv}">
              <span class="map-click-id">Caso ${caseNum}</span>
            </div>
            <div class="map-click-body">
              <div class="map-click-address">${address}</div>
              ${distrito ? `<div class="map-click-distrito">${distrito}</div>` : ''}
              <div class="map-click-pills">
                <span class="pill pill-tipo-${tv}">${TIPO_ETIQUETA[tv]}</span>
                ${pendientes > 0 ? `<span class="pill pill-warn">${pendientesLabel}</span>` : ''}
              </div>
              <button id="btn-open-detail-${id}" class="btn-main map-click-btn">
                Ver archivo completo &rarr;
              </button>
            </div>
          `;

          const btn = container.querySelector(`#btn-open-detail-${id}`);
          btn?.addEventListener('click', () => {
            activeClickPopup?.remove();
            onSelectRef.current(id);
          });

          activeClickPopup = new maplibregl.Popup({
            closeButton: true,
            closeOnClick: true,
            maxWidth: '260px',
            offset: 12,
            className: 'figma-click-popup',
          })
            .setLngLat(coords)
            .setDOMContent(container)
            .addTo(map);
        }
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
      if (source) {
        const valid = items.filter((i) => i.lat != null && i.lng != null);
        source.setData({
          type: 'FeatureCollection',
          features: valid.map((i) => ({
            type: 'Feature',
            id: i.id,
            geometry: {
              type: 'Point',
              coordinates: [i.lng!, i.lat!],
            },
            properties: {
              id: i.id,
              nro: i.nro_relevamiento,
              direccion: i.direccion || i.nombre || 'Sin direccion',
              distrito: i.distrito || 'CENTRO',
              tipo: i.tipo || 'carie',
              patrimonio: Boolean(i.patrimonio),
              estado: i.estado_registro || 'carga',
              pendientes: i.pendientes,
            },
          })),
        });
      }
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
    </div>
  );
}
