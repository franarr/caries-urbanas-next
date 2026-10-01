'use client';

import { useEffect, useRef, useState } from 'react';
import { type RelevamientoResumen } from '@/lib/api-admin';

interface AdminAsociarCasoModalProps {
  items: RelevamientoResumen[];
  cargando: boolean;
  guardando: boolean;
  error: string | null;
  onClose: () => void;
  onAsociar: (relevamientoId: number) => Promise<unknown>;
}

export function AdminAsociarCasoModal({ items, cargando, guardando, error, onClose, onAsociar }: AdminAsociarCasoModalProps) {
  const [q, setQ] = useState('');
  const [seleccionado, setSeleccionado] = useState<number | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const texto = q.trim().toLowerCase();
  const filtrados = texto
    ? items.filter((i) => (i.direccion ?? '').toLowerCase().includes(texto) || String(i.nro_relevamiento).includes(texto))
    : items;

  return (
    <div
      ref={overlayRef}
      className="crud-modal-overlay"
      onClick={(e) => { if (e.target === overlayRef.current && !guardando) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Asociar a una carie"
    >
      <div className="crud-modal">
        <div className="crud-modal-header">
          <div>
            <div className="crud-modal-title">Asociar a una carie</div>
            <div className="crud-modal-subtitle">Buscá por dirección o número de caso, entre los casos ya cargados.</div>
          </div>
          <button type="button" className="crud-close-btn" onClick={onClose} disabled={guardando} aria-label="Cerrar">✕</button>
        </div>

        <div className="crud-form">
          <div className="form-field">
            <label className="form-label" htmlFor="asociar-buscar">Buscar</label>
            <input
              id="asociar-buscar"
              type="text"
              className="form-input"
              placeholder="Dirección o número de caso…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoFocus
            />
          </div>

          {error && <div className="form-error">{error}</div>}

          {cargando ? (
            <div className="form-hint-empty">Cargando casos…</div>
          ) : filtrados.length === 0 ? (
            <div className="form-hint-empty">
              {items.length === 0 ? 'No hay casos cargados todavía.' : 'Ningún caso coincide con la búsqueda.'}
            </div>
          ) : (
            <div className="busqueda-lista">
              {filtrados.slice(0, 30).map((i) => (
                <div key={i.id} className="busqueda-item">
                  <div className="busqueda-item-info">
                    <span className="busqueda-item-num">#{String(i.nro_relevamiento).padStart(4, '0')}</span>
                    <span className="busqueda-item-dir">{i.direccion ?? i.nombre ?? 'Sin dirección'}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-black"
                    disabled={guardando}
                    onClick={() => { setSeleccionado(i.id); onAsociar(i.id); }}
                  >
                    {guardando && seleccionado === i.id ? 'Asociando…' : 'Asociar'}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="crud-actions">
            <button type="button" className="btn-outline" onClick={onClose} disabled={guardando}>Cerrar</button>
          </div>
        </div>
      </div>
    </div>
  );
}
