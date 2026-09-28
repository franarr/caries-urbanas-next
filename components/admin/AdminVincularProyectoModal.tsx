'use client';

import { useEffect, useRef, useState } from 'react';
import { type ProyectoCatalogo } from '@/lib/api-admin';

interface AdminVincularProyectoModalProps {
  disponibles: ProyectoCatalogo[];
  cargando: boolean;
  guardando: boolean;
  error: string | null;
  onClose: () => void;
  onVincular: (proyectoId: number) => Promise<unknown>;
}

export function AdminVincularProyectoModal({ disponibles, cargando, guardando, error, onClose, onVincular }: AdminVincularProyectoModalProps) {
  const [q, setQ] = useState('');
  const [visible, setVisible] = useState(false);
  const [seleccionado, setSeleccionado] = useState<number | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleClose() {
    if (guardando) return;
    setVisible(false);
    setTimeout(onClose, 180);
  }

  const filtrados = disponibles.filter((p) => {
    const texto = q.trim().toLowerCase();
    if (!texto) return true;
    return (p.numero_expediente ?? '').toLowerCase().includes(texto) || p.titulo.toLowerCase().includes(texto);
  });

  return (
    <div
      ref={overlayRef}
      className={`crud-modal-overlay${visible ? '' : ' hidden'}`}
      onClick={(e) => { if (e.target === overlayRef.current) handleClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Vincular expediente existente"
    >
      <div className={`crud-modal${visible ? '' : ' hidden'}`}>
        <div className="crud-modal-title">Vincular expediente existente</div>
        <div className="crud-modal-hint">Buscá por número de expediente o título entre los proyectos ya cargados.</div>

        <div className="crud-form">
          <div className="form-field">
            <label className="form-label" htmlFor="vincular-buscar">Buscar</label>
            <input
              id="vincular-buscar"
              type="text"
              className="form-input"
              placeholder="Número de expediente o título…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              autoFocus
            />
          </div>

          {error && <div className="crud-error">{error}</div>}

          {cargando ? (
            <div className="exp-empty">Cargando proyectos…</div>
          ) : filtrados.length === 0 ? (
            <div className="exp-empty">
              {disponibles.length === 0 ? 'No hay más proyectos para vincular a esta carie.' : 'Ningún proyecto coincide con la búsqueda.'}
            </div>
          ) : (
            <div className="proyecto-search-list">
              {filtrados.map((p) => (
                <div key={p.id} className="proyecto-search-item">
                  <div className="proyecto-search-info">
                    <span className="proyecto-search-exp">{p.numero_expediente ?? 'Sin número aún'}</span>
                    <span className={`proyecto-search-titulo${p.titulo ? '' : ' exp-titulo-vacio'}`}>{p.titulo || 'Sin título'}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-black"
                    disabled={guardando}
                    onClick={() => { setSeleccionado(p.id); onVincular(p.id); }}
                  >
                    {guardando && seleccionado === p.id ? 'Vinculando…' : 'Vincular'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="crud-modal-actions">
          <button type="button" className="btn-outline" onClick={handleClose} disabled={guardando}>Cerrar</button>
        </div>
      </div>
    </div>
  );
}
