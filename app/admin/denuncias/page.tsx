'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ESTADOS_DENUNCIA,
  crearDenuncia,
  estadoDenunciaLabel,
  fetchDenuncias,
  fetchEstadisticas,
  fetchTodosRelevamientos,
  formatearFechaHora,
  mensajeDeError,
  moderarDenuncia,
  puedeEscribir,
  tipoDenunciaLabel,
  useUsuarioSesion,
  type CrearDenunciaDto,
  type Denuncia,
  type EstadoDenuncia,
} from '@/lib/api-admin';
import { KEY_ESTADISTICAS } from '@/lib/admin-nav';
import { formatearNroCaso } from '@/lib/ficha-vista';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminFooter } from '@/components/admin/AdminFooter';
import { AdminAsociarCasoModal } from '@/components/admin/AdminAsociarCasoModal';
import { AdminDenunciaModal } from '@/components/admin/AdminDenunciaModal';
import { AdminDenunciaContacto } from '@/components/admin/AdminDenunciaContacto';
import { AdminDenunciaImagenes } from '@/components/admin/AdminDenunciaImagenes';

const KEY_LISTADO = ['admin-relevamientos'] as const;
const TAMANIO = 20;

type Toast = { texto: string; error?: boolean };
type Modal = { tipo: 'ninguno' } | { tipo: 'asociar'; denuncia: Denuncia } | { tipo: 'nueva' };

function ubicacionDenuncia(d: Denuncia): string {
  if (d.direccion) return d.direccion;
  if (d.lat != null && d.lng != null) return `${d.lat.toFixed(4)}, ${d.lng.toFixed(4)}`;
  return 'Sin ubicación';
}

