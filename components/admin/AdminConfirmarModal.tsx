'use client';

import React, { useState } from 'react';
import { mensajeDeError } from '@/lib/api-admin';
import { AdminModalShell } from './AdminModalShell';

interface AdminConfirmarModalProps {
  titulo: string;
  texto: string;
  confirmarLabel: string;
  enCursoLabel: string;
  onConfirmar: () => Promise<unknown>;
  onClose: () => void;
}

/** Confirmación de una acción destructiva y auditada: el botón de confirmar va en rojo. */
export function AdminConfirmarModal({ titulo, texto, confirmarLabel, enCursoLabel, onConfirmar, onClose }: AdminConfirmarModalProps) {
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    setError(null);
    setGuardando(true);
    try {
      await onConfirmar();
      onClose();
    } catch (err) {
      setError(mensajeDeError(err));
      setGuardando(false);
    }
  }

  return (
    <AdminModalShell
      titulo={titulo}
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={handleSubmit}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-danger-solid" disabled={guardando}>
            {guardando ? enCursoLabel : confirmarLabel}
          </button>
        </>
      )}
    >
      <div className="tit-confirm-text">{texto}</div>
      {error && (
        <div className="tit-confirm-text">
          <div className="crud-error">{error}</div>
        </div>
      )}
    </AdminModalShell>
  );
}
