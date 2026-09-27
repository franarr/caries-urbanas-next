'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  cambiarEstado,
  clearSession,
  corregirGeo,
  crearRelevamiento,
  editarRelevamiento,
  esDemo,
  fetchCatalogos,
  fetchFichaCompleta,
  fetchTodosRelevamientos,
  fichaAResumen,
  marcarDatoPendiente,
  mensajeDeError,
  puedeEscribir,
  refrescarAgregados,
  type CambiarEstadoDto,
  type CampoPendiente,
  type FichaCompleta,
  type MarcarDatoPendienteDto,
  type RelevamientoResumen,
  useUsuarioSesion,
} from '@/lib/api-admin';
import { AdminFigmaDashboard } from '@/components/admin/AdminFigmaDashboard';
import { AdminFigmaFicha } from '@/components/admin/AdminFigmaFicha';
import { AdminCrudModal, type CrudResultado } from '@/components/admin/AdminCrudModal';
import { AdminEstadoModal } from '@/components/admin/AdminEstadoModal';

type Modal =
  | { tipo: 'ninguno' }
  | { tipo: 'alta' }
  | { tipo: 'editar'; ficha: FichaCompleta }
  | { tipo: 'estado'; ficha: FichaCompleta };

type Toast = { texto: string; error?: boolean };

const KEY_LISTADO = ['admin-relevamientos'] as const;
const keyFicha = (id: number) => ['admin-ficha', id] as const;

