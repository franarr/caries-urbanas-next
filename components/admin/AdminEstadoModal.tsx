'use client';

import React, { useState } from 'react';
import {
  ESTADOS_REGISTRO,
  MOTIVOS_BAJA,
  campoPendienteLabel,
  estadoInfo,
  type CambiarEstadoDto,
  type EstadoRegistro,
  type FichaCompleta,
  type MotivoBaja,
} from '@/lib/api-admin';
import { pendientesAlConfirmar } from '@/lib/estado-confirmacion';
import { AdminModalShell } from './AdminModalShell';

interface AdminEstadoModalProps {
  ficha: FichaCompleta;
  guardando?: boolean;
  onClose: () => void;
  onSave: (dto: CambiarEstadoDto) => void;
}

/**
 * Ciclo del dato (§8.7): carga → en_revision → confirmada / eliminada.
 * `motivo_baja` es obligatorio si el estado es `eliminada`; `nota` es
 * opcional (3–1000 caracteres) y queda en el historial con el usuario.
 * Confirmar con datos pendientes pide una confirmación extra que los lista (el backend no lo valida).
 */
export function AdminEstadoModal({ ficha, guardando = false, onClose, onSave }: AdminEstadoModalProps) {
  const [estado, setEstado] = useState<EstadoRegistro>((ficha.estado_registro as EstadoRegistro) || 'carga');
  const [motivo, setMotivo] = useState<MotivoBaja | ''>((ficha.motivo_baja as MotivoBaja) || '');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Con datos pendientes, el primer "Guardar" muestra la advertencia y el segundo confirma.
  const [advertido, setAdvertido] = useState(false);

  const faltantes = pendientesAlConfirmar(ficha.datos_pendientes, estado);
  const mostrandoAdvertencia = advertido && faltantes.length > 0;

  function armarDto(): CambiarEstadoDto | null {
    const notaLimpia = nota.trim();
    if (estado === 'eliminada' && !motivo) {
      setError('Dar de baja exige un motivo.');
      return null;
    }
    if (notaLimpia && (notaLimpia.length < 3 || notaLimpia.length > 1000)) {
      setError('La nota debe tener entre 3 y 1000 caracteres.');
      return null;
    }
    const dto: CambiarEstadoDto = { estado };
    if (estado === 'eliminada' && motivo) dto.motivo_baja = motivo;
    if (notaLimpia) dto.nota = notaLimpia;
    return dto;
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const dto = armarDto();
    if (!dto) return;
    if (faltantes.length > 0 && !advertido) {
      setAdvertido(true);
      return;
    }
    onSave(dto);
  }

  const actual = estadoInfo(ficha.estado_registro);
  const esBaja = estado === 'eliminada';

  return (
    <AdminModalShell
      titulo="Cambiar estado del caso"
      hint={<>Estado actual: <strong>{actual.label}</strong>. Cada cambio queda en la cronología con tu usuario.</>}
      chico
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={handleSubmit}
      acciones={(cerrar) =>
        mostrandoAdvertencia ? (
          <>
            <button type="button" className="btn-outline" onClick={() => setAdvertido(false)} disabled={guardando}>
              Volver
            </button>
            <button type="submit" className="btn-main" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Confirmar igual'}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className={esBaja ? 'btn-danger-solid' : 'btn-main'} disabled={guardando}>
              {guardando ? 'Guardando…' : esBaja ? 'Dar de baja' : 'Guardar estado'}
            </button>
          </>
        )
      }
    >
      <div className="crud-form">
        {mostrandoAdvertencia ? (
          <div className="aviso-warn" role="alert">
            <strong>Esta carie tiene {faltantes.length === 1 ? 'un dato pendiente' : `${faltantes.length} datos pendientes`}.</strong>
            <ul className="aviso-lista">
              {faltantes.map((c) => (
                <li key={c}>{campoPendienteLabel(c)}</li>
              ))}
            </ul>
            ¿Querés confirmarla igual, sin esos datos?
          </div>
        ) : (
          <>
            <div className="form-field">
              <label className="form-label" htmlFor="estado-nuevo">Nuevo estado</label>
              <select id="estado-nuevo" className="form-select" value={estado} onChange={(e) => { setEstado(e.target.value as EstadoRegistro); setAdvertido(false); }}>
                {ESTADOS_REGISTRO.map((e) => (
                  <option key={e.valor} value={e.valor}>{e.label}</option>
                ))}
              </select>
            </div>

            {esBaja && (
              <div className="form-field">
                <label className="form-label" htmlFor="estado-motivo">Motivo de baja (obligatorio)</label>
                <select id="estado-motivo" className="form-select" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoBaja)}>
                  <option value="">Seleccionar…</option>
                  {MOTIVOS_BAJA.map((m) => (
                    <option key={m.valor} value={m.valor}>{m.label}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-field">
              <label className="form-label" htmlFor="estado-nota">Nota (opcional)</label>
              <textarea
                id="estado-nota"
                className="form-input form-textarea"
                rows={4}
                maxLength={1000}
                placeholder="Constancia, observación o motivo del cambio…"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
              />
            </div>

            {esBaja && (
              <div className="form-error">
                La baja no borra el registro: deja de aparecer en el mapa público y queda en el historial. No hay borrado en el sistema.
              </div>
            )}
          </>
        )}

        {error && <div className="form-error">{error}</div>}
      </div>
    </AdminModalShell>
  );
}
