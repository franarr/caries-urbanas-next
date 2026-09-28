'use client';

import { useEffect, useRef, useState } from 'react';
import { formatearFechaDate, mensajeDeError, type CrearEditarProyectoDto, type Proyecto, type ProyectoCatalogo } from '@/lib/api-admin';
import { AdminProyectoModal } from './AdminProyectoModal';
import { AdminVincularProyectoModal } from './AdminVincularProyectoModal';

interface AdminExpedientesPanelProps {
  proyectos: Proyecto[];
  catalogo: ProyectoCatalogo[] | undefined;
  puedeEscribir: boolean;
  onVincular: (proyectoId: number) => Promise<unknown>;
  onDesvincular: (proyectoId: number) => void;
  onCrear: (dto: CrearEditarProyectoDto) => Promise<unknown>;
  onEditar: (id: number, dto: CrearEditarProyectoDto) => Promise<unknown>;
  vinculando: boolean;
  creando: boolean;
  editando: boolean;
}

type ModalState =
  | { tipo: 'ninguno' }
  | { tipo: 'vincular' }
  | { tipo: 'crear' }
  | { tipo: 'editar'; proyecto: Proyecto };

function RowMenu({ onEditar, onDesvincular }: { onEditar: () => void; onDesvincular: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [abierto]);

  return (
    <div className="row-menu" ref={ref}>
      <button type="button" className="row-menu-btn" aria-label="Más acciones" onClick={() => setAbierto((v) => !v)}>
        ⋯
      </button>
      {abierto && (
        <div className="row-menu-panel" role="menu">
          <button type="button" className="row-menu-item" role="menuitem" onClick={() => { setAbierto(false); onEditar(); }}>
            Editar
          </button>
          <button type="button" className="row-menu-item row-menu-item-danger" role="menuitem" onClick={() => { setAbierto(false); onDesvincular(); }}>
            Desvincular
          </button>
        </div>
      )}
    </div>
  );
}

export function AdminExpedientesPanel({
  proyectos,
  catalogo,
  puedeEscribir,
  onVincular,
  onDesvincular,
  onCrear,
  onEditar,
  vinculando,
  creando,
  editando,
}: AdminExpedientesPanelProps) {
  const [modal, setModal] = useState<ModalState>({ tipo: 'ninguno' });
  const [error, setError] = useState<unknown>(null);

  const idsVinculados = new Set(proyectos.map((p) => p.id));
  const disponibles = (catalogo ?? []).filter((p) => !idsVinculados.has(p.id));

  const cerrar = () => { setModal({ tipo: 'ninguno' }); setError(null); };

  const handleVincular = async (proyectoId: number) => {
    setError(null);
    try {
      await onVincular(proyectoId);
      cerrar();
    } catch (err) {
      setError(err);
    }
  };

  const handleCrear = async (dto: CrearEditarProyectoDto) => {
    setError(null);
    try {
      await onCrear(dto);
      cerrar();
    } catch (err) {
      setError(err);
      throw err;
    }
  };

  const handleEditar = async (id: number, dto: CrearEditarProyectoDto) => {
    setError(null);
    try {
      await onEditar(id, dto);
      cerrar();
    } catch (err) {
      setError(err);
      throw err;
    }
  };

  return (
    <div className="case-card">
      <span className="card-heading">Proyectos y expedientes</span>

      {puedeEscribir && (
        <div className="panel-actions">
          <button type="button" className="btn-outline" onClick={() => { setError(null); setModal({ tipo: 'vincular' }); }}>
            Vincular existente
          </button>
          <button type="button" className="btn-outline" onClick={() => { setError(null); setModal({ tipo: 'crear' }); }}>
            Nuevo expediente
          </button>
        </div>
      )}

      {proyectos.length === 0 ? (
        <div className="exp-empty">Sin expedientes asociados.</div>
      ) : (
        <table className="admin-table exp-table">
          <thead>
            <tr>
              <th>Expediente</th>
              <th>Proyecto</th>
              <th>Radicación</th>
              <th>Resolución</th>
              <th>Presentación</th>
              {puedeEscribir && <th className="exp-col-actions" aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {proyectos.map((p) => (
              <tr key={p.id}>
                <td>{p.numero_expediente ?? '—'}</td>
                <td>{p.titulo ? p.titulo : <span className="exp-titulo-vacio">Sin título</span>}</td>
                <td>{p.estado || '—'}</td>
                <td>{p.numero_resolucion ?? '—'}</td>
                <td>{formatearFechaDate(p.fecha_presentacion)}</td>
                {puedeEscribir && (
                  <td className="exp-col-actions">
                    <RowMenu
                      onEditar={() => { setError(null); setModal({ tipo: 'editar', proyecto: p }); }}
                      onDesvincular={() => onDesvincular(p.id)}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {modal.tipo === 'vincular' && (
        <AdminVincularProyectoModal
          disponibles={disponibles}
          cargando={catalogo === undefined}
          guardando={vinculando}
          error={error ? mensajeDeError(error) : null}
          onClose={cerrar}
          onVincular={handleVincular}
        />
      )}

      {modal.tipo === 'crear' && (
        <AdminProyectoModal
          mode="crear"
          catalogo={catalogo}
          guardando={creando}
          saveError={error}
          onClose={cerrar}
          onSave={(dto) => handleCrear(dto)}
          onVincularSugerido={handleVincular}
        />
      )}

      {modal.tipo === 'editar' && (
        <AdminProyectoModal
          mode="editar"
          proyecto={modal.proyecto}
          catalogEntry={catalogo?.find((p) => p.id === modal.proyecto.id)}
          guardando={editando}
          saveError={error}
          onClose={cerrar}
          onSave={(dto) => handleEditar(modal.proyecto.id, dto)}
        />
      )}
    </div>
  );
}
