'use client';

import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { ChevronUp } from 'lucide-react';
import React, { useMemo, useRef, useState } from 'react';
import { RelevamientoResumen, Catalogos, estadoInfo, pendientesLabel, type FormatoExport } from '@/lib/api-admin';
import { AdminFigmaMap } from './AdminFigmaMap';
import { AdminFiltroChips } from './AdminFiltroChips';
import { AdminFiltroCombo } from './AdminFiltroCombo';
import { AdminFiltrosSheet } from './AdminFiltrosSheet';
import { AdminRowMenu } from './AdminRowMenu';
import { AdminSeleccionCasos } from './AdminSeleccionCasos';
import { contarFiltrosActivos, filtrarListado, sinBajas, textoResumen, type FiltrosListado } from '@/lib/filtros-listado';
import { formatearNroCaso } from '@/lib/ficha-vista';
import { PASO_LISTA, cantidadVigente, hayMas, llegoAlFinal, siguienteCantidad } from '@/lib/lista-continua';
import type { VistaListado } from '@/lib/admin-nav';
import { cargarFotosPorCaso } from '@/lib/mapa-panel';
import type { OpcionFiltro } from '@/lib/combobox-filtro';

interface AdminFigmaDashboardProps {
  items: RelevamientoResumen[];
  catalogos: Catalogos | undefined;
  isLoading?: boolean;
  selectedId: number | null;
  /** Mobile: cuánto se ve de la lista. Sale de la URL, así la barra de abajo y la cajonera no se contradicen. */
  vista: VistaListado;
  onVista: (vista: VistaListado) => void;
  /** Filtros y página del listado: viven en el padre para conservarse al abrir una ficha y volver. */
  filtros: FiltrosListado;
  /** Aplica un parche; si cambia un filtro, la página vuelve a 1. */
  onFiltros: (parche: Partial<FiltrosListado>) => void;
  onSelectCase: (id: number) => void;
  /** Ausente cuando el rol no puede escribir: no se muestra el botón de alta. Con coordenada, viene del mapa. */
  onAddCase?: (geo?: { lat: number; lng: number }) => void;
  /** Exporta lo que se está viendo (§8.1a). Cualquier rol: la planilla no lleva datos restringidos. */
  onExportar: (formato: FormatoExport, visibles: RelevamientoResumen[]) => void;
  exportando: boolean;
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
  vista,
  onVista,
  filtros,
  onFiltros,
  onSelectCase,
  onAddCase,
  onExportar,
  exportando,
}: AdminFigmaDashboardProps) {
  const {
    search,
    distrito: selectedDistrito,
    tipo: selectedTipo,
    patrimonio: selectedPatrimonio,
    vecinal: selectedVecinal,
    zona: selectedZona,
    rou: selectedRou,
    soloPendientes,
    soloBajas,
    seleccion,
    pagina: currentPage,
  } = filtros;
  const drawerState = ({ mapa: 'peek', media: 'half', lista: 'full' } as const)[vista];
  // Fotos públicas de portada (la misma descarga que usan los popups del mapa).
  const { data: fotos } = useQuery({ queryKey: ['fotos-publicas'], queryFn: cargarFotosPorCaso, staleTime: 1000 * 60 * 10 });
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const pageSize = 20;

  // Cajonera de mobile. Arrastrar hacia arriba agranda la lista; hacia abajo la cierra. Tocar abre o cierra.
  const inicioY = useRef<number | null>(null);
  const arrastro = useRef(false);

  const alApoyar = (e: React.PointerEvent<HTMLButtonElement>) => {
    inicioY.current = e.clientY;
    arrastro.current = false;
    // Si el dedo o el mouse sale de la manija, el gesto sigue siendo suyo.
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const alSoltar = (e: React.PointerEvent) => {
    if (inicioY.current == null) return;
    const delta = e.clientY - inicioY.current;
    inicioY.current = null;
    if (Math.abs(delta) < 12) return; // fue un toque: lo resuelve el clic
    arrastro.current = true;
    onVista(delta > 0 ? 'mapa' : vista === 'mapa' ? 'media' : 'lista');
  };

  const alTocarManija = () => {
    if (arrastro.current) { arrastro.current = false; return; } // el clic que sigue a un arrastre
    onVista(vista === 'mapa' ? 'media' : 'mapa');
  };

  // El listado trae las bajas (§8.1): los conteos y el mapa usan solo los casos vivos; las bajas tienen su vista aparte.
  const vivos = useMemo(() => sinBajas(todos), [todos]);
  const totalBajas = todos.length - vivos.length;
  const filtered = useMemo(() => filtrarListado(todos, filtros), [todos, filtros]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Mobile: lista continua. La cantidad cargada se guarda con la clave de los filtros, así vuelve al primer paso si cambian.
  const claveFiltros = JSON.stringify([search, selectedDistrito, selectedTipo, selectedPatrimonio, selectedVecinal, selectedZona, selectedRou, soloPendientes, soloBajas, seleccion]);
  const [cargadas, setCargadas] = useState({ clave: '', cantidad: PASO_LISTA });
  const mostradas = cantidadVigente(cargadas, claveFiltros);
  const tarjetas = filtered.slice(0, mostradas);
  const quedanTarjetas = hayMas(mostradas, filtered.length);

  // Al llegar al final de la lista, se agrega otro paso de tarjetas.
  const alScrollLista = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (quedanTarjetas && llegoAlFinal(el.scrollTop, el.clientHeight, el.scrollHeight)) {
      setCargadas({ clave: claveFiltros, cantidad: siguienteCantidad(mostradas, filtered.length) });
    }
  };

  const getStatusBadge = (item: RelevamientoResumen) => {
    if (item.estado_registro === 'eliminada') {
      return <span className="pill">{estadoInfo('eliminada').label}</span>;
    }
    // El tipo es carie o vacancia; patrimonio es una marca aparte, en su propia pastilla.
    const tipo =
      item.tipo === 'vacancia' ? (
        <span className="status-badge">
          <span className="legend-dot dot-vacancia" /> Vacancia
        </span>
      ) : (
        <span className="status-badge">
          <span className="legend-dot dot-carie" /> Carie urbana
        </span>
      );
    return (
      <>
        {tipo}
        {item.patrimonio && <span className="pill pill-tipo-patrimonio">Patrimonial</span>}
      </>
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
  const cantidades = { todos: vivos.length, caries: totalCaries, vacancias: totalVacancias, patrimonio: totalPatrimonio, pendientes: totalPendientes, bajas: totalBajas };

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

  // Solo los códigos que tienen casos (el catálogo trae miles de combinaciones sin ninguno), como vecinales y zonas.
  const rous = Array.from(new Set(vivos.map((i) => i.rou).filter((v): v is string => Boolean(v))))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((nombre) => ({ nombre, cantidad: vivos.filter((i) => i.rou === nombre).length }));

  const opcionesDistrito: OpcionFiltro[] = distritos.map((d) => ({ valor: d.nombre, etiqueta: capitalizar(d.nombre), cantidad: d.cantidad }));
  const opcionesVecinal: OpcionFiltro[] = vecinales.map((v) => ({ valor: v.nombre, etiqueta: capitalizar(v.nombre), cantidad: v.cantidad }));
  const opcionesZona: OpcionFiltro[] = zonas.map((z) => ({ valor: z.nombre, etiqueta: `Zona ${z.nombre}`, cantidad: z.cantidad }));
  const opcionesRou: OpcionFiltro[] = rous.map((r) => ({ valor: r.nombre, etiqueta: r.nombre, cantidad: r.cantidad }));

  const filtrosActivos = contarFiltrosActivos(filtros);
  const conteoMobile = textoResumen({ total: filtered.length, confirmados: 0 }).total;

  const abrirConTeclado = (e: React.KeyboardEvent, id: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelectCase(id);
    }
  };

  return (
    <div className={`split-dashboard drawer-${drawerState}`}>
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
            <span className="legend-item" title="Marca: el punto conserva el color de su tipo y suma un aro">
              <span className="legend-dot dot-patrimonio-aro" /> Patrimonio ({totalPatrimonio})
            </span>
            {soloBajas && (
              <span className="legend-item">
                <span className="legend-dot dot-baja" /> Bajas ({filtered.length})
              </span>
            )}
          </div>
        </div>

        <div className="map-container-wrap">
          <AdminFigmaMap
            items={filtered}
            onSelectCase={onSelectCase}
            onAgregarAqui={onAddCase}
          />
          {/* Mobile: la leyenda va sobre el mapa (en desktop está en el encabezado). */}
          <div className="map-leyenda-movil">
            <span className="legend-item"><span className="legend-dot dot-carie" /> Caries</span>
            <span className="legend-item"><span className="legend-dot dot-vacancia" /> Vacancias</span>
            <span className="legend-item"><span className="legend-dot dot-patrimonio-aro" /> Patrimonio</span>
          </div>
          {/* Mobile: botón flotante para agregar, sobre la cajonera cerrada y oculto al abrirla. En desktop el alta está en la barra. */}
          {onAddCase && (
            <button type="button" className="fab-add-btn" onClick={() => onAddCase()} aria-label="Agregar relevamiento">
              <span className="fab-icon">+</span>
            </button>
          )}
        </div>
      </section>

      {/* Columna Derecha / Cajonera táctil deslizable en mobile */}
      <section className={`table-panel mobile-drawer-${drawerState}`}>
        {/* Manija: ver `alSoltar` y `alTocarManija` */}
        <button
          type="button"
          className="drawer-handle-bar"
          aria-expanded={vista !== 'mapa'}
          onPointerDown={alApoyar}
          onPointerUp={alSoltar}
          onPointerCancel={() => { inicioY.current = null; }}
          onClick={alTocarManija}
        >
          <span className="drawer-handle" />
          <span className="drawer-mobile-title">
            {conteoMobile}
            <ChevronUp aria-hidden="true" className="drawer-flecha" />
          </span>
        </button>

        <div className="table-controls">
          <div className="toolbar-row">
            <div className="search-input-wrap">
              <input
                type="search"
                placeholder="Buscar por dirección o número…"
                aria-label="Buscar por dirección o número de caso"
                value={search}
                onChange={(e) => onFiltros({ search: e.target.value })}
                onFocus={() => { if (vista === 'mapa') onVista('media'); }}
                className="clean-input"
              />
            </div>
            <button type="button" className="btn-outline btn-filtros" onClick={() => setFiltrosAbiertos(true)} aria-haspopup="dialog">
              Filtros
              {filtrosActivos > 0 && <span className="filtros-badge" aria-label={`${filtrosActivos} activos`}>{filtrosActivos}</span>}
            </button>
            <AdminRowMenu
              boton={{
                texto: exportando ? 'Exportando…' : 'Exportar',
                className: 'btn-outline btn-exportar',
                disabled: exportando || filtered.length === 0,
                title: `Descargar los ${filtered.length} casos que se ven, sin titulares ni datos restringidos`,
              }}
              items={[
                { label: 'Excel (.xlsx)', onClick: () => onExportar('xlsx', filtered) },
                { label: 'CSV (.csv)', onClick: () => onExportar('csv', filtered) },
              ]}
            />
            {onAddCase && (
              <button type="button" className="btn-main btn-agregar" onClick={() => onAddCase()}>
                Agregar relevamiento
              </button>
            )}
          </div>

          {/* Desktop: categorías a la izquierda y selectores a la derecha. En mobile viven en el panel "Filtros". */}
          <div className="controls-filter-bar filtros-desktop">
            <div className="category-chips-group">
              <AdminFiltroChips filtros={filtros} cantidades={cantidades} onFiltros={onFiltros} />
            </div>

            <div className="filters-select-group">
              <AdminSeleccionCasos id="filtro-seleccion" compacto valor={seleccion} onChange={(v) => onFiltros({ seleccion: v })} />
              <div className="district-select-wrap">
                <AdminFiltroCombo
                  etiqueta="Distrito"
                  titulo="Distrito de descentralización"
                  valor={selectedDistrito}
                  opciones={opcionesDistrito}
                  todosLabel="Todos"
                  onChange={(v) => onFiltros({ distrito: v })}
                />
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
              </div>
              <div className="district-select-wrap">
                <AdminFiltroCombo
                  etiqueta="ROU"
                  titulo="Zonificación (ROU)"
                  valor={selectedRou}
                  opciones={opcionesRou}
                  todosLabel="Todas"
                  onChange={(v) => onFiltros({ rou: v })}
                />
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

        {/* Mobile: lista continua, sin "Anterior / Siguiente". Carga más al llegar al final. */}
        <div className="table-wrap mobile-cards-list" onScroll={alScrollLista}>
          {filtered.length === 0 ? (
            <div className="lista-vacia">
              {isLoading ? 'Cargando relevamientos…' : 'No se encontraron inmuebles con estos filtros.'}
            </div>
          ) : (
            <>
              {tarjetas.map((item, idx) => (
                <div
                  key={`mob-${item.id}-${idx}`}
                  className="mobile-case-card"
                  role="link"
                  tabIndex={0}
                  onClick={() => onSelectCase(item.id)}
                  onKeyDown={(e) => abrirConTeclado(e, item.id)}
                >
                  <div className="mcard-foto">
                    {fotos?.get(item.id) && <Image src={fotos.get(item.id)!} alt="" width={72} height={72} />}
                  </div>
                  <div className="mcard-datos">
                    <div className="mcard-dir">{item.direccion || item.nombre || 'Sin dirección registrada'}</div>
                    <div className="mcard-meta">
                      <span className="case-id">{formatearNroCaso(item.nro_relevamiento)}</span>
                      {getStatusBadge(item)}
                      <span className="case-district">{item.distrito || 'Sin distrito'}</span>
                    </div>
                    {item.pendientes > 0 && <div className="mcard-falta">{pendientesLabel(item.pendientes)}</div>}
                  </div>
                </div>
              ))}
              {!quedanTarjetas && (
                <div className="lista-fin">{filtered.length} {filtered.length === 1 ? 'relevamiento' : 'relevamientos'} en total</div>
              )}
            </>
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

      {filtrosAbiertos && (
        <AdminFiltrosSheet
          filtros={filtros}
          onFiltros={onFiltros}
          cantidades={cantidades}
          distritos={distritos}
          vecinales={vecinales}
          zonas={zonas}
          rous={rous}
          totalMostrado={filtered.length}
          formatearNombre={capitalizar}
          onClose={() => {
            setFiltrosAbiertos(false);
            if (vista === 'mapa') onVista('media');
          }}
        />
      )}
    </div>
  );
}
