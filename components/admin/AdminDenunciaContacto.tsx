'use client';

import { useState } from 'react';
import { fetchContactoDenuncia, mensajeDeError } from '@/lib/api-admin';

interface AdminDenunciaContactoProps {
  denunciaId: number;
}

/**
 * Estado 100% local a este componente: nunca react-query, nunca
 * localStorage, nunca console.log. Se pierde al cerrar/ocultar (§8.11).
 */
export function AdminDenunciaContacto({ denunciaId }: AdminDenunciaContactoProps) {
  const [abierto, setAbierto] = useState(false);
  const [contacto, setContacto] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleClick = async () => {
    if (abierto) {
      setAbierto(false);
      setContacto(null);
      setError(null);
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const r = await fetchContactoDenuncia(denunciaId);
      setContacto(r.contacto_reportante);
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setCargando(false);
      setAbierto(true);
    }
  };

  return (
    <div className="contacto-wrap">
      <button type="button" className="action-btn-link" onClick={handleClick} disabled={cargando}>
        {cargando ? 'Cargando…' : abierto ? 'Ocultar contacto' : 'Ver contacto'}
      </button>
      <span className="audit-note">El acceso queda registrado.</span>
      {abierto && contacto && <span className="contacto-valor">{contacto}</span>}
      {abierto && error && <span className="text-error-inline">{error}</span>}
    </div>
  );
}
