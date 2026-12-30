'use client';

import { useQuery } from '@tanstack/react-query';
import {
  estadoDenunciaLabel,
  fetchDenunciasDeCarie,
  formatearFechaHora,
  mensajeDeError,
  ORIGEN_DENUNCIA_LABEL,
  tipoDenunciaLabel,
} from '@/lib/api-admin';
import { keyDenunciasCarie } from '@/lib/admin-nav';
import { AdminDenunciaContacto } from './AdminDenunciaContacto';
import { AdminDenunciaImagenes } from './AdminDenunciaImagenes';

/** Denuncias asociadas a la carie (§8.9 con `relevamiento_id`). Cualquier rol; el contacto y las imágenes (de un vecino) solo para admin/tecnico. */
export function AdminDenunciasCarie({ relevamientoId, puedeVerContacto }: { relevamientoId: number; puedeVerContacto: boolean }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: keyDenunciasCarie(relevamientoId),
    queryFn: () => fetchDenunciasDeCarie(relevamientoId),
  });

  return (
    <div className="case-card">
      <div className="seccion-head">
        <span className="seccion-titulo">Reportes de vecinos{data ? ` (${data.total})` : ''}</span>
      </div>

      {isLoading ? (
        <div className="exp-empty">Cargando reportes…</div>
      ) : error ? (
        <div className="exp-empty">
          <span className="texto-error">No se pudieron cargar los reportes: {mensajeDeError(error)}</span>{' '}
          <button type="button" className="btn-outline" onClick={() => refetch()}>Reintentar</button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="exp-empty">Sin reportes asociados.</div>
      ) : (
        <table className="admin-table exp-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th>Origen</th>
              <th>Descripción</th>
              <th>Imágenes</th>
              {puedeVerContacto && <th>Contacto</th>}
            </tr>
          </thead>
          <tbody>
            {data.items.map((d) => (
              <tr key={d.id}>
                <td data-label="Fecha">{formatearFechaHora(d.creado_en)}</td>
                <td data-label="Tipo">{tipoDenunciaLabel(d.tipo)}</td>
                <td data-label="Estado"><span className="pill">{estadoDenunciaLabel(d.estado)}</span></td>
                <td data-label="Origen">{ORIGEN_DENUNCIA_LABEL[d.origen] ?? d.origen}</td>
                <td data-label="Descripción">{d.descripcion}</td>
                <td data-label="Imágenes">
                  {puedeVerContacto ? (
                    <AdminDenunciaImagenes denunciaId={d.id} cantidad={d.cantidad_imagenes} />
                  ) : d.cantidad_imagenes > 0 ? d.cantidad_imagenes : '—'}
                </td>
                {puedeVerContacto && <td data-label="Contacto">{d.tiene_contacto ? <AdminDenunciaContacto denunciaId={d.id} /> : '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
