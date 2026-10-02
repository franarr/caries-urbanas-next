'use client';

import React from 'react';
import { FUENTE_SATELITE } from '@/lib/mapa-base';

interface AdminMapaBaseToggleProps {
  activo: boolean;
  onChange: (activo: boolean) => void;
}

/**
 * Alterna entre el mapa de calles y la vista satelital. Se coloca sobre el mapa (el contenedor tiene que ser
 * `position: relative`). Sin una fuente configurada (lib/mapa-base) no se muestra nada.
 * Con satélite activo muestra la atribución que exige el proveedor.
 */
export function AdminMapaBaseToggle({ activo, onChange }: AdminMapaBaseToggleProps) {
  if (!FUENTE_SATELITE) return null;
  return (
    <>
      <button type="button" className="map-base-toggle" aria-pressed={activo} onClick={() => onChange(!activo)}>
        {activo ? 'Mapa' : 'Satélite'}
      </button>
      {activo && <span className="map-atribucion">{FUENTE_SATELITE.atribucion}</span>}
    </>
  );
}
