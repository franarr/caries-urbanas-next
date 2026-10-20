'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { clearSession, puedeEscribir, useUsuarioSesion } from '@/lib/api-admin';
import { MENU_DENUNCIAS } from '@/lib/admin-nav';

interface AdminHeaderProps {
  /** El link "Aportes" (las denuncias de la API) solo aparece con `NEXT_PUBLIC_MENU_DENUNCIAS=1` (ver `.env.example`). */
  activeSection: 'panel' | 'estadisticas' | 'denuncias' | 'contactos';
  /** Contenido del bloque central (ej. "275 relevamientos · 47 confirmados"). Opcional; en mobile no se muestra. */
  centro?: React.ReactNode;
}

export function AdminHeader({ activeSection, centro }: AdminHeaderProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const usuario = useUsuarioSesion();
  // La agenda de contactos es de admin/tecnico (`lectura` → 403).
  const verContactos = puedeEscribir(usuario?.rol);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const raiz = useRef<HTMLElement>(null);
  const botonMenu = useRef<HTMLButtonElement>(null);

  const handleLogout = () => {
    clearSession();
    queryClient.clear();
    router.push('/admin/login');
  };

  // Menú de mobile: Esc o un clic afuera lo cierran.
  useEffect(() => {
    if (!menuAbierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuAbierto(false);
        botonMenu.current?.focus();
      }
    };
    const alClic = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setMenuAbierto(false);
    };
    document.addEventListener('keydown', alTeclear);
    document.addEventListener('mousedown', alClic);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      document.removeEventListener('mousedown', alClic);
    };
  }, [menuAbierto]);

  return (
    <header className="admin-header" ref={raiz}>
      <div className="header-left">
        {/* Desktop: el sello (48 px de alto, archivo a doble densidad). Mobile: la marca "CU". Ya vienen a su tamaño: sin optimizador. */}
        {/* width/height del sello son los del archivo (155×96): el CSS fija el alto en 48 px y el ancho sale de la proporción (77,5 px). Con 78×48 Next avisa de que se modificó solo el ancho. */}
        <Image src="/brand/logo-header.png" alt="Caries Urbanas" width={155} height={96} unoptimized className="header-logo" />
        <Image src="/brand/marca-cu.png" alt="Caries Urbanas" width={32} height={32} unoptimized className="header-marca" />
        <span className="header-tag">Admin</span>
        <nav className="header-nav" aria-label="Secciones">
          <Link href="/admin" className={`header-nav-link ${activeSection === 'panel' ? 'active' : ''}`}>
            Panel
          </Link>
          <Link href="/admin/estadisticas" className={`header-nav-link ${activeSection === 'estadisticas' ? 'active' : ''}`}>
            Estadísticas
          </Link>
          {MENU_DENUNCIAS && (
            <Link href="/admin/denuncias" className={`header-nav-link ${activeSection === 'denuncias' ? 'active' : ''}`}>
              Aportes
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

      {/* Mobile: un solo botón ☰ con todo el menú adentro */}
      <button
        ref={botonMenu}
        type="button"
        className="header-menu-btn"
        aria-label="Menú"
        aria-expanded={menuAbierto}
        aria-controls="menu-movil"
        onClick={() => setMenuAbierto((v) => !v)}
      >
        <span aria-hidden="true">{menuAbierto ? '✕' : '☰'}</span>
      </button>

      {menuAbierto && (
        <nav id="menu-movil" className="header-menu-panel" aria-label="Menú">
          <Link href="/admin" className={`header-menu-link ${activeSection === 'panel' ? 'active' : ''}`} onClick={() => setMenuAbierto(false)}>
            Panel
          </Link>
          <Link href="/admin/estadisticas" className={`header-menu-link ${activeSection === 'estadisticas' ? 'active' : ''}`} onClick={() => setMenuAbierto(false)}>
            Estadísticas
          </Link>
          {MENU_DENUNCIAS && (
            <Link href="/admin/denuncias" className={`header-menu-link ${activeSection === 'denuncias' ? 'active' : ''}`} onClick={() => setMenuAbierto(false)}>
              Aportes
            </Link>
          )}
          {verContactos && (
            <Link href="/admin/contactos" className={`header-menu-link ${activeSection === 'contactos' ? 'active' : ''}`} onClick={() => setMenuAbierto(false)}>
              Contactos
            </Link>
          )}
          <div className="header-menu-user">
            {usuario?.nombre ?? '—'}
            {usuario?.rol && <span> ({usuario.rol})</span>}
          </div>
          <button type="button" className="header-menu-link header-menu-salir" onClick={handleLogout}>
            Cerrar sesión
          </button>
        </nav>
      )}
    </header>
  );
}
