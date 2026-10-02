'use client';

import React, { useMemo, useRef, useState } from 'react';
import { RelevamientoResumen, Catalogos, estadoInfo, pendientesLabel } from '@/lib/api-admin';
import { AdminFigmaMap } from './AdminFigmaMap';
import { AdminFiltroCombo } from './AdminFiltroCombo';
import { filtrarListado, sinBajas, type FiltrosListado } from '@/lib/filtros-listado';
import { formatearNroCaso } from '@/lib/ficha-vista';
import type { OpcionFiltro } from '@/lib/combobox-filtro';

interface AdminFigmaDashboardProps {
  items: RelevamientoResumen[];
  catalogos: Catalogos | undefined;
  isLoading?: boolean;
  selectedId: number | null;
  /** Filtros y página del listado: viven en el padre para conservarse al abrir una ficha y volver. */
  filtros: FiltrosListado;
  /** Aplica un parche; si cambia un filtro, la página vuelve a 1. */
  onFiltros: (parche: Partial<FiltrosListado>) => void;
  onSelectCase: (id: number) => void;
  /** Ausente cuando el rol no puede escribir: no se muestra el botón de alta. */
  onAddCase?: () => void;
}

const DISTRITOS_FALLBACK = ['CENTRO', 'ESTE', 'LA COSTA', 'NORESTE', 'NOROESTE', 'NORTE', 'OESTE', 'SUROESTE'];

