'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { clearSession, esDemo, useUsuarioSesion } from '@/lib/api-admin';

interface AdminHeaderProps {
  activeSection: 'panel' | 'denuncias';
  /** Contenido del bloque central (ej. "Total: N · Santa Fe"). Opcional. */
  centro?: React.ReactNode;
}

export function AdminHeader({ activeSection, centro }: AdminHeaderProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const usuario = useUsuarioSesion();

  const handleLogout = () => {
    clearSession();
    queryClient.clear();
    router.push('/admin/login');
  };

  return (
    <header className="admin-header">
      <div className="header-left">
        <span className="header-brand">Caries Urbanas</span>
        <span className="header-tag">Admin</span>
        {esDemo() && <span className="header-tag header-tag-demo">Modo demo</span>}
        <nav className="header-nav">
          <Link href="/admin" className={`header-nav-link ${activeSection === 'panel' ? 'active' : ''}`}>
            Panel
          </Link>
          <Link href="/admin/denuncias" className={`header-nav-link ${activeSection === 'denuncias' ? 'active' : ''}`}>
            Denuncias
          </Link>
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
