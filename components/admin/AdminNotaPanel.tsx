'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { lineaCarie } from '@/lib/agenda-contactos';
import { arrastreCierra } from '@/lib/tarjeta-publica';

export interface NotaContacto {
  nombre: string;
  nro: number;
  direccion: string | null;
  nota: string;
}

/**
 * Nota completa de un contacto en un panel aparte: hoja desde abajo en mobile (se cierra con la cruz, deslizando
 * hacia abajo, Esc o tocando afuera) y un recuadro de 520px en escritorio. El texto se muestra tal cual, con sus saltos de línea.
 */
export function AdminNotaPanel({ contacto, onClose }: { contacto: NotaContacto; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const cruz = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  // Foco: al abrir va a la cruz y al cerrar vuelve a lo que estaba enfocado (el "Ver más").
  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null;
    // Si se abrió tocando o con el mouse, el foco va a la cruz pero sin dibujar el marco hasta que se use el teclado.
    const conTeclado = previo?.matches?.(':focus-visible') ?? false;
    if (!conTeclado) panel.current?.classList.add('nota-panel--tactil');
    cruz.current?.focus({ preventScroll: true });
    const alTeclear = (e: KeyboardEvent) => {
      panel.current?.classList.remove('nota-panel--tactil');
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      previo?.focus?.({ preventScroll: true });
    };
  }, []);

  // Deslizar hacia abajo para cerrar (mobile): solo si el texto está arriba del todo, para no pelear con su scroll.
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    let inicio: number | null = null;
    let dy = 0;
    const alEmpezar = (e: TouchEvent) => {
      if ((cuerpo.current?.scrollTop ?? 0) > 0) { inicio = null; return; }
      inicio = e.touches[0].clientY;
      dy = 0;
    };
    const alMover = (e: TouchEvent) => {
      if (inicio === null) return;
      dy = Math.max(0, e.touches[0].clientY - inicio);
      el.classList.add('nota-panel-arrastrando');
      el.style.setProperty('--arrastre', `${dy}px`);
    };
    const alSoltar = () => {
      if (inicio === null) return;
      const cierra = arrastreCierra(0, dy);
      el.classList.remove('nota-panel-arrastrando');
      el.style.removeProperty('--arrastre');
      inicio = null;
      if (cierra) onCloseRef.current();
    };
    el.addEventListener('touchstart', alEmpezar, { passive: true });
    el.addEventListener('touchmove', alMover, { passive: true });
    el.addEventListener('touchend', alSoltar);
    el.addEventListener('touchcancel', alSoltar);
    return () => {
      el.removeEventListener('touchstart', alEmpezar);
      el.removeEventListener('touchmove', alMover);
      el.removeEventListener('touchend', alSoltar);
      el.removeEventListener('touchcancel', alSoltar);
    };
  }, []);

  return (
    <div className="nota-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} className="nota-panel" role="dialog" aria-modal="true" aria-label={`Nota de ${contacto.nombre}`}>
        <div className="nota-panel-handle" aria-hidden="true" />
        <div className="nota-panel-cabecera">
          <div className="nota-panel-titulos">
            <div className="nota-panel-nombre">{contacto.nombre}</div>
            <div className="nota-panel-carie">{lineaCarie(contacto.nro, contacto.direccion)}</div>
          </div>
          <button ref={cruz} type="button" className="nota-panel-cerrar" onClick={onClose} aria-label="Cerrar">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div ref={cuerpo} className="nota-panel-cuerpo">{contacto.nota}</div>
      </div>
    </div>
  );
}