export default function AdminPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [currentView, setCurrentView] = useState<'dashboard' | 'caso'>('dashboard');
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const usuario = useUsuarioSesion();
  const [modal, setModal] = useState<Modal>({ tipo: 'ninguno' });
  const [toast, setToast] = useState<Toast | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  // Toast auto-cierre
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.error ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const escribe = puedeEscribir(usuario?.rol);

  // Catálogos oficiales: cambian por migración, no por uso.
  const { data: catalogos } = useQuery({
    queryKey: ['admin-catalogos'],
    queryFn: fetchCatalogos,
    staleTime: 1000 * 60 * 10,
  });

  // Listado completo: alimenta tabla y mapa (trae lat/lng, §8.1).
  const { data: items = [], isLoading: cargandoListado, error: errorListado } = useQuery({
    queryKey: KEY_LISTADO,
    queryFn: fetchTodosRelevamientos,
    staleTime: 1000 * 60 * 2,
  });

  // Ficha completa: auditada. Se pide solo cuando una persona abre el caso,
  // no se cachea entre aperturas ni se reintenta sola (§2.3).
  const fichaQuery = useQuery({
    queryKey: keyFicha(selectedCaseId ?? 0),
    queryFn: () => fetchFichaCompleta(selectedCaseId!),
    enabled: currentView === 'caso' && selectedCaseId != null,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });

  // ─── Mutaciones ───────────────────────────────────────
  // Todas devuelven la ficha completa: se pisa la ficha en cache y se
  // actualiza la fila del listado sin volver a pedir las 4 páginas.
  const aplicarFicha = (ficha: FichaCompleta) => {
    queryClient.setQueryData(keyFicha(ficha.id), ficha);
    queryClient.setQueryData<RelevamientoResumen[]>(KEY_LISTADO, (prev) => {
      const resumen = fichaAResumen(ficha);
      if (!prev) return [resumen];
      const existe = prev.some((i) => i.id === ficha.id);
      return existe ? prev.map((i) => (i.id === ficha.id ? resumen : i)) : [resumen, ...prev];
    });
  };

  const alError = (err: unknown) => setToast({ texto: mensajeDeError(err), error: true });

  const mutCrear = useMutation({
    mutationFn: (r: CrudResultado) =>
      crearRelevamiento({ tipo: r.tipo, lat: r.geo!.lat, lng: r.geo!.lng, ...limpiarNulos(r.campos) }),
    onSuccess: (ficha) => {
      aplicarFicha(ficha);
      setModal({ tipo: 'ninguno' });
      setToast({ texto: `Caso #${String(ficha.nro_relevamiento).padStart(4, '0')} creado en ${ficha.distrito ?? 'sin distrito'}.` });
      refrescarAgregados();
      setSelectedCaseId(ficha.id);
      setCurrentView('caso');
    },
    onError: (err) => setModalError(mensajeDeError(err)),
  });

  const mutEditar = useMutation({
    mutationFn: async ({ id, r }: { id: number; r: CrudResultado }) => {
      let ficha: FichaCompleta | null = null;
      if (Object.keys(r.campos).length > 0) ficha = await editarRelevamiento(id, r.campos);
      if (r.geo) ficha = await corregirGeo(id, r.geo);
      return { ficha: ficha!, movioPin: !!r.geo };
    },
    onSuccess: ({ ficha, movioPin }) => {
      aplicarFicha(ficha);
      setModal({ tipo: 'ninguno' });
      setToast({ texto: movioPin ? `Guardado. Pin corregido: distrito ${ficha.distrito ?? '—'}.` : 'Cambios guardados.' });
      if (movioPin) refrescarAgregados();
    },
    onError: (err) => setModalError(mensajeDeError(err)),
  });

  const mutEstado = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: CambiarEstadoDto }) => cambiarEstado(id, dto),
    onSuccess: (ficha, { dto }) => {
      aplicarFicha(ficha);
      setModal({ tipo: 'ninguno' });
      setToast({ texto: dto.estado === 'eliminada' ? 'Caso dado de baja.' : 'Estado actualizado.' });
      if (dto.estado === 'eliminada') refrescarAgregados();
    },
    onError: alError,
  });

  const mutDatoPendiente = useMutation({
    mutationFn: ({ id, campo, dto }: { id: number; campo: CampoPendiente; dto: MarcarDatoPendienteDto }) =>
      marcarDatoPendiente(id, campo, dto),
    onSuccess: (ficha) => aplicarFicha(ficha),
  });

  // ─── Handlers ─────────────────────────────────────────
  const handleSelectCase = (id: number) => {
    setSelectedCaseId(id);
    setCurrentView('caso');
  };

  const handleLogout = () => {
    clearSession();
    queryClient.clear();
    router.push('/admin/login');
  };

  const handleCrudSave = (r: CrudResultado) => {
    setModalError(null);
    if (modal.tipo === 'alta') mutCrear.mutate(r);
    else if (modal.tipo === 'editar') mutEditar.mutate({ id: modal.ficha.id, r });
  };

  const activeResumen = items.find((i) => i.id === selectedCaseId);
  const totalActivos = items.filter((i) => i.estado_registro !== 'eliminada').length;

  return (
    <div className="admin-shell">
      {/* Cabecera Institucional Superior */}
      <header className="admin-header">
        <div className="header-left">
          <span className="header-brand">Caries Urbanas</span>
          <span className="header-tag">Admin</span>
          {esDemo() && <span className="header-tag header-tag-demo">Modo demo</span>}
        </div>

        <div className="header-summary">
          <span>Total: <strong>{cargandoListado ? '…' : totalActivos}</strong></span>
          <span className="sep">·</span>
          <span>Santa Fe</span>
        </div>

        <div className="header-right">
          <span className="header-user">
            <strong>{usuario?.nombre ?? '—'}</strong>
            {usuario?.rol && <span style={{ marginLeft: 6, color: 'var(--text-muted)' }}>({usuario.rol})</span>}
          </span>
          <button type="button" onClick={handleLogout} className="header-logout-btn">
            Cerrar sesión
          </button>
        </div>
      </header>

      {/* Contenedor Central Dinámico según la vista activa */}
      <main className="admin-main">
        {errorListado && (
          <div style={{ margin: '0 0 16px', padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, color: '#b91c1c', fontSize: 12.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <span>No se pudo cargar el listado: {mensajeDeError(errorListado)}</span>
            <button type="button" className="btn-outline" onClick={() => queryClient.invalidateQueries({ queryKey: KEY_LISTADO })}>Reintentar</button>
          </div>
        )}

        {currentView === 'dashboard' && (
          <div className="admin-view-fade">
            <AdminFigmaDashboard
              items={items}
              catalogos={catalogos}
              isLoading={cargandoListado}
              selectedId={selectedCaseId}
              onSelectCase={handleSelectCase}
              onAddCase={escribe ? () => { setModalError(null); setModal({ tipo: 'alta' }); } : undefined}
            />
          </div>
        )}

        {currentView === 'caso' && (
          <div className="admin-view-fade">
            <AdminFigmaFicha
              resumen={activeResumen}
              ficha={fichaQuery.data}
              isLoading={fichaQuery.isLoading}
              error={fichaQuery.error}
              puedeEscribir={escribe}
              onBack={() => setCurrentView('dashboard')}
              onEdit={() => { if (fichaQuery.data) { setModalError(null); setModal({ tipo: 'editar', ficha: fichaQuery.data }); } }}
              onCambiarEstado={() => fichaQuery.data && setModal({ tipo: 'estado', ficha: fichaQuery.data })}
              onReintentar={() => fichaQuery.refetch()}
              onMarcarDato={(id, campo, dto) => mutDatoPendiente.mutateAsync({ id, campo, dto })}
            />
          </div>
        )}
      </main>

      {/* Pie Institucional */}
      <footer className="admin-footer">
        <span>Municipalidad de la Ciudad de Santa Fe · Observatorio Urbano</span>
        <span>Dirección General de Catastro y Planeamiento</span>
      </footer>

      {(modal.tipo === 'alta' || modal.tipo === 'editar') && (
        <AdminCrudModal
          key={modal.tipo === 'editar' ? `edit-${modal.ficha.id}` : 'add'}
          mode={modal.tipo === 'alta' ? 'add' : 'edit'}
          initialData={modal.tipo === 'editar' ? modal.ficha : undefined}
          catalogos={catalogos}
          guardando={mutCrear.isPending || mutEditar.isPending}
          saveError={modalError}
          onClose={() => setModal({ tipo: 'ninguno' })}
          onSave={handleCrudSave}
        />
      )}

      {modal.tipo === 'estado' && (
        <AdminEstadoModal
          ficha={modal.ficha}
          guardando={mutEstado.isPending}
          onClose={() => setModal({ tipo: 'ninguno' })}
          onSave={(dto) => mutEstado.mutate({ id: modal.ficha.id, dto })}
        />
      )}

      {toast && (
        <div className="toast-success" style={toast.error ? { background: '#b91c1c' } : undefined}>
          {toast.texto}
        </div>
      )}
    </div>
  );
}

/** El alta no acepta null: se mandan solo los campos con valor. */
function limpiarNulos<T extends object>(obj: T): { [K in keyof T]?: NonNullable<T[K]> } {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v != null) out[k] = v;
  return out as { [K in keyof T]?: NonNullable<T[K]> };
}