function capitalizar(s: string): string {
  return s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

export function AdminFigmaDashboard({
  items: todos,
  catalogos,
  isLoading = false,
  selectedId,
  filtros,
  onFiltros,
  onSelectCase,
  onAddCase,
}: AdminFigmaDashboardProps) {
  const {
    search,
    distrito: selectedDistrito,
    tipo: selectedTipo,
    patrimonio: selectedPatrimonio,
    vecinal: selectedVecinal,
    zona: selectedZona,
    soloPendientes,
    soloBajas,
    pagina: currentPage,
  } = filtros;
  const [drawerState, setDrawerState] = useState<'peek' | 'half' | 'full'>('peek');
  const pageSize = 20;

  // Manejo de arrastre táctil con el dedo para la cajonera mobile
  const touchStartY = useRef<number>(0);
  const isDragging = useRef<boolean>(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    isDragging.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    isDragging.current = false;
    const touchEndY = e.changedTouches[0].clientY;
    const deltaY = touchEndY - touchStartY.current;

    // Deslizó hacia arriba con el dedo
    if (deltaY < -35) {
      if (drawerState === 'peek') setDrawerState('half');
      else if (drawerState === 'half') setDrawerState('full');
    }
    // Deslizó hacia abajo con el dedo
    else if (deltaY > 35) {
      if (drawerState === 'full') setDrawerState('half');
      else if (drawerState === 'half') setDrawerState('peek');
    }
  };

  const toggleDrawer = () => {
    if (drawerState === 'peek') setDrawerState('half');
    else if (drawerState === 'half') setDrawerState('full');
    else setDrawerState('half');
  };

  // El listado trae las bajas (§8.1): los conteos y el mapa usan solo los casos vivos; las bajas tienen su vista aparte.
  const vivos = useMemo(() => sinBajas(todos), [todos]);
  const totalBajas = todos.length - vivos.length;
  const filtered = useMemo(() => filtrarListado(todos, filtros), [todos, filtros]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const getStatusBadge = (item: RelevamientoResumen) => {
    if (item.estado_registro === 'eliminada') {
      return <span className="pill">{estadoInfo('eliminada').label}</span>;
    }
    if (item.patrimonio) {
      return (
        <span className="status-badge">
          <span className="legend-dot dot-patrimonio" /> Patrimonio
        </span>
      );
    }
    if (item.tipo === 'vacancia') {
      return (
        <span className="status-badge">
          <span className="legend-dot dot-vacancia" /> Vacancia
        </span>
      );
    }
    return (
      <span className="status-badge">
        <span className="legend-dot dot-carie" /> Carie urbana
      </span>
    );
  };

  const getPendientesBadge = (item: RelevamientoResumen) => {
    if (!(item.pendientes > 0)) return null;
    return (
      <span className="status-badge status-badge-warn">
        <span className="legend-dot dot-warn" />
        {pendientesLabel(item.pendientes)}
      </span>
    );
  };

  // Conteos sobre los casos vivos
  const totalCaries = vivos.filter((i) => (i.tipo || 'carie') === 'carie').length;
  const totalVacancias = vivos.filter((i) => i.tipo === 'vacancia').length;
  const totalPatrimonio = vivos.filter((i) => i.patrimonio).length;
  const totalPendientes = vivos.filter((i) => i.pendientes > 0).length;

  const distritos = (catalogos?.distritos?.map((d) => d.nombre) ?? DISTRITOS_FALLBACK).map((nombre) => ({
    nombre,
    cantidad: vivos.filter((i) => (i.distrito || '').toUpperCase() === nombre.toUpperCase()).length,
  }));

  const vecinales = Array.from(new Set(vivos.map((i) => i.vecinal).filter((v): v is string => Boolean(v))))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((nombre) => ({ nombre, cantidad: vivos.filter((i) => i.vecinal === nombre).length }));

  const zonas = Array.from(new Set(vivos.map((i) => i.zona_inmobiliaria).filter((v): v is string => Boolean(v))))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((nombre) => ({ nombre, cantidad: vivos.filter((i) => i.zona_inmobiliaria === nombre).length }));

  const opcionesDistrito: OpcionFiltro[] = distritos.map((d) => ({ valor: d.nombre, etiqueta: capitalizar(d.nombre), cantidad: d.cantidad }));
  const opcionesVecinal: OpcionFiltro[] = vecinales.map((v) => ({ valor: v.nombre, etiqueta: capitalizar(v.nombre), cantidad: v.cantidad }));
  const opcionesZona: OpcionFiltro[] = zonas.map((z) => ({ valor: z.nombre, etiqueta: `Zona ${z.nombre}`, cantidad: z.cantidad }));

  const sinFiltroDeChips = selectedTipo === 'todos' && selectedPatrimonio === 'todos' && !soloPendientes && !soloBajas;

  const abrirConTeclado = (e: React.KeyboardEvent, id: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectCase(id);
    }
  };

  return (
    <div className="split-dashboard">
      {/* Columna Izquierda: Mapa */}
      <section className="map-panel">
        <div className="panel-header">
          <span className="panel-title">Mapa</span>
          <div className="map-legend">
            <span className="legend-item">
              <span className="legend-dot dot-carie" /> Caries ({totalCaries})
            </span>
            <span className="legend-item">
              <span className="legend-dot dot-vacancia" /> Vacancias ({totalVacancias})
            </span>
            <span className="legend-item">
              <span className="legend-dot dot-patrimonio" /> Patrimonio ({totalPatrimonio})
            </span>
          </div>
        </div>

        <div className="map-container-wrap">
          <AdminFigmaMap
            items={filtered.filter((i) => i.estado_registro !== 'eliminada')}
            onSelectCase={onSelectCase}
          />
          {/* Mobile: botón flotante para agregar. En desktop el alta está en la barra de herramientas. */}
          {onAddCase && (
            <button type="button" className="fab-add-btn" onClick={onAddCase} aria-label="Agregar relevamiento">
              <span className="fab-icon">+</span>
            </button>
          )}
        </div>
      </section>

      {/* Columna Derecha / Cajonera táctil deslizable en mobile */}
      <section className={`table-panel mobile-drawer-${drawerState}`}>
        {/* Manija táctil para deslizar con el dedo en mobile */}
        <div
          className="drawer-handle-bar"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={toggleDrawer}
        >
          <div className="drawer-handle" />
          <div className="drawer-mobile-row">
            <span className="drawer-mobile-title">
              Inmuebles ({filtered.length})
            </span>
          </div>
        </div>

        <div className="table-controls">
          <div className="toolbar-row">
            <div className="search-input-wrap">
              <input
                type="search"
                placeholder="Buscar por dirección o número de caso…"
                aria-label="Buscar por dirección o número de caso"
                value={search}
                onChange={(e) => onFiltros({ search: e.target.value })}
                className="clean-input"
              />
            </div>
            {onAddCase && (
              <button type="button" className="btn-main btn-agregar" onClick={onAddCase}>
                Agregar relevamiento
              </button>
            )}
          </div>

          {/* Categorías a la izquierda y selectores a la derecha */}
          <div className="controls-filter-bar">
            <div className="category-chips-group">
              <button
                type="button"
                className={`filter-chip ${sinFiltroDeChips ? 'active' : ''}`}
                onClick={() => onFiltros({ tipo: 'todos', patrimonio: 'todos', soloPendientes: false, soloBajas: false })}
              >
                Todos ({vivos.length})
              </button>

              <button
                type="button"
                className={`filter-chip chip-carie ${selectedTipo === 'carie' ? 'active' : ''}`}
                onClick={() => onFiltros({ tipo: selectedTipo === 'carie' ? 'todos' : 'carie', soloBajas: false })}
              >
                <span className="legend-dot dot-carie" />
                Caries ({totalCaries})
              </button>

              <button
                type="button"
                className={`filter-chip chip-vacancia ${selectedTipo === 'vacancia' ? 'active' : ''}`}
                onClick={() => onFiltros({ tipo: selectedTipo === 'vacancia' ? 'todos' : 'vacancia', soloBajas: false })}
              >
                <span className="legend-dot dot-vacancia" />
                Vacancias ({totalVacancias})
              </button>

              <button
                type="button"
                className={`filter-chip chip-patrimonio ${selectedPatrimonio === 'patrimonio' ? 'active' : ''}`}
                onClick={() => onFiltros({ patrimonio: selectedPatrimonio === 'patrimonio' ? 'todos' : 'patrimonio', soloBajas: false })}
              >
                <span className="legend-dot dot-patrimonio" />
                Patrimonio ({totalPatrimonio})
              </button>

              <button
                type="button"
                className={`filter-chip chip-pendientes ${soloPendientes ? 'active' : ''}`}
                onClick={() => onFiltros({ soloPendientes: !soloPendientes, soloBajas: false })}
              >
                <span className="legend-dot dot-warn" />
                Con pendientes ({totalPendientes})
              </button>

              {(totalBajas > 0 || soloBajas) && (
                <button
                  type="button"
                  className={`filter-chip ${soloBajas ? 'active' : ''}`}
                  aria-pressed={soloBajas}
                  onClick={() => onFiltros({ soloBajas: !soloBajas })}
                >
                  Ver bajas ({totalBajas})
                </button>
              )}
            </div>

            {/* Distrito, vecinal y zona: con buscador en desktop, `<select>` nativo en mobile */}
            <div className="filters-select-group">
              <div className="district-select-wrap">
                <AdminFiltroCombo
                  etiqueta="Distrito"
                  titulo="Distrito de descentralización"
                  valor={selectedDistrito}
                  opciones={opcionesDistrito}
                  todosLabel="Todos"
                  onChange={(v) => onFiltros({ distrito: v })}
                />
                <select
                  value={selectedDistrito}
                  onChange={(e) => onFiltros({ distrito: e.target.value })}
                  className="clean-select filtro-nativo"
                  aria-label="Distrito de descentralización"
                >
                  <option value="todos">Distrito: todos</option>
                  {distritos.map((d) => (
                    <option key={d.nombre} value={d.nombre}>{capitalizar(d.nombre)} ({d.cantidad})</option>
                  ))}
                </select>
              </div>

              <div className="district-select-wrap">
                <AdminFiltroCombo
                  etiqueta="Vecinal"
                  titulo="Vecinal"
                  valor={selectedVecinal}
                  opciones={opcionesVecinal}
                  todosLabel="Todas"
                  onChange={(v) => onFiltros({ vecinal: v })}
                />
                <select
                  value={selectedVecinal}
                  onChange={(e) => onFiltros({ vecinal: e.target.value })}
                  className="clean-select filtro-nativo"
                  aria-label="Vecinal"
                >
                  <option value="todos">Vecinal: todas</option>
                  {vecinales.map((v) => (
                    <option key={v.nombre} value={v.nombre}>{capitalizar(v.nombre)} ({v.cantidad})</option>
                  ))}
                </select>
              </div>

              <div className="district-select-wrap">
                <AdminFiltroCombo
                  etiqueta="Zona inmobiliaria"
                  titulo="Zona inmobiliaria"
                  valor={selectedZona}
                  opciones={opcionesZona}
                  todosLabel="Todas"
                  onChange={(v) => onFiltros({ zona: v })}
                />
                <select
                  value={selectedZona}
                  onChange={(e) => onFiltros({ zona: e.target.value })}
                  className="clean-select filtro-nativo"
                  aria-label="Zona inmobiliaria"
                >
                  <option value="todos">Zona inmobiliaria: todas</option>
                  {zonas.map((z) => (
                    <option key={z.nombre} value={z.nombre}>Zona {z.nombre} ({z.cantidad})</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Tabla tradicional en Desktop con scroll vertical fluido. Toda la fila abre el caso. */}
        <div className="table-wrap desktop-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th className="th-caso">Caso</th>
                <th>Dirección</th>
                <th>Distrito</th>
                <th className="th-clasif">Clasificación</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={4} className="td-vacio">
                    {isLoading
                      ? 'Cargando relevamientos…'
                      : soloBajas
                        ? 'No hay relevamientos dados de baja con los filtros seleccionados.'
                        : 'No se encontraron inmuebles registrados con los filtros seleccionados.'}
                  </td>
                </tr>
              ) : (
                paginated.map((item, idx) => (
                  <tr
                    key={`desk-${item.id}-${idx}`}
                    className={item.id === selectedId ? 'fila-activa' : undefined}
                    tabIndex={0}
                    onClick={() => onSelectCase(item.id)}
                    onKeyDown={(e) => abrirConTeclado(e, item.id)}
                  >
                    <td className="case-id">{formatearNroCaso(item.nro_relevamiento)}</td>
                    <td className="case-addr">{item.direccion || item.nombre || 'Sin dirección registrada'}</td>
                    <td className="case-district">{item.distrito || 'Sin distrito'}</td>
                    <td>{getStatusBadge(item)}{getPendientesBadge(item)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Lista de tarjetas táctiles en Mobile: scroll continuo sin límite artificial */}
        <div className="table-wrap mobile-cards-list">
          {filtered.length === 0 ? (
            <div className="lista-vacia">
              {isLoading ? 'Cargando relevamientos…' : 'No se encontraron inmuebles registrados.'}
            </div>
          ) : (
            filtered.map((item, idx) => (
              <div
                key={`mob-${item.id}-${idx}`}
                className="mobile-case-card"
                onClick={() => onSelectCase(item.id)}
              >
                <div className="card-top">
                  <span className="case-id">Caso {formatearNroCaso(item.nro_relevamiento)}</span>
                  {getStatusBadge(item)}
                  {getPendientesBadge(item)}
                </div>
                <div className="case-addr">
                  {item.direccion || item.nombre || 'Sin dirección registrada'}
                </div>
                <div className="card-bottom">
                  <span className="case-district">{item.distrito || 'Sin distrito'}</span>
                  <span className="action-btn-link">Ver archivo ›</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="table-pagination">
          <span>
            {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} a{' '}
            {Math.min(currentPage * pageSize, filtered.length)} de {filtered.length} casos
          </span>

          <div className="pagination-controls">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onFiltros({ pagina: currentPage - 1 })}
              className="page-btn"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => onFiltros({ pagina: currentPage + 1 })}
              className="page-btn"
            >
              Siguiente
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
