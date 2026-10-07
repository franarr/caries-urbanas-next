'use client';

import React from 'react';
import type { FiltrosListado } from '@/lib/filtros-listado';

export interface CantidadesChips {
  todos: number;
  caries: number;
  vacancias: number;
  patrimonio: number;
  pendientes: number;
  bajas: number;
}

interface AdminFiltroChipsProps {
  filtros: FiltrosListado;
  cantidades: CantidadesChips;
  onFiltros: (parche: Partial<FiltrosListado>) => void;
}

/**
 * Chips de categoría (tipo, patrimonio, pendientes) y la vista de bajas. Los usan la barra de filtros de
 * desktop y el panel "Filtros" de mobile: es la misma lógica en los dos lugares.
 * Todo chip, salvo "Ver bajas", saca la vista de bajas: las bajas nunca se mezclan con los demás casos.
 */
export function AdminFiltroChips({ filtros, cantidades, onFiltros }: AdminFiltroChipsProps) {
  const { tipo, patrimonio, soloPendientes, soloBajas } = filtros;
  const sinFiltroDeChips = tipo === 'todos' && patrimonio === 'todos' && !soloPendientes && !soloBajas;

  return (
    <>
      <button
        type="button"
        className={`filter-chip ${sinFiltroDeChips ? 'active' : ''}`}
        onClick={() => onFiltros({ tipo: 'todos', patrimonio: 'todos', soloPendientes: false, soloBajas: false })}
      >
        Todos ({cantidades.todos})
      </button>

      <button
        type="button"
        className={`filter-chip chip-carie ${tipo === 'carie' ? 'active' : ''}`}
        onClick={() => onFiltros({ tipo: tipo === 'carie' ? 'todos' : 'carie', soloBajas: false })}
      >
        <span className="legend-dot dot-carie" />
        Caries ({cantidades.caries})
      </button>

      <button
        type="button"
        className={`filter-chip chip-vacancia ${tipo === 'vacancia' ? 'active' : ''}`}
        onClick={() => onFiltros({ tipo: tipo === 'vacancia' ? 'todos' : 'vacancia', soloBajas: false })}
      >
        <span className="legend-dot dot-vacancia" />
        Vacancias ({cantidades.vacancias})
      </button>

      <button
        type="button"
        className={`filter-chip chip-patrimonio ${patrimonio === 'patrimonio' ? 'active' : ''}`}
        onClick={() => onFiltros({ patrimonio: patrimonio === 'patrimonio' ? 'todos' : 'patrimonio', soloBajas: false })}
      >
        <span className="legend-dot dot-patrimonio-aro" />
        Patrimonio ({cantidades.patrimonio})
      </button>

      <button
        type="button"
        className={`filter-chip chip-pendientes ${soloPendientes ? 'active' : ''}`}
        onClick={() => onFiltros({ soloPendientes: !soloPendientes, soloBajas: false })}
      >
        <span className="legend-dot dot-warn" />
        Con pendientes ({cantidades.pendientes})
      </button>

      {(cantidades.bajas > 0 || soloBajas) && (
        <button
          type="button"
          className={`filter-chip ${soloBajas ? 'active' : ''}`}
          aria-pressed={soloBajas}
          onClick={() => onFiltros({ soloBajas: !soloBajas })}
        >
          Ver bajas ({cantidades.bajas})
        </button>
      )}
    </>
  );
}
