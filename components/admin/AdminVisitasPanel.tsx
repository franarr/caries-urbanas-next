'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  borrarVisita,
  crearVisita,
  editarVisita,
  fetchVisitasCarie,
  formatearFechaDate,
  mensajeDeError,
  TIPOS_VISITA,
  tipoVisitaLabel,
  type TipoVisita,
  type Visita,
} from '@/lib/api-admin';
import { keyVisitasCarie as keyVisitas } from '@/lib/admin-nav';
import { AdminModalShell } from './AdminModalShell';
import { AdminRowMenu } from './AdminRowMenu';

type Modal = { tipo: 'ninguno' } | { tipo: 'crear' } | { tipo: 'editar'; visita: Visita } | { tipo: 'borrar'; visita: Visita };

export function AdminVisitasPanel({ relevamientoId, puedeEscribir }: { relevamientoId: number; puedeEscribir: boolean }) {
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<Modal>({ tipo: 'ninguno' });
  const [error, setError] = useState<string | null>(null);

  const { data, isLoading, error: errorCarga, refetch } = useQuery({
    queryKey: keyVisitas(relevamientoId),
    queryFn: () => fetchVisitasCarie(relevamientoId),
  });

  const cerrar = () => { setModal({ tipo: 'ninguno' }); setError(null); };
  const refrescar = () => queryClient.invalidateQueries({ queryKey: keyVisitas(relevamientoId) });

  const mutGuardar = useMutation({
    mutationFn: (v: { id?: number; tipo: TipoVisita; fecha: string | null; notas: string | null }) =>
      v.id != null
        ? editarVisita(v.id, { tipo: v.tipo, fecha: v.fecha, notas: v.notas })
        : crearVisita(relevamientoId, { tipo: v.tipo, ...(v.fecha ? { fecha: v.fecha } : {}), ...(v.notas ? { notas: v.notas } : {}) }),
    onSuccess: () => { refrescar(); cerrar(); },
    onError: (err) => setError(mensajeDeError(err)),
  });

  const mutBorrar = useMutation({
    mutationFn: (id: number) => borrarVisita(id),
    onSuccess: () => { refrescar(); cerrar(); },
    onError: (err) => setError(mensajeDeError(err)),
  });

  return (
    <div className="case-card">
      <div className="seccion-head">
        <span className="seccion-titulo">Visitas{data ? ` (${data.length})` : ''}</span>
        {puedeEscribir && (
          <div className="panel-actions">
            <button type="button" className="btn-outline" onClick={() => { setError(null); setModal({ tipo: 'crear' }); }}>
              Registrar visita
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="exp-empty">Cargando visitas…</div>
      ) : errorCarga ? (
        <div className="exp-empty">
          <span className="texto-error">No se pudieron cargar las visitas: {mensajeDeError(errorCarga)}</span>{' '}
          <button type="button" className="btn-outline" onClick={() => refetch()}>Reintentar</button>
        </div>
      ) : !data || data.length === 0 ? (
        <div className="exp-empty">Sin visitas registradas.</div>
      ) : (
        <table className="admin-table exp-table">
          <thead>
            <tr>
              <th>Fecha</th><th>Tipo</th><th>Notas</th><th>Registró</th>
              {puedeEscribir && <th className="exp-col-actions" aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {data.map((v) => (
              <tr key={v.id}>
                <td data-label="Fecha">{formatearFechaDate(v.fecha)}</td>
                <td data-label="Tipo"><span className="pill">{tipoVisitaLabel(v.tipo)}</span></td>
                <td data-label="Notas">{v.notas || '—'}</td>
                <td data-label="Registró">{v.usuario ?? '—'}</td>
                {puedeEscribir && (
                  <td className="exp-col-actions">
                    <AdminRowMenu
                      items={[
                        { label: 'Editar', onClick: () => { setError(null); setModal({ tipo: 'editar', visita: v }); } },
                        { label: 'Eliminar', onClick: () => { setError(null); setModal({ tipo: 'borrar', visita: v }); }, danger: true },
                      ]}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {(modal.tipo === 'crear' || modal.tipo === 'editar') && (
        <VisitaForm
          key={modal.tipo === 'editar' ? modal.visita.id : 'nueva'}
          visita={modal.tipo === 'editar' ? modal.visita : undefined}
          guardando={mutGuardar.isPending}
          error={error}
          onClose={cerrar}
          onSave={(v) => { setError(null); mutGuardar.mutate({ ...v, id: modal.tipo === 'editar' ? modal.visita.id : undefined }); }}
        />
      )}

      {modal.tipo === 'borrar' && (
        <AdminModalShell
          titulo="Eliminar visita"
          chico
          bloqueado={mutBorrar.isPending}
          onClose={cerrar}
          acciones={(cerrarModal) => (
            <>
              <button type="button" className="btn-outline" onClick={cerrarModal} disabled={mutBorrar.isPending}>Cancelar</button>
              <button type="button" className="btn-danger-solid" disabled={mutBorrar.isPending} onClick={() => { setError(null); mutBorrar.mutate(modal.visita.id); }}>
                {mutBorrar.isPending ? 'Eliminando…' : 'Eliminar'}
              </button>
            </>
          )}
        >
          <div className="crud-form">
            <p>¿Eliminar la visita {tipoVisitaLabel(modal.visita.tipo).toLowerCase()} del {formatearFechaDate(modal.visita.fecha)}? Desaparece del listado.</p>
            {error && <div className="crud-error">{error}</div>}
          </div>
        </AdminModalShell>
      )}
    </div>
  );
}

function VisitaForm({ visita, guardando, error, onClose, onSave }: {
  visita?: Visita;
  guardando: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (v: { tipo: TipoVisita; fecha: string | null; notas: string | null }) => void;
}) {
  const [tipo, setTipo] = useState<TipoVisita>(visita?.tipo ?? 'realizada');
  const [fecha, setFecha] = useState(visita?.fecha?.slice(0, 10) ?? '');
  const [notas, setNotas] = useState(visita?.notas ?? '');

  return (
    <AdminModalShell
      titulo={visita ? 'Editar visita' : 'Registrar visita'}
      chico
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={(e) => { e.preventDefault(); onSave({ tipo, fecha: fecha || null, notas: notas.trim() || null }); }}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </>
      )}
    >
      <div className="crud-form">
        <div className="form-field">
          <label className="form-label" htmlFor="visita-tipo">Tipo</label>
          <select id="visita-tipo" className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value as TipoVisita)}>
            {TIPOS_VISITA.map((t) => <option key={t.valor} value={t.valor}>{t.label}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="visita-fecha">Fecha</label>
          <input id="visita-fecha" type="date" className="form-input" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="visita-notas">Notas internas</label>
          <textarea id="visita-notas" className="form-input" rows={4} style={{ height: 'auto', padding: 'var(--sp-2) var(--sp-3)' }} value={notas} onChange={(e) => setNotas(e.target.value)} />
        </div>
        {error && <div className="crud-error">{error}</div>}
      </div>
    </AdminModalShell>
  );
}
