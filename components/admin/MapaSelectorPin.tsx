'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { TOKENS } from '@/lib/admin-tokens';
import { FUENTE_SATELITE, agregarCapaSatelite, mostrarSatelite } from '@/lib/mapa-base';
import { agregarCapaParcelas } from '@/lib/parcelas';
import { AdminMapaBaseToggle } from './AdminMapaBaseToggle';

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

export interface Coordenada { lat: number; lng: number; }

interface MapaSelectorPinProps {
  valor: Coordenada | null;
  onChange: (c: Coordenada) => void;
  alto?: number;
  /** Texto mientras no hay pin. */
  ayuda?: string;
}

const CENTRO_SANTA_FE: [number, number] = [-60.7, -31.635];

/**
 * Mini-mapa donde un click coloca el pin (y se puede arrastrar). Es la
 * fuente de `lat`/`lng` del alta (§8.4) y de la corrección de pin (§8.6).
 */
export function MapaSelectorPin({ valor, onChange, alto = 220, ayuda = 'Hacé clic en el mapa para indicar la ubicación.' }: MapaSelectorPinProps) {
  const contRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const colocarRef = useRef<((lngLat: maplibregl.LngLat) => void) | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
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
    if (!contRef.current) return;

    const map = new maplibregl.Map({
      container: contRef.current,
      style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      center: valor ? [valor.lng, valor.lat] : CENTRO_SANTA_FE,
      zoom: valor ? 16 : 12.5,
      minZoom: 10,
      maxZoom: 19,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    map.getCanvas().style.cursor = 'crosshair';
    mapRef.current = map;

    const colocar = (lngLat: maplibregl.LngLat) => {
      if (!markerRef.current) {
        markerRef.current = new maplibregl.Marker({ color: TOKENS['--accent'], draggable: true })
          .setLngLat(lngLat)
          .addTo(map);
        markerRef.current.on('dragend', () => {
          const p = markerRef.current!.getLngLat();
          onChangeRef.current({ lat: p.lat, lng: p.lng });
        });
      } else {
        markerRef.current.setLngLat(lngLat);
      }
    };

    colocarRef.current = colocar;
    if (valor) colocar(new maplibregl.LngLat(valor.lng, valor.lat));

    map.on('load', () => {
      if (FUENTE_SATELITE) agregarCapaSatelite(map, FUENTE_SATELITE);
      // Referencia para poner el pin en la propiedad correcta (encima de la foto, si la hay)
      agregarCapaParcelas(map);
      mostrarSatelite(map, sateliteRef.current);
    });

    map.on('click', (e) => {
      colocar(e.lngLat);
      onChangeRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });

    // El modal anima su entrada: el contenedor cambia de tamaño después del mount.
    const t = setTimeout(() => map.resize(), 250);

    return () => {
      clearTimeout(t);
      markerRef.current = null;
      colocarRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Solo al montar: el valor posterior se sincroniza en el efecto de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Si el valor cambia desde afuera (una dirección elegida en el buscador, un reset), poner el
  // marcador ahí y llevar el mapa. Los cambios que vienen del propio mapa ya coinciden con el marcador.
  useEffect(() => {
    const map = mapRef.current;
    if (!valor || !map || !colocarRef.current) return;
    const actual = markerRef.current?.getLngLat();
    if (actual && Math.abs(actual.lat - valor.lat) <= 1e-9 && Math.abs(actual.lng - valor.lng) <= 1e-9) return;
    colocarRef.current(new maplibregl.LngLat(valor.lng, valor.lat));
    map.easeTo({ center: [valor.lng, valor.lat], zoom: Math.max(map.getZoom(), 16) });
  }, [valor]);

  return (
    <div className="pin-selector">
      <div className="map-con-toggle">
        <div ref={contRef} className="pin-selector-map" style={{ height: alto }} />
        <AdminMapaBaseToggle activo={satelite} onChange={setSatelite} />
      </div>
      <div className="coords-row coords-row-between">
        {valor ? (
          <>
            <span>Lat: {valor.lat.toFixed(6)}</span>
            <span>Lng: {valor.lng.toFixed(6)}</span>
          </>
        ) : (
          <span>{ayuda}</span>
        )}
      </div>
    </div>
  );
}
