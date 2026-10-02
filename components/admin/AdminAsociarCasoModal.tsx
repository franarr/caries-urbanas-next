'use client';

import { useState } from 'react';
import { type RelevamientoResumen } from '@/lib/api-admin';
import { formatearNroCaso } from '@/lib/ficha-vista';
import { AdminModalShell } from './AdminModalShell';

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

  const texto = q.trim().toLowerCase();
  const filtrados = texto
    ? items.filter((i) => (i.direccion ?? '').toLowerCase().includes(texto) || String(i.nro_relevamiento).includes(texto))
    : items;

  return (
    <AdminModalShell
      titulo="Asociar a una carie"
      hint="Buscá por dirección o número de caso, entre los casos ya cargados."
      bloqueado={guardando}
      onClose={onClose}
      acciones={(cerrar) => <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cerrar</button>}
    >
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
                    <span className="busqueda-item-num">{formatearNroCaso(i.nro_relevamiento)}</span>
                    <span className="busqueda-item-dir">{i.direccion ?? i.nombre ?? 'Sin dirección'}</span>
                  </div>
                  <button
                    type="button"
                    className="btn-main"
                    disabled={guardando}
                    onClick={() => { setSeleccionado(i.id); onAsociar(i.id); }}
                  >
                    {guardando && seleccionado === i.id ? 'Asociando…' : 'Asociar'}
                  </button>
                </div>
              ))}
            </div>
          )}

        </div>
    </AdminModalShell>
  );
}
