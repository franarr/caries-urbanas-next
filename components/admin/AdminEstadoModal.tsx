'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ESTADOS_REGISTRO,
  MOTIVOS_BAJA,
  estadoInfo,
  type CambiarEstadoDto,
  type EstadoRegistro,
  type FichaCompleta,
  type MotivoBaja,
} from '@/lib/api-admin';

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
 */
export function AdminEstadoModal({ ficha, guardando = false, onClose, onSave }: AdminEstadoModalProps) {
  const [estado, setEstado] = useState<EstadoRegistro>((ficha.estado_registro as EstadoRegistro) || 'carga');
  const [motivo, setMotivo] = useState<MotivoBaja | ''>((ficha.motivo_baja as MotivoBaja) || '');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleClose() {
    if (guardando) return;
    setVisible(false);
    setTimeout(onClose, 180);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const notaLimpia = nota.trim();
    if (estado === 'eliminada' && !motivo) {
      setError('Dar de baja exige un motivo.');
      return;
    }
    if (notaLimpia && (notaLimpia.length < 3 || notaLimpia.length > 1000)) {
      setError('La nota debe tener entre 3 y 1000 caracteres.');
      return;
    }
    const dto: CambiarEstadoDto = { estado };
    if (estado === 'eliminada' && motivo) dto.motivo_baja = motivo;
    if (notaLimpia) dto.nota = notaLimpia;
    onSave(dto);
  }

  const actual = estadoInfo(ficha.estado_registro);
  const esBaja = estado === 'eliminada';

  return (
    <div
      ref={overlayRef}
      className={`crud-modal-overlay${visible ? '' : ' hidden'}`}
      onClick={(e) => { if (e.target === overlayRef.current) handleClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Cambiar estado"
      style={{ zIndex: 9999, opacity: visible ? 1 : 0, transition: 'opacity 0.18s ease', padding: 16 }}
    >
      <form
        className="crud-modal"
        onSubmit={handleSubmit}
        style={{ padding: '24px 24px 20px', maxWidth: 440, transform: visible ? 'none' : 'translateY(16px)', transition: 'transform 0.18s ease' }}
      >
        <div className="crud-modal-title" style={{ fontFamily: 'var(--font-heading)', fontSize: 17, fontWeight: 800, marginBottom: 4 }}>
          Cambiar estado del caso
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 16 }}>
          Estado actual: <strong style={{ color: actual.color }}>{actual.label}</strong>. Cada cambio queda en la cronología con tu usuario.
        </div>

        <div className="crud-form" style={{ padding: 0, gap: 12 }}>
          <div className="form-field">
            <label className="form-label" htmlFor="estado-nuevo">Nuevo estado</label>
            <select
              id="estado-nuevo"
              className="form-select"
              value={estado}
              onChange={(e) => setEstado(e.target.value as EstadoRegistro)}
            >
              {ESTADOS_REGISTRO.map((e) => (
                <option key={e.valor} value={e.valor}>{e.label}</option>
              ))}
            </select>
          </div>

          {esBaja && (
            <div className="form-field">
              <label className="form-label" htmlFor="estado-motivo">Motivo de baja (obligatorio)</label>
              <select
                id="estado-motivo"
                className="form-select"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value as MotivoBaja)}
              >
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
              className="form-input"
              rows={4}
              maxLength={1000}
              placeholder="Constancia, observación o motivo del cambio…"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              style={{ height: 'auto', padding: '8px 10px', resize: 'vertical', lineHeight: 1.4 }}
            />
          </div>

          {esBaja && (
            <div style={{ fontSize: 11.5, color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, padding: '8px 10px' }}>
              La baja no borra el registro: deja de aparecer en el mapa público y queda en el historial. No hay borrado en el sistema.
            </div>
          )}

          {error && (
            <div style={{ fontSize: 12, color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 6, padding: '8px 10px' }}>
              {error}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
          <button type="button" className="btn-outline" onClick={handleClose} disabled={guardando} style={{ flex: 1, height: 38 }}>
            Cancelar
          </button>
          <button type="submit" className={esBaja ? 'btn-danger' : 'btn-black'} disabled={guardando} style={{ flex: 1, height: 38 }}>
            {guardando ? 'Guardando…' : esBaja ? 'Dar de baja' : 'Guardar estado'}
          </button>
        </div>
      </form>
    </div>
  );
}
