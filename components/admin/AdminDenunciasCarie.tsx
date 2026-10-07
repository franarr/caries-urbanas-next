'use client';

import { useQuery } from '@tanstack/react-query';
import {
  estadoDenunciaLabel,
  fetchDenuncias,
  formatearFechaHora,
  mensajeDeError,
  ORIGEN_DENUNCIA_LABEL,
  tipoDenunciaLabel,
} from '@/lib/api-admin';
import { AdminDenunciaContacto } from './AdminDenunciaContacto';
import { AdminDenunciaImagenes } from './AdminDenunciaImagenes';

const keyDenunciasCarie = (id: number) => ['admin-ficha-denuncias', id] as const;

/** Denuncias asociadas a la carie (§8.9 con `relevamiento_id`). Cualquier rol; el contacto y las imágenes (de un vecino) solo para admin/tecnico. */
export function AdminDenunciasCarie({ relevamientoId, puedeVerContacto }: { relevamientoId: number; puedeVerContacto: boolean }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: keyDenunciasCarie(relevamientoId),
    queryFn: () => fetchDenuncias({ relevamiento_id: relevamientoId, tamanio: 100 }),
  });

  return (
    <div className="case-card">
      <div className="seccion-head">
        <span className="seccion-titulo">Denuncias{data ? ` (${data.total})` : ''}</span>
      </div>

      {isLoading ? (
        <div className="exp-empty">Cargando denuncias…</div>
      ) : error ? (
        <div className="exp-empty">
          <span className="texto-error">No se pudieron cargar las denuncias: {mensajeDeError(error)}</span>{' '}
          <button type="button" className="btn-outline" onClick={() => refetch()}>Reintentar</button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="exp-empty">Sin denuncias asociadas.</div>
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
                <td>{formatearFechaHora(d.creado_en)}</td>
                <td>{tipoDenunciaLabel(d.tipo)}</td>
                <td><span className="pill">{estadoDenunciaLabel(d.estado)}</span></td>
                <td>{ORIGEN_DENUNCIA_LABEL[d.origen] ?? d.origen}</td>
                <td>{d.descripcion}</td>
                <td>
                  {puedeVerContacto ? (
                    <AdminDenunciaImagenes denunciaId={d.id} cantidad={d.cantidad_imagenes} />
                  ) : d.cantidad_imagenes > 0 ? d.cantidad_imagenes : '—'}
                </td>
                {puedeVerContacto && <td>{d.tiene_contacto ? <AdminDenunciaContacto denunciaId={d.id} /> : '—'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
