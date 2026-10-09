'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  TIPOS_CONTACTO,
  VINCULOS_CONTACTO,
  fetchAgendaContactos,
  labelDe,
  mensajeDeError,
  puedeEscribir,
  useUsuarioSesion,
  type AgendaContactosParams,
  type TipoContacto,
  type VinculoContacto,
} from '@/lib/api-admin';
import { FILTROS_AGENDA_VACIOS, armarParametrosAgenda, contarFiltrosAgendaActivos, nroCarieCorto, type FiltrosAgenda } from '@/lib/agenda-contactos';
import { useEsMobile } from '@/lib/use-es-mobile';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminContactoValor, AdminNotaLinea } from '@/components/admin/AdminAgendaCelda';
import { AdminNotaPanel, type NotaContacto } from '@/components/admin/AdminNotaPanel';
import { AgendaBarraMovil, AgendaFiltrosHoja, AgendaListaMovil } from '@/components/admin/AdminAgendaMovil';

const TAMANIO = 25;

export default function AdminContactosPage() {
  const usuario = useUsuarioSesion();
  const escribe = puedeEscribir(usuario?.rol);

  // `filtros` es lo que se está escribiendo; `aplicados` es lo que se consultó. La lectura es auditada
  // (§8.15): se busca al enviar el formulario, no a cada tecla.
  const [filtros, setFiltros] = useState<FiltrosAgenda>(FILTROS_AGENDA_VACIOS);
  const [aplicados, setAplicados] = useState<AgendaContactosParams>({});
  const [pagina, setPagina] = useState(1);
  const [errorFiltros, setErrorFiltros] = useState<string | null>(null);
  const esMobile = useEsMobile();
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [notaAbierta, setNotaAbierta] = useState<NotaContacto | null>(null);
  const verNota = (c: { nombre: string; nro_relevamiento: number; direccion: string | null; nota: string | null }) => {
    if (c.nota) setNotaAbierta({ nombre: c.nombre, nro: c.nro_relevamiento, direccion: c.direccion, nota: c.nota });
  };

  const set = <K extends keyof FiltrosAgenda>(k: K, v: FiltrosAgenda[K]) => setFiltros((prev) => ({ ...prev, [k]: v }));

  const agendaQuery = useQuery({
    queryKey: ['admin-agenda-contactos', aplicados, pagina] as const,
    queryFn: () => fetchAgendaContactos({ ...aplicados, pagina, tamanio: TAMANIO }),
    // Cada respuesta con resultados escribe auditoría: nada de refetch automático, y se descarta rápido de memoria.
    staleTime: Infinity,
    gcTime: 1000 * 60 * 5,
    retry: false,
    enabled: escribe,
  });

  // Busca con los filtros escritos. Devuelve false si alguno es inválido (el aviso queda en errorFiltros).
  const buscar = (e: React.FormEvent): boolean => {
    e.preventDefault();
    const r = armarParametrosAgenda(filtros);
    if ('error' in r) {
      setErrorFiltros(r.error);
      return false;
    }
    setErrorFiltros(null);
    setPagina(1);
    setAplicados(r.params);
    return true;
  };
  const handleBuscar = (e: React.FormEvent) => { buscar(e); };

  const handleLimpiar = () => {
    setFiltros(FILTROS_AGENDA_VACIOS);
    setErrorFiltros(null);
    setPagina(1);
    setAplicados({});
  };

  const data = agendaQuery.data;
  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / TAMANIO)) : 1;

  return (
    <div className="admin-shell">
      <AdminHeader activeSection="contactos" centro={<span>Agenda de contactos</span>} />

      <main className="admin-main">
        <div className="admin-view-fade">
          <div className={`table-panel table-panel-pagina${esMobile ? ' agenda-panel-movil' : ''}`}>
            {usuario == null ? (
              <div className="form-hint-empty">Cargando…</div>
            ) : !escribe ? (
              <div className="form-hint-empty">La agenda de contactos es solo para los roles administrador y técnico.</div>
            ) : (
              <>
                {esMobile && (
                  <>
                    <Link href="/admin" className="agenda-volver">← Panel</Link>
                    <AgendaBarraMovil
                      q={filtros.q}
                      onQ={(q) => set('q', q)}
                      onBuscar={handleBuscar}
                      activos={contarFiltrosAgendaActivos(aplicados)}
                      onAbrirFiltros={() => setHojaAbierta(true)}
                      buscando={agendaQuery.isFetching}
                    />
                    {errorFiltros && !hojaAbierta && <div className="text-error-inline agenda-merror" role="alert">{errorFiltros}</div>}
                    {agendaQuery.error ? (
                      <div className="form-hint-empty agenda-mvacio">No se pudo cargar la agenda: {mensajeDeError(agendaQuery.error)}</div>
                    ) : agendaQuery.isLoading ? (
                      <div className="form-hint-empty agenda-mvacio">Cargando contactos…</div>
                    ) : !data || data.items.length === 0 ? (
                      <div className="form-hint-empty agenda-mvacio">No hay contactos para esta búsqueda.</div>
                    ) : (
                      <AgendaListaMovil items={data.items} onVerNota={verNota} />
                    )}
                    {hojaAbierta && (
                      <AgendaFiltrosHoja
                        filtros={filtros}
                        onCambio={set}
                        onAplicar={buscar}
                        onClose={() => setHojaAbierta(false)}
                        error={errorFiltros}
                      />
                    )}
                  </>
                )}
                {!esMobile && (<>
                <div className="table-controls">
                  <form className="agenda-filtros" onSubmit={handleBuscar}>
                    <input
                      type="search"
                      className="form-input agenda-filtro-q"
                      placeholder="Nombre, teléfono, email o nota"
                      aria-label="Buscar contacto"
                      value={filtros.q}
                      onChange={(e) => set('q', e.target.value)}
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-input agenda-filtro-nro"
                      placeholder="N° de carie"
                      aria-label="Número de carie"
                      value={filtros.nroRelevamiento}
                      onChange={(e) => set('nroRelevamiento', e.target.value)}
                    />
                    <select
                      className="form-select"
                      aria-label="Vínculo"
                      value={filtros.vinculo}
                      onChange={(e) => set('vinculo', e.target.value as VinculoContacto | 'todos')}
                    >
                      <option value="todos">Todos los vínculos</option>
                      {VINCULOS_CONTACTO.map((v) => <option key={v.valor} value={v.valor}>{v.label}</option>)}
                    </select>
                    <select
                      className="form-select"
                      aria-label="Tipo de contacto"
                      value={filtros.tipo}
                      onChange={(e) => set('tipo', e.target.value as TipoContacto | 'todos')}
                    >
                      <option value="todos">Todos los tipos</option>
                      {TIPOS_CONTACTO.map((t) => <option key={t.valor} value={t.valor}>{t.label}</option>)}
                    </select>
                    <button type="submit" className="btn-main" disabled={agendaQuery.isFetching}>Buscar</button>
                    <button type="button" className="btn-outline" onClick={handleLimpiar} disabled={agendaQuery.isFetching}>Limpiar</button>
                  </form>
                  {errorFiltros && <div className="text-error-inline" role="alert">{errorFiltros}</div>}
                  <span className="tit-audit">Acceso auditado · Ley 25.326</span>
                </div>

                <div className="tabla-scroll">
                  {agendaQuery.error ? (
                    <div className="form-hint-empty">No se pudo cargar la agenda: {mensajeDeError(agendaQuery.error)}</div>
                  ) : agendaQuery.isLoading ? (
                    <div className="form-hint-empty">Cargando contactos…</div>
                  ) : !data || data.items.length === 0 ? (
                    <div className="form-hint-empty">No hay contactos para esta búsqueda.</div>
                  ) : (
                    <table className="admin-table agenda-tabla tabla-tarjetas">
                      <thead>
                        <tr>
                          <th>Carie</th>
                          <th>Nombre</th>
                          <th>Vínculo</th>
                          <th>Tipo</th>
                          <th>Contacto</th>
                          <th>Nota</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.items.map((c) => (
                          <tr key={c.id} className="agenda-fila">
                            <td data-label="Carie" className="agenda-col-carie">
                              <Link href={`/admin?caso=${c.relevamiento_id}`} className="agenda-carie-link">
                                {nroCarieCorto(c.nro_relevamiento)}
                              </Link>
                              <div className="agenda-direccion" title={c.direccion ?? undefined}>{c.direccion ?? 'Sin dirección'}</div>
                            </td>
                            <td data-label="Nombre" className="agenda-col-nombre">{c.nombre}</td>
                            <td data-label="Vínculo"><span className="pill pill-chica">{labelDe(VINCULOS_CONTACTO, c.vinculo)}</span></td>
                            <td data-label="Tipo"><span className="pill pill-chica">{labelDe(TIPOS_CONTACTO, c.tipo)}</span></td>
                            <td data-label="Contacto"><AdminContactoValor tipo={c.tipo} valor={c.valor} /></td>
                            <td data-label="Nota"><AdminNotaLinea nota={c.nota} onVerMas={() => verNota(c)} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                </>)}

                {data && data.total > 0 && (
                  <div className="table-pagination">
                    <span>
                      {(pagina - 1) * TAMANIO + 1} a {Math.min(pagina * TAMANIO, data.total)} de {data.total} contactos
                    </span>
                    <div className="pagination-controls">
                      <button type="button" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)} className="page-btn">
                        Anterior
                      </button>
                      <button type="button" disabled={pagina >= totalPaginas} onClick={() => setPagina((p) => p + 1)} className="page-btn">
                        Siguiente
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {notaAbierta && <AdminNotaPanel contacto={notaAbierta} onClose={() => setNotaAbierta(null)} />}

      <footer className="admin-footer">
        <span>Municipalidad de la Ciudad de Santa Fe · Observatorio Urbano</span>
        <span>Dirección General de Catastro y Planeamiento</span>
      </footer>
    </div>
  );
}
