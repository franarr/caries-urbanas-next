'use client';

import { useState } from 'react';
import {
  CATEGORIAS_EXPEDIENTE,
  categoriaExpedienteLabel,
  formatearFechaDate,
  mensajeDeError,
  type CrearEditarProyectoDto,
  type Proyecto,
  type ProyectoCatalogo,
} from '@/lib/api-admin';
import { enlaceSiemSeguro } from '@/lib/proyecto-form';
import { AdminProyectoModal } from './AdminProyectoModal';
import { AdminRowMenu } from './AdminRowMenu';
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

  // Concejo primero y después edilicios; dentro de cada uno, el orden en que llegan.
  const orden = (p: Proyecto) => CATEGORIAS_EXPEDIENTE.findIndex((c) => c.valor === (p.categoria ?? 'concejo'));
  const ordenados = [...proyectos].sort((a, b) => orden(a) - orden(b));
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
      <div className="seccion-head">
        <span className="seccion-titulo">Expedientes del Concejo y edilicios</span>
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
      </div>

      {proyectos.length === 0 ? (
        <div className="exp-empty">Sin expedientes asociados.</div>
      ) : (
        <table className="admin-table exp-table">
          <thead>
            <tr>
              <th>Tipo</th>
              <th>Expediente</th>
              <th>Proyecto</th>
              <th>Radicación</th>
              <th>Resolución</th>
              <th>Presentación</th>
              {puedeEscribir && <th className="exp-col-actions" aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {ordenados.map((p) => (
              <tr key={p.id}>
                <td data-label="Tipo"><span className="pill">{categoriaExpedienteLabel(p.categoria)}</span></td>
                <td data-label="Expediente">
                  {(() => {
                    const enlace = enlaceSiemSeguro(p.enlace_siem);
                    if (!enlace) return p.numero_expediente ?? '—';
                    return (
                      <a href={enlace} target="_blank" rel="noopener noreferrer" className="action-btn-link" title="Abrir el expediente en el SIEM">
                        {p.numero_expediente ?? 'Ver en SIEM'}
                      </a>
                    );
                  })()}
                </td>
                <td data-label="Proyecto">{p.titulo ? p.titulo : <span className="exp-titulo-vacio">Sin título</span>}</td>
                <td data-label="Radicación">{p.estado || '—'}</td>
                <td data-label="Resolución">{p.numero_resolucion ?? '—'}</td>
                <td data-label="Presentación">{formatearFechaDate(p.fecha_presentacion)}</td>
                {puedeEscribir && (
                  <td className="exp-col-actions">
                    <AdminRowMenu
                      items={[
                        { label: 'Editar', onClick: () => { setError(null); setModal({ tipo: 'editar', proyecto: p }); } },
                        { label: 'Desvincular', onClick: () => onDesvincular(p.id), danger: true },
                      ]}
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
