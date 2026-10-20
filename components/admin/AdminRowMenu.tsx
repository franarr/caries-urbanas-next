'use client';

import { useEffect, useRef, useState } from 'react';

export interface AdminRowMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
}

/** Botón propio en lugar del "⋯" (ej. "Exportar" en la barra del listado). */
export interface AdminRowMenuBoton {
  texto: string;
  className: string;
  disabled?: boolean;
  title?: string;
}

/** Menú "⋯" de una fila de tabla o lista. Se cierra al hacer clic afuera. */
export function AdminRowMenu({ items, boton }: { items: AdminRowMenuItem[]; boton?: AdminRowMenuBoton }) {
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
      {boton ? (
        <button
          type="button"
          className={boton.className}
          disabled={boton.disabled}
          title={boton.title}
          aria-haspopup="menu"
          aria-expanded={abierto}
          onClick={() => setAbierto((v) => !v)}
        >
          {boton.texto}
        </button>
      ) : (
        <button type="button" className="row-menu-btn" aria-label="Más acciones" onClick={() => setAbierto((v) => !v)}>
          ⋯
        </button>
      )}
      {abierto && (
        <div className="row-menu-panel" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`row-menu-item${item.danger ? ' row-menu-item-danger' : ''}`}
              role="menuitem"
              onClick={() => { setAbierto(false); item.onClick(); }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
