'use client';

import React, { useState } from 'react';
import {
  CATEGORIAS_EXPEDIENTE,
  ErrorApi,
  mensajeDeError,
  type CategoriaExpediente,
  type CrearEditarProyectoDto,
  type Proyecto,
  type ProyectoCatalogo,
} from '@/lib/api-admin';
import { normalizarEnlaceSiem } from '@/lib/proyecto-form';
import { AdminModalShell } from './AdminModalShell';

interface AdminProyectoModalPropsBase {
  guardando?: boolean;
  saveError?: unknown;
  onClose: () => void;
  onSave: (dto: CrearEditarProyectoDto) => Promise<unknown>;
}

interface AdminProyectoModalPropsCrear extends AdminProyectoModalPropsBase {
  mode: 'crear';
  catalogo?: ProyectoCatalogo[];
  onVincularSugerido: (proyectoId: number) => Promise<unknown>;
}

interface AdminProyectoModalPropsEditar extends AdminProyectoModalPropsBase {
  mode: 'editar';
  proyecto: Proyecto;
  catalogEntry?: ProyectoCatalogo;
}

type AdminProyectoModalProps = AdminProyectoModalPropsCrear | AdminProyectoModalPropsEditar;

export function AdminProyectoModal(props: AdminProyectoModalProps) {
  const { mode, guardando = false, saveError = null, onClose, onSave } = props;
  const inicial = mode === 'editar' ? props.proyecto : undefined;

  const [numeroExpediente, setNumeroExpediente] = useState(inicial?.numero_expediente ?? '');
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '');
  const [estado, setEstado] = useState(inicial?.estado ?? '');
  const [numeroResolucion, setNumeroResolucion] = useState(inicial?.numero_resolucion ?? '');
  const [fechaPresentacion, setFechaPresentacion] = useState(inicial?.fecha_presentacion ?? '');
  const [nota, setNota] = useState(mode === 'editar' ? (props.catalogEntry?.nota ?? '') : '');
  const [enlaceSiem, setEnlaceSiem] = useState(inicial?.enlace_siem ?? '');
  const [categoria, setCategoria] = useState<CategoriaExpediente>(inicial?.categoria ?? 'concejo');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const tituloLimpio = titulo.trim();
    if (!tituloLimpio) {
      setError('El título es obligatorio.');
      return;
    }

    const enlace = normalizarEnlaceSiem(enlaceSiem);
    if ('error' in enlace) {
      setError(enlace.error);
      return;
    }

    let dto: CrearEditarProyectoDto;
    if (mode === 'crear') {
      dto = { titulo: tituloLimpio, categoria };
      const numExp = numeroExpediente.trim();
      const est = estado.trim();
      const numRes = numeroResolucion.trim();
      const notaLimpia = nota.trim();
      if (numExp) dto.numero_expediente = numExp;
      if (est) dto.estado = est;
      if (numRes) dto.numero_resolucion = numRes;
      if (fechaPresentacion) dto.fecha_presentacion = fechaPresentacion;
      if (notaLimpia) dto.nota = notaLimpia;
      if (enlace.valor) dto.enlace_siem = enlace.valor;
    } else {
      // Edición: mandar solo lo que cambió respecto del valor inicial.
      dto = {};
      const base = props.proyecto;
      const notaInicial = props.catalogEntry?.nota ?? '';
      if (numeroExpediente.trim() !== (base.numero_expediente ?? '')) dto.numero_expediente = numeroExpediente.trim();
      if (tituloLimpio !== base.titulo) dto.titulo = tituloLimpio;
      if (estado.trim() !== (base.estado ?? '')) dto.estado = estado.trim();
      if (numeroResolucion.trim() !== (base.numero_resolucion ?? '')) dto.numero_resolucion = numeroResolucion.trim();
      if (fechaPresentacion !== (base.fecha_presentacion ?? '')) dto.fecha_presentacion = fechaPresentacion;
      if (nota.trim() !== notaInicial) dto.nota = nota.trim();
      // Vaciar el campo manda null: es la forma de borrar el enlace.
      if (enlace.valor !== (base.enlace_siem ?? null)) dto.enlace_siem = enlace.valor;
      if (categoria !== (base.categoria ?? 'concejo')) dto.categoria = categoria;

      if (Object.keys(dto).length === 0) {
        setError('No cambiaste ningún dato.');
        return;
      }
    }

    try {
      await onSave(dto);
    } catch {
      // El padre ya guarda el error y lo pasa por `saveError`.
    }
  }

  const esConflictoExpediente = saveError instanceof ErrorApi && saveError.status === 409;
  const numeroActual = numeroExpediente.trim();
  const sugerido =
    mode === 'crear' && esConflictoExpediente && numeroActual
      ? props.catalogo?.find((p) => p.numero_expediente && p.numero_expediente.trim().toLowerCase() === numeroActual.toLowerCase())
      : undefined;

  const [vinculandoSugerido, setVinculandoSugerido] = useState(false);
  async function handleVincularSugerido() {
    if (mode !== 'crear' || !sugerido) return;
    setVinculandoSugerido(true);
    try {
      await props.onVincularSugerido(sugerido.id);
    } finally {
      setVinculandoSugerido(false);
    }
  }

  const cantidadCaries = mode === 'editar' ? props.catalogEntry?.relevamientos.length ?? 0 : 0;

  return (
    <AdminModalShell
      titulo={mode === 'crear' ? 'Nuevo expediente' : 'Editar expediente'}
      hint={
        mode === 'crear'
          ? 'El único dato obligatorio es el título. El número de expediente puede cargarse después, cuando lo asignen.'
          : 'Se guardan solo los campos que cambiaste.'
      }
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={handleSubmit}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      )}
    >
        <div className="crud-form">
          {mode === 'editar' && cantidadCaries > 1 && (
            <div className="crud-proto-notice">
              Este proyecto está vinculado a {cantidadCaries} caries. El cambio se va a ver reflejado en todas.
            </div>
          )}

          <div className="form-field">
            <label className="form-label" htmlFor="proy-categoria">Tipo de expediente</label>
            <select id="proy-categoria" className="form-select" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaExpediente)}>
              {CATEGORIAS_EXPEDIENTE.map((c) => <option key={c.valor} value={c.valor}>{c.label}</option>)}
            </select>
            <p className="nota-campo">Concejo: proyectos presentados en el Concejo. Edilicio: construcción y documentación del inmueble.</p>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="proy-titulo">Título</label>
            <input
              id="proy-titulo"
              type="text"
              className="form-input"
              placeholder="Ej: Demolición y saneamiento de predio"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
            />
          </div>

          <div className="crud-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="proy-expediente">Número de expediente</label>
              <input
                id="proy-expediente"
                type="text"
                className="form-input"
                placeholder="Ej: CO-0062-02023526-3"
                value={numeroExpediente}
                onChange={(e) => setNumeroExpediente(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="proy-radicacion">Radicación</label>
              <input
                id="proy-radicacion"
                type="text"
                className="form-input"
                placeholder="Ej: Comisión de Gobierno"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
              />
            </div>
          </div>

          <div className="crud-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="proy-resolucion">Número de resolución</label>
              <input
                id="proy-resolucion"
                type="text"
                className="form-input"
                placeholder="Ej: 25344"
                value={numeroResolucion}
                onChange={(e) => setNumeroResolucion(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="proy-presentacion">Fecha de presentación</label>
              <input
                id="proy-presentacion"
                type="date"
                className="form-input"
                value={fechaPresentacion ?? ''}
                onChange={(e) => setFechaPresentacion(e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="proy-siem">Enlace al SIEM</label>
            <input
              id="proy-siem"
              type="url"
              className="form-input"
              placeholder="https://…"
              maxLength={500}
              value={enlaceSiem}
              onChange={(e) => setEnlaceSiem(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="proy-nota">Nota</label>
            <textarea
              id="proy-nota"
              className="form-input"
              rows={3}
              placeholder="Observaciones internas (opcional)"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
            />
          </div>

          {Boolean(error || saveError) && (
            <div className="crud-error">
              {error || mensajeDeError(saveError)}
              {sugerido && (
                <div className="crud-error-action">
                  <button type="button" className="btn-outline" disabled={vinculandoSugerido} onClick={handleVincularSugerido}>
                    {vinculandoSugerido ? 'Vinculando…' : `Vincular ese proyecto (${sugerido.titulo})`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
    </AdminModalShell>
  );
}
