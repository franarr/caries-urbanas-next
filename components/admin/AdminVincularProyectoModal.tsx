'use client';

import { useState } from 'react';
import { type ProyectoCatalogo } from '@/lib/api-admin';
import { AdminModalShell } from './AdminModalShell';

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
  const [seleccionado, setSeleccionado] = useState<number | null>(null);

  const filtrados = disponibles.filter((p) => {
    const texto = q.trim().toLowerCase();
    if (!texto) return true;
    return (p.numero_expediente ?? '').toLowerCase().includes(texto) || p.titulo.toLowerCase().includes(texto);
  });

  return (
    <AdminModalShell
      titulo="Vincular expediente existente"
      hint="Buscá por número de expediente o título entre los proyectos ya cargados."
      bloqueado={guardando}
      onClose={onClose}
      acciones={(cerrar) => <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cerrar</button>}
    >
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
                    className="btn-main"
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
    </AdminModalShell>
  );
}
