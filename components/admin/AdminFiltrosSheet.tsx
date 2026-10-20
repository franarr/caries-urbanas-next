'use client';

import React from 'react';
import type { FiltrosListado } from '@/lib/filtros-listado';
import { contarFiltrosActivos } from '@/lib/filtros-listado';
import { AdminFiltroChips, type CantidadesChips } from './AdminFiltroChips';
import { AdminModalShell } from './AdminModalShell';
import { AdminSeleccionCasos } from './AdminSeleccionCasos';

interface OpcionConteo {
  nombre: string;
  cantidad: number;
}

interface AdminFiltrosSheetProps {
  filtros: FiltrosListado;
  onFiltros: (parche: Partial<FiltrosListado>) => void;
  cantidades: CantidadesChips;
  distritos: OpcionConteo[];
  vecinales: OpcionConteo[];
  zonas: OpcionConteo[];
  rous: OpcionConteo[];
  /** Cuántos casos quedan con los filtros actuales: va en el botón "Ver N casos". */
  totalMostrado: number;
  /** Para mostrar los nombres como en desktop ("Centro", no "CENTRO"). */
  formatearNombre: (s: string) => string;
  onClose: () => void;
}

const SIN_FILTROS: Partial<FiltrosListado> = {
  distrito: 'todos',
  vecinal: 'todos',
  zona: 'todos',
  rou: 'todos',
  tipo: 'todos',
  patrimonio: 'todos',
  soloPendientes: false,
  soloBajas: false,
  seleccion: '',
};

/** Mobile: los filtros viven acá, en una hoja que sube desde abajo, y no ocupan lugar en la pantalla principal. */
export function AdminFiltrosSheet({ filtros, onFiltros, cantidades, distritos, vecinales, zonas, rous, totalMostrado, formatearNombre, onClose }: AdminFiltrosSheetProps) {
  const activos = contarFiltrosActivos(filtros);

  return (
    <AdminModalShell
      titulo="Filtros"
      hoja
      onClose={onClose}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" disabled={activos === 0} onClick={() => onFiltros(SIN_FILTROS)}>
            Limpiar
          </button>
          <button type="button" className="btn-main" onClick={cerrar}>
            Ver {totalMostrado} {totalMostrado === 1 ? 'caso' : 'casos'}
          </button>
        </>
      )}
    >
      <div className="crud-form">
        <section className="form-seccion">
          <h3 className="form-seccion-titulo">Tipo y estado</h3>
          <div className="sheet-chips">
            <AdminFiltroChips filtros={filtros} cantidades={cantidades} onFiltros={onFiltros} />
          </div>
        </section>

        <section className="form-seccion">
          <h3 className="form-seccion-titulo">Selección de casos</h3>
          <AdminSeleccionCasos id="sheet-seleccion" valor={filtros.seleccion} onChange={(v) => onFiltros({ seleccion: v })} />
        </section>

        <section className="form-seccion">
          <h3 className="form-seccion-titulo">Ubicación</h3>
          <div className="form-field">
            <label className="form-label" htmlFor="sheet-distrito">Distrito de descentralización</label>
            <select id="sheet-distrito" className="form-select" value={filtros.distrito} onChange={(e) => onFiltros({ distrito: e.target.value })}>
              <option value="todos">Todos</option>
              {distritos.map((d) => (
                <option key={d.nombre} value={d.nombre}>{formatearNombre(d.nombre)} ({d.cantidad})</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="sheet-vecinal">Vecinal</label>
            <select id="sheet-vecinal" className="form-select" value={filtros.vecinal} onChange={(e) => onFiltros({ vecinal: e.target.value })}>
              <option value="todos">Todas</option>
              {vecinales.map((v) => (
                <option key={v.nombre} value={v.nombre}>{formatearNombre(v.nombre)} ({v.cantidad})</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="sheet-zona">Zona inmobiliaria</label>
            <select id="sheet-zona" className="form-select" value={filtros.zona} onChange={(e) => onFiltros({ zona: e.target.value })}>
              <option value="todos">Todas</option>
              {zonas.map((z) => (
                <option key={z.nombre} value={z.nombre}>Zona {z.nombre} ({z.cantidad})</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="sheet-rou">Zonificación (ROU)</label>
            <select id="sheet-rou" className="form-select" value={filtros.rou} onChange={(e) => onFiltros({ rou: e.target.value })}>
              <option value="todos">Todas</option>
              {rous.map((r) => (
                <option key={r.nombre} value={r.nombre}>{r.nombre} ({r.cantidad})</option>
              ))}
            </select>
          </div>
        </section>
      </div>
    </AdminModalShell>
  );
}