export default function AdminDenunciasPage() {
  const queryClient = useQueryClient();
  const usuario = useUsuarioSesion();
  const escribe = puedeEscribir(usuario?.rol);

  const [estadoFiltro, setEstadoFiltro] = useState<EstadoDenuncia | 'todas'>('todas');
  const [pagina, setPagina] = useState(1);
  const [modal, setModal] = useState<Modal>({ tipo: 'ninguno' });
  const [toast, setToast] = useState<Toast | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);

  const mutCrear = useMutation({
    mutationFn: (dto: CrearDenunciaDto) => crearDenuncia(dto),
    onSuccess: () => {
      // La denuncia nueva entra primero en la lista (orden por fecha descendente): se vuelve a la primera página sin filtro de estado.
      setEstadoFiltro('todas');
      setPagina(1);
      queryClient.invalidateQueries({ queryKey: ['admin-denuncias'] });
      queryClient.invalidateQueries({ queryKey: KEY_ESTADISTICAS }); // el aviso "sin revisar" de la barra
      setModal({ tipo: 'ninguno' });
      setToast({ texto: 'Reporte cargado.' });
    },
  });

  const handleFiltro = (valor: EstadoDenuncia | 'todas') => {
    setEstadoFiltro(valor);
    setPagina(1);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.error ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const denunciasQuery = useQuery({
    queryKey: ['admin-denuncias', estadoFiltro, pagina] as const,
    queryFn: () => fetchDenuncias({ estado: estadoFiltro === 'todas' ? undefined : estadoFiltro, pagina, tamanio: TAMANIO }),
    staleTime: 1000 * 30,
  });

  // Mismo listado que ya carga el panel: si el dashboard lo pidió antes, reusa la caché.
  const relevamientosQuery = useQuery({
    queryKey: KEY_LISTADO,
    queryFn: fetchTodosRelevamientos,
    staleTime: 1000 * 60 * 2,
  });

  // El mismo conteo que el aviso de la barra de mobile.
  const { data: estadisticas } = useQuery({ queryKey: KEY_ESTADISTICAS, queryFn: fetchEstadisticas, staleTime: 1000 * 60 });
  const sinRevisar = estadisticas?.totales.aportes_sin_revisar ?? 0;

  // El reporte trae el id interno; en pantalla va el número de relevamiento, que es el que conoce el equipo.
  const nroDeCaso = (id: number) => relevamientosQuery.data?.find((x) => x.id === id)?.nro_relevamiento;

  const alError = (err: unknown) => setToast({ texto: mensajeDeError(err), error: true });

  const mutModerar = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: { estado?: EstadoDenuncia; relevamiento_id?: number } }) => moderarDenuncia(id, dto),
    onSuccess: (_denuncia, { dto }) => {
      queryClient.invalidateQueries({ queryKey: ['admin-denuncias'] });
      queryClient.invalidateQueries({ queryKey: KEY_ESTADISTICAS }); // el aviso "sin revisar" de la barra
      setPendingId(null);
      setModal({ tipo: 'ninguno' });
      setToast({ texto: dto.relevamiento_id !== undefined ? 'Reporte asociado al caso.' : 'Estado actualizado.' });
    },
    onError: (err) => {
      setPendingId(null);
      alError(err);
    },
  });

  const handleCambiarEstado = (id: number, estado: EstadoDenuncia) => {
    setPendingId(id);
    mutModerar.mutate({ id, dto: { estado } });
  };

  const handleAsociar = (relevamientoId: number) => {
    if (modal.tipo !== 'asociar') return Promise.resolve();
    return mutModerar.mutateAsync({ id: modal.denuncia.id, dto: { relevamiento_id: relevamientoId } });
  };

  const data = denunciasQuery.data;
  const totalPaginas = data ? Math.max(1, Math.ceil(data.total / TAMANIO)) : 1;

  return (
    <div className="admin-shell">
      <AdminHeader activeSection="denuncias" centro={<span>Reportes de vecinos</span>} />

      <main className="admin-main">
        <div className="admin-view-fade">
          <div className="table-panel table-panel-pagina">
            <div className="table-controls">
              <div className="denuncias-toolbar">
                <div className="category-chips-group">
                  <button
                    type="button"
                    className={`filter-chip ${estadoFiltro === 'todas' ? 'active' : ''}`}
                    onClick={() => handleFiltro('todas')}
                  >
                    Todos
                  </button>
                  {ESTADOS_DENUNCIA.map((e) => (
                    <button
                      key={e.valor}
                      type="button"
                      className={`filter-chip ${estadoFiltro === e.valor ? 'active' : ''}`}
                      onClick={() => handleFiltro(e.valor)}
                    >
                      {e.label}
                      {e.valor === 'pendiente' && sinRevisar > 0 && ` (${sinRevisar})`}
                    </button>
                  ))}
                </div>
                {escribe && (
                  <button type="button" className="btn-main" onClick={() => { mutCrear.reset(); setModal({ tipo: 'nueva' }); }}>
                    Nuevo reporte
                  </button>
                )}
              </div>
            </div>

            {/* En mobile se muestra solo la explicación del estado elegido, para no tapar la lista. */}
            <p className="nota-campo aportes-ayuda">
              {ESTADOS_DENUNCIA.map((e, i) => (
                <span key={e.valor} className={estadoFiltro === e.valor ? 'activa' : undefined}>
                  {i > 0 && <span className="solo-desktop-inline"> · </span>}
                  <strong>{e.label}</strong>: {e.ayuda}
                </span>
              ))}
            </p>

            <div className="tabla-scroll">
              {denunciasQuery.error ? (
                <div className="form-hint-empty">No se pudo cargar el listado: {mensajeDeError(denunciasQuery.error)}</div>
              ) : denunciasQuery.isLoading ? (
                <div className="form-hint-empty">Cargando reportes…</div>
              ) : !data || data.items.length === 0 ? (
                <div className="form-hint-empty">No hay reportes para este filtro.</div>
              ) : (
                <table className="admin-table tabla-tarjetas tabla-reportes">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Motivo</th>
                      <th>Ubicación</th>
                      <th>Estado</th>
                      <th>Carie asociada</th>
                      <th>Contacto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((d) => (
                      <tr key={d.id}>
                        <td data-label="Fecha" className="rep-fecha">{formatearFechaHora(d.creado_en)}</td>
                        <td data-label="Motivo" className="rep-motivo">
                          <span className="rep-tipo">{tipoDenunciaLabel(d.tipo)}</span>
                          <div className="case-district">{d.descripcion}</div>
                          {/* Las imágenes son de un vecino: solo admin/técnico las abre; `lectura` ve la cantidad. */}
                          {escribe ? (
                            <div><AdminDenunciaImagenes denunciaId={d.id} cantidad={d.cantidad_imagenes} /></div>
                          ) : (
                            d.cantidad_imagenes > 0 && (
                              <div className="case-district">{d.cantidad_imagenes === 1 ? '1 imagen' : `${d.cantidad_imagenes} imágenes`}</div>
                            )
                          )}
                        </td>
                        <td data-label="Ubicación" className="rep-ubicacion">{ubicacionDenuncia(d)}</td>
                        <td data-label="Estado">
                          {escribe ? (
                            <select
                              className="form-select"
                              value={d.estado}
                              disabled={mutModerar.isPending && pendingId === d.id}
                              onChange={(e) => handleCambiarEstado(d.id, e.target.value as EstadoDenuncia)}
                            >
                              {ESTADOS_DENUNCIA.map((e) => (
                                <option key={e.valor} value={e.valor}>{e.label}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="badge-neutral">{estadoDenunciaLabel(d.estado)}</span>
                          )}
                        </td>
                        <td data-label="Carie asociada">
                          {d.relevamiento_id != null ? (
                            <Link href={`/admin?caso=${d.relevamiento_id}`} className="action-btn-link">
                              Ver caso {nroDeCaso(d.relevamiento_id) != null && formatearNroCaso(nroDeCaso(d.relevamiento_id))}
                            </Link>
                          ) : (
                            <span className="text-muted-inline">Sin asociar</span>
                          )}
                          {escribe && (
                            <div>
                              <button type="button" className="action-btn-link" onClick={() => setModal({ tipo: 'asociar', denuncia: d })}>
                                {d.relevamiento_id != null ? 'Cambiar el caso' : 'Asociar a un caso'}
                              </button>
                            </div>
                          )}
                        </td>
                        <td data-label="Contacto" className={d.tiene_contacto && escribe ? undefined : 'rep-sin-contacto'}>
                          {d.tiene_contacto && escribe ? (
                            <AdminDenunciaContacto denunciaId={d.id} />
                          ) : (
                            <span className="text-muted-inline">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {data && data.total > 0 && (
              <div className="table-pagination">
                <span>
                  {(pagina - 1) * TAMANIO + 1} a {Math.min(pagina * TAMANIO, data.total)} de {data.total} reportes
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
          </div>
        </div>
      </main>

      <AdminFooter />

      {modal.tipo === 'asociar' && (
        <AdminAsociarCasoModal
          items={relevamientosQuery.data ?? []}
          cargando={relevamientosQuery.isLoading}
          guardando={mutModerar.isPending}
          error={mutModerar.isError ? mensajeDeError(mutModerar.error) : null}
          onClose={() => setModal({ tipo: 'ninguno' })}
          onAsociar={handleAsociar}
        />
      )}

      {modal.tipo === 'nueva' && (
        <AdminDenunciaModal
          casos={relevamientosQuery.data ?? []}
          cargandoCasos={relevamientosQuery.isLoading}
          guardando={mutCrear.isPending}
          error={mutCrear.isError ? mensajeDeError(mutCrear.error) : null}
          onClose={() => setModal({ tipo: 'ninguno' })}
          onSave={(dto) => mutCrear.mutate(dto)}
        />
      )}

      {toast && (
        <div className={`toast-success${toast.error ? ' toast-error' : ''}`}>
          {toast.texto}
        </div>
      )}
    </div>
  );
}
