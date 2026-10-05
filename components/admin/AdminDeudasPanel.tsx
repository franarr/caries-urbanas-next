'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchDeudasCarie, formatearFechaDate, formatearMonto, mensajeDeError } from '@/lib/api-admin';

const exento = <span className="pill">Exento</span>;

/**
 * Deudas municipales, títulos ejecutivos y deuda provincial (§8.16).
 * Auditado: se monta solo al abrir la pestaña, y no se persiste fuera de memoria.
 */
export function AdminDeudasPanel({ relevamientoId }: { relevamientoId: number }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-ficha-deudas', relevamientoId],
    queryFn: () => fetchDeudasCarie(relevamientoId),
    staleTime: Infinity,
    gcTime: 1000 * 60 * 5,
    retry: false,
  });

  if (isLoading) return <div className="case-card case-card-estado">Cargando deudas…</div>;
  if (error || !data) {
    return (
      <div className="case-card case-card-error">
        <span className="texto-error">No se pudieron cargar las deudas: {mensajeDeError(error)}</span>
        <div><button type="button" className="btn-outline" onClick={() => refetch()}>Reintentar</button></div>
      </div>
    );
  }

  const sinDatos = data.municipal.length === 0 && data.titulos_ejecutivos.length === 0 && data.provincial.length === 0;

  return (
    <>
      {sinDatos && (
        <div className="case-card">
          <div className="exp-empty">Sin deudas cargadas. El histórico fiscal puede estar incompleto para esta carie.</div>
        </div>
      )}

      <div className="case-card">
        <div className="seccion-head"><span className="seccion-titulo">Deuda municipal</span></div>
        {data.municipal.length === 0 ? (
          <div className="exp-empty">Sin datos municipales.</div>
        ) : (
          <table className="admin-table exp-table">
            <thead>
              <tr>
                <th>Padrón</th><th>Fecha</th><th>TGI mensual</th><th>Total TGI</th><th>Sobretasa baldío</th><th>Multa 31 bis</th><th>Vallas</th>
              </tr>
            </thead>
            <tbody>
              {data.municipal.map((m, i) => (
                <tr key={`${m.padron}-${m.fecha}-${i}`}>
                  <td className="data-mono">{m.padron}</td>
                  <td>{formatearFechaDate(m.fecha)}</td>
                  {m.exento ? (
                    <td colSpan={5}>{exento}</td>
                  ) : (
                    <>
                      <td>{formatearMonto(m.tgi_mensual)}</td>
                      <td>{formatearMonto(m.total_tgi)}</td>
                      <td>{m.sobretasa_baldio ? 'Sí' : 'No'}</td>
                      <td>{formatearMonto(m.multa_31bis)}</td>
                      <td>{formatearMonto(m.deuda_vallas)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="case-card">
        <div className="seccion-head"><span className="seccion-titulo">Títulos ejecutivos</span></div>
        {data.titulos_ejecutivos.length === 0 ? (
          <div className="exp-empty">Sin títulos ejecutivos.</div>
        ) : (
          <table className="admin-table exp-table">
            <thead><tr><th>Padrón</th><th>Número</th><th>Año</th><th>Referencia</th></tr></thead>
            <tbody>
              {data.titulos_ejecutivos.map((t, i) => (
                <tr key={`${t.padron}-${t.numero}-${i}`}>
                  <td className="data-mono">{t.padron}</td>
                  <td>{t.numero}</td>
                  <td>{t.anio ?? '—'}</td>
                  <td>{t.referencia ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="case-card">
        <div className="seccion-head"><span className="seccion-titulo">Deuda provincial</span></div>
        {data.provincial.length === 0 ? (
          <div className="exp-empty">Sin datos provinciales.</div>
        ) : (
          <table className="admin-table exp-table">
            <thead><tr><th>Partida</th><th>Fecha</th><th>Deuda API</th><th>Valuación</th></tr></thead>
            <tbody>
              {data.provincial.map((p, i) => (
                <tr key={`${p.partida}-${p.fecha}-${i}`}>
                  <td className="data-mono">{p.partida}</td>
                  <td>{formatearFechaDate(p.fecha)}</td>
                  {p.exento ? (
                    <td colSpan={2}>{exento}</td>
                  ) : (
                    <>
                      <td>{formatearMonto(p.deuda_api)}</td>
                      <td>{formatearMonto(p.valuacion)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
