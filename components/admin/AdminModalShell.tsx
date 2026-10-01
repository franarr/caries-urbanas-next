'use client';

import React, { useEffect, useRef, useState } from 'react';

interface AdminModalShellProps {
  titulo: string;
  hint?: string;
  ancho?: boolean;
  /** Mientras hay una operación en curso no se puede cerrar (ni con Esc ni con el fondo). */
  bloqueado?: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
  /** Recibe `cerrar` para que "Cancelar" use la misma animación que Esc y el fondo. */
  acciones: (cerrar: () => void) => React.ReactNode;
}

/** Overlay + animación + Esc, con el mismo patrón visual que `AdminProyectoModal`. */
export function AdminModalShell({ titulo, hint, ancho = false, bloqueado = false, onClose, onSubmit, children, acciones }: AdminModalShellProps) {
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

  return (
    <div
      ref={overlayRef}
      className={`crud-modal-overlay${visible ? '' : ' hidden'}`}
      onClick={(e) => { if (e.target === overlayRef.current) cerrar(); }}
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
    >
      <form className={`crud-modal${ancho ? ' crud-modal-wide' : ''}${visible ? '' : ' hidden'}`} onSubmit={onSubmit}>
        <div className="crud-modal-title">{titulo}</div>
        {hint && <div className="crud-modal-hint">{hint}</div>}
        {children}
        <div className="crud-modal-actions">{acciones(cerrar)}</div>
      </form>
    </div>
  );
}
