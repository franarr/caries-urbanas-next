'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchEstadisticas, formatearFechaHora, mensajeDeError, type EstadisticasInternas } from '@/lib/api-admin';
import { barrasDe, cantidadSobre, type EjeEstadistica } from '@/lib/estadisticas-internas';
import { KEY_ESTADISTICAS } from '@/lib/admin-nav';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminFooter } from '@/components/admin/AdminFooter';

/** Bloques de barras, en el orden en que se muestran. `max` junta el resto en "Otras". */
const BLOQUES: { eje: EjeEstadistica; titulo: string; max?: number }[] = [
  { eje: 'por_estado', titulo: 'Por estado (incluye bajas)' },
  { eje: 'por_tipo', titulo: 'Por tipo' },
  { eje: 'por_distrito', titulo: 'Por distrito de descentralización' },
  { eje: 'por_proteccion_patrimonial', titulo: 'Patrimoniales por protección' },
  { eje: 'pendientes_por_campo', titulo: 'Casos con datos pendientes, por dato' },
  { eje: 'por_zona_inmobiliaria', titulo: 'Por zona inmobiliaria', max: 10 },
  { eje: 'por_vecinal', titulo: 'Por vecinal', max: 12 },
  { eje: 'bajas_por_motivo', titulo: 'Bajas por motivo' },
  { eje: 'expedientes_por_categoria', titulo: 'Expedientes por tipo' },
  { eje: 'aportes_por_estado', titulo: 'Reportes de vecinos por estado' },
];

/**
 * Estadísticas internas (pestaña aparte del panel, pedido del 06/10/2026). Cualquier rol: son conteos, sin
 * datos personales. A diferencia de las del mapa público, cuentan todos los estados; las bajas no suman en
 * los vigentes ni en los desgloses (§8.1c).
 */
export default function AdminEstadisticasPage() {
  const query = useQuery({
    queryKey: KEY_ESTADISTICAS,
    queryFn: fetchEstadisticas,
    staleTime: 1000 * 60,
  });
  const datos = query.data;

  return (
    <div className="admin-shell">
      <AdminHeader activeSection="estadisticas" />

      <main className="admin-main">
        <div className="stats-view">
          <div className="seccion-head">
            <h1 className="stats-titulo">Estadísticas</h1>
            <button type="button" className="btn-outline" disabled={query.isFetching} onClick={() => query.refetch()}>
              {query.isFetching ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>

          {query.isLoading && <div className="case-card case-card-estado">Cargando estadísticas…</div>}

          {query.error && (
            <div className="form-error banner-error">
              <span>No se pudieron cargar las estadísticas: {mensajeDeError(query.error)}</span>
              <button type="button" className="btn-outline" onClick={() => query.refetch()}>Reintentar</button>
            </div>
          )}

          {datos && (
            <>
              <Totales datos={datos} />
              <div className="stats-grid">
                {BLOQUES.map((b) => (
                  <BloqueBarras key={b.eje} datos={datos} {...b} />
                ))}
              </div>
              <p className="ficha-pie">Generado: {formatearFechaHora(datos.generado_en)} · Las bajas no suman en los vigentes ni en los desgloses.</p>
            </>
          )}
        </div>
      </main>

      <AdminFooter />
    </div>
  );
}

function Totales({ datos }: { datos: EstadisticasInternas }) {
  const t = datos.totales;
  const tarjetas: { etiqueta: string; valor: string; ayuda?: string; alerta?: boolean }[] = [
    { etiqueta: 'Relevamientos vigentes', valor: String(t.vigentes), ayuda: `${t.bajas} dados de baja aparte` },
    { etiqueta: 'Confirmados', valor: cantidadSobre(t.confirmadas, t.vigentes) },
    { etiqueta: 'Patrimoniales', valor: cantidadSobre(t.patrimoniales, t.vigentes) },
    { etiqueta: 'Con datos pendientes', valor: cantidadSobre(t.con_pendientes, t.vigentes), alerta: t.con_pendientes > 0 },
    { etiqueta: 'Titularidad a revisar', valor: cantidadSobre(t.titularidad_a_revisar, t.vigentes), ayuda: 'No suma 100% o falta asignar padrón/partida', alerta: t.titularidad_a_revisar > 0 },
    { etiqueta: 'Con expediente', valor: cantidadSobre(t.con_expediente, t.vigentes) },
    { etiqueta: 'Con fotos', valor: cantidadSobre(t.con_fotos, t.vigentes) },
    { etiqueta: 'Ubicación verificada', valor: cantidadSobre(t.pin_verificado, t.vigentes), ayuda: t.sin_coordenada > 0 ? `${t.sin_coordenada} sin coordenada` : undefined },
    { etiqueta: 'Altas en los últimos 30 días', valor: String(t.altas_ultimos_30_dias) },
    { etiqueta: 'Reportes sin revisar', valor: String(t.aportes_sin_revisar), alerta: t.aportes_sin_revisar > 0 },
  ];
  return (
    <div className="stats-totales">
      {tarjetas.map((c) => (
        <div key={c.etiqueta} className={`stats-total${c.alerta ? ' stats-total--alerta' : ''}`}>
          <span className="stats-total-valor">{c.valor}</span>
          <span className="stats-total-etiqueta">{c.etiqueta}</span>
          {c.ayuda && <span className="stats-total-ayuda">{c.ayuda}</span>}
        </div>
      ))}
    </div>
  );
}

function BloqueBarras({ datos, eje, titulo, max }: { datos: EstadisticasInternas; eje: EjeEstadistica; titulo: string; max?: number }) {
  const barras = barrasDe(eje, datos[eje] ?? [], max);
  return (
    <section className="case-card">
      <h2 className="card-heading">{titulo}</h2>
      {barras.length === 0 ? (
        <p className="nota-campo">Sin datos.</p>
      ) : (
        <ul className="stats-barras">
          {barras.map((b) => (
            <li key={b.clave} className="stats-barra">
              <span className="stats-barra-etiqueta" title={b.etiqueta}>{b.etiqueta}</span>
              <span className="stats-barra-pista" aria-hidden="true">
                <span className="stats-barra-relleno" style={{ width: `${b.ancho}%` }} />
              </span>
              <span className="stats-barra-cantidad">
                {b.cantidad} <span className="stats-barra-pct">{b.porcentaje}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
