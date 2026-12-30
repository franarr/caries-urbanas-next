'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { puedeEscribir, useUsuarioSesion } from '@/lib/api-admin';
import { useCerrarSesion } from '@/lib/cerrar-sesion';
import { MENU_DENUNCIAS } from '@/lib/admin-nav';

interface AdminHeaderProps {
  /** El link "Reportes" (las denuncias de la API) solo aparece con `NEXT_PUBLIC_MENU_DENUNCIAS=1` (ver `.env.example`). */
  activeSection: 'panel' | 'estadisticas' | 'denuncias' | 'contactos';
  /** Contenido del bloque central (ej. "275 relevamientos · 47 confirmados"). Opcional; en mobile no se muestra. */
  centro?: React.ReactNode;
}

const TITULO_SECCION: Record<AdminHeaderProps['activeSection'], string> = {
  panel: 'Relevamientos',
  estadisticas: 'Estadísticas',
  denuncias: 'Reportes de vecinos',
  contactos: 'Contactos',
};

/** En mobile muestra la marca y la sección: la navegación está abajo (`AdminBarraMovil`). */
export function AdminHeader({ activeSection, centro }: AdminHeaderProps) {
  const usuario = useUsuarioSesion();
  // La agenda de contactos es de admin/tecnico (`lectura` → 403).
  const verContactos = puedeEscribir(usuario?.rol);
  const handleLogout = useCerrarSesion();

  return (
    <header className="admin-header">
      <div className="header-left">
        {/* Desktop: el sello (48 px de alto, archivo a doble densidad). Mobile: la marca "CU". Ya vienen a su tamaño: sin optimizador. */}
        {/* width/height del sello son los del archivo (155×96): el CSS fija el alto en 48 px y el ancho sale de la proporción (77,5 px). Con 78×48 Next avisa de que se modificó solo el ancho. */}
        <Image src="/brand/logo-header.png" alt="Caries Urbanas" width={155} height={96} unoptimized className="header-logo" />
        <Image src="/brand/marca-cu.png" alt="Caries Urbanas" width={32} height={32} unoptimized className="header-marca" />
        <span className="header-tag">Admin</span>
        <span className="header-seccion">{TITULO_SECCION[activeSection]}</span>
        <nav className="header-nav" aria-label="Secciones">
          <Link href="/admin" className={`header-nav-link ${activeSection === 'panel' ? 'active' : ''}`}>
            Panel
          </Link>
          <Link href="/admin/estadisticas" className={`header-nav-link ${activeSection === 'estadisticas' ? 'active' : ''}`}>
            Estadísticas
          </Link>
          {MENU_DENUNCIAS && (
            <Link href="/admin/denuncias" className={`header-nav-link ${activeSection === 'denuncias' ? 'active' : ''}`}>
              Reportes
            </Link>
          )}
          {verContactos && (
            <Link href="/admin/contactos" className={`header-nav-link ${activeSection === 'contactos' ? 'active' : ''}`}>
              Contactos
            </Link>
          )}
        </nav>
      </div>

      <div className="header-summary">{centro}</div>

      <div className="header-right">
        <span className="header-user">
          <strong>{usuario?.nombre ?? '—'}</strong>
          {usuario?.rol && <span className="header-user-rol">({usuario.rol})</span>}
        </span>
        <button type="button" onClick={handleLogout} className="header-logout-btn">
          Cerrar sesión
        </button>
      </div>
    </header>
  );
}
