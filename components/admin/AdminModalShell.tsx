'use client';

import React, { useEffect, useRef, useState } from 'react';

interface AdminModalShellProps {
  titulo: string;
  hint?: React.ReactNode;
  ancho?: boolean;
  /** Modal angosto, para confirmaciones y formularios cortos. */
  chico?: boolean;
  /** En mobile se abre como una hoja desde abajo (en desktop es un modal común). */
  hoja?: boolean;
  /** Mientras hay una operación en curso no se puede cerrar (ni con Esc, ni con la cruz, ni con el fondo). */
  bloqueado?: boolean;
  onClose: () => void;
  /** Con `onSubmit` el contenido es un formulario; sin él, un contenedor simple (ventanas de búsqueda). */
  onSubmit?: (e: React.FormEvent) => void;
  children: React.ReactNode;
  /** Recibe `cerrar` para que "Cancelar" use la misma animación que Esc, la cruz y el fondo. */
  acciones?: (cerrar: () => void) => React.ReactNode;
}

/** Overlay + cabecera con cruz + animación + Esc: el marco de todos los modales del panel. */
export function AdminModalShell({ titulo, hint, ancho = false, chico = false, hoja = false, bloqueado = false, onClose, onSubmit, children, acciones }: AdminModalShellProps) {
  const [visible, setVisible] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  const cerrar = () => {
    if (bloqueado) return;
    setVisible(false);
    setTimeout(onClose, 180);
  };

  useEffect(() => {
    // Un timeout y no requestAnimationFrame: en una pestaña en segundo plano el rAF no corre y el modal quedaría invisible e intocable.
    const t = setTimeout(() => setVisible(true), 16);
    return () => clearTimeout(t);
  }, []);

  // Sin lista de dependencias: se vuelve a registrar en cada render para ver siempre el `bloqueado` vigente.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const Contenedor = (onSubmit ? 'form' : 'div') as 'form';

  return (
    <div
      ref={overlayRef}
      className={`crud-modal-overlay${hoja ? ' crud-modal-overlay-hoja' : ''}${visible ? '' : ' hidden'}`}
      onClick={(e) => { if (e.target === overlayRef.current) cerrar(); }}
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <Contenedor
        className={`crud-modal${ancho ? ' crud-modal-wide' : ''}${chico ? ' crud-modal-sm' : ''}${visible ? '' : ' hidden'}`}
        onSubmit={onSubmit}
      >
        <div className="crud-modal-header">
          <div className="crud-modal-headtext">
            <div className="crud-modal-title">{titulo}</div>
            {hint && <div className="crud-modal-hint">{hint}</div>}
          </div>
          <button type="button" className="crud-close-btn" onClick={cerrar} disabled={bloqueado} aria-label="Cerrar">
            ✕
          </button>
        </div>
        {children}
        {acciones && <div className="crud-modal-actions">{acciones(cerrar)}</div>}
      </Contenedor>
    </div>
  );
}
