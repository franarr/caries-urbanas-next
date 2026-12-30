'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChartColumn, ChevronRight, Contact, Inbox, List, LogOut, Map as IconoMapa, Menu } from 'lucide-react';
import { fetchEstadisticas, puedeEscribir, useUsuarioSesion } from '@/lib/api-admin';
import { KEY_ESTADISTICAS, parseCasoParam, parseVistaParam, urlAdmin } from '@/lib/admin-nav';
import { useCerrarSesion } from '@/lib/cerrar-sesion';
import { AdminModalShell } from './AdminModalShell';

/** Navegación del panel en el celular: barra fija abajo, al alcance del pulgar. En desktop no se muestra (menú del encabezado). */
export function AdminBarraMovil() {
  const pathname = usePathname();
  const params = useSearchParams();
  const usuario = useUsuarioSesion();
  const cerrarSesion = useCerrarSesion();
  const [masAbierto, setMasAbierto] = useState(false);

  // Solo conteos, sin datos personales. Si falla, la barra funciona igual, sin el número.
  const { data } = useQuery({ queryKey: KEY_ESTADISTICAS, queryFn: fetchEstadisticas, staleTime: 1000 * 60 });
  const sinRevisar = data?.totales.aportes_sin_revisar ?? 0;

  const enPanel = pathname === '/admin' && parseCasoParam(params.get('caso')) == null;
  const enLista = enPanel && parseVistaParam(params.get('vista')) === 'lista';
  const enReportes = pathname === '/admin/denuncias';
  const enMas = pathname === '/admin/estadisticas' || pathname === '/admin/contactos';

  return (
    <>
      <nav className="barra-movil" aria-label="Navegación principal">
        <Link href={urlAdmin()} className="barra-movil-item" aria-current={enPanel && !enLista ? 'page' : undefined}>
          <IconoMapa aria-hidden="true" />
          Mapa
        </Link>
        <Link href={urlAdmin({ vista: 'lista' })} className="barra-movil-item" aria-current={enLista ? 'page' : undefined}>
          <List aria-hidden="true" />
          Lista
        </Link>
        <Link href="/admin/denuncias" className="barra-movil-item" aria-current={enReportes ? 'page' : undefined}>
          <span className="barra-movil-icono">
            <Inbox aria-hidden="true" />
            {sinRevisar > 0 && (
              <span className="barra-movil-aviso">
                {sinRevisar > 99 ? '99+' : sinRevisar}
                <span className="sr-only"> sin revisar</span>
              </span>
            )}
          </span>
          Reportes
        </Link>
        <button type="button" className={`barra-movil-item${enMas ? ' activo' : ''}`} aria-haspopup="dialog" onClick={() => setMasAbierto(true)}>
          <Menu aria-hidden="true" />
          Más
        </button>
      </nav>

      {masAbierto && (
        <AdminModalShell titulo="Más" hoja onClose={() => setMasAbierto(false)}>
          <div className="menu-mas">
            <Link href="/admin/estadisticas" className="menu-mas-item" onClick={() => setMasAbierto(false)}>
              <ChartColumn aria-hidden="true" /> Estadísticas <ChevronRight aria-hidden="true" className="menu-mas-flecha" />
            </Link>
            {/* La agenda de contactos es de admin/tecnico (`lectura` → 403). */}
            {puedeEscribir(usuario?.rol) && (
              <Link href="/admin/contactos" className="menu-mas-item" onClick={() => setMasAbierto(false)}>
                <Contact aria-hidden="true" /> Contactos <ChevronRight aria-hidden="true" className="menu-mas-flecha" />
              </Link>
            )}
            <button type="button" className="menu-mas-item" onClick={cerrarSesion}>
              <LogOut aria-hidden="true" /> Cerrar sesión
            </button>
            <p className="menu-mas-usuario">
              {usuario?.nombre ?? '—'}
              {usuario?.rol && <> ({usuario.rol})</>}
            </p>
          </div>
        </AdminModalShell>
      )}
    </>
  );
}
