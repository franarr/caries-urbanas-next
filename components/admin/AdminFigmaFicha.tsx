'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  estadoInfo,
  formatearFechaDate,
  formatearFechaHora,
  formatearM2,
  formatearPorcentaje,
  mensajeDeError,
  motivoBajaLabel,
  type CampoPendiente,
  type Contacto,
  type FichaCompleta,
  type MarcarDatoPendienteDto,
  type Titular,
} from '@/lib/api-admin';
import { AdminDatoPendienteRow } from './AdminDatoPendienteRow';

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

interface AdminFigmaFichaProps {
  /** Resumen mínimo para pintar el encabezado mientras carga la ficha. */
  resumen?: { id: number; nro_relevamiento: number; tipo: string; direccion: string | null; nombre: string | null; distrito: string | null };
  ficha: FichaCompleta | undefined;
  isLoading: boolean;
  error: unknown;
  puedeEscribir: boolean;
  onBack: () => void;
  onEdit: () => void;
  onCambiarEstado: () => void;
  onReintentar: () => void;
  onMarcarDato: (id: number, campo: CampoPendiente, dto: MarcarDatoPendienteDto) => Promise<unknown>;
}

const TIPO_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  carie: { label: 'Carie urbana', color: '#B5451B', bg: 'rgba(181,69,27,0.08)' },
  vacancia: { label: 'Vacancia', color: '#4b5563', bg: '#f3f4f6' },
};

const FUENTE_LABEL: Record<string, string> = {
  provincial_scit: 'Registro provincial (SCIT)',
  municipal: 'Registro municipal',
  relevamiento_propio: 'Relevamiento propio',
  vecino: 'Aporte vecinal',
  otro: 'Otra fuente',
};

const ROL_TITULAR_LABEL: Record<string, string> = {
  titular: 'Titular',
  condomino: 'Condómino',
  sucesion: 'Sucesión',
  otro: 'Otro',
};

const TIPO_TITULAR_LABEL: Record<string, string> = { fisica: 'Persona física', juridica: 'Persona jurídica', estatal: 'Estatal' };

const PATRIMONIO_LABEL: Record<string, string> = {
  ninguno: 'No catalogado',
  parcial: 'Protección parcial',
  cautelar: 'Protección cautelar',
  integral: 'Protección integral',
  monumento: 'Monumento',
};

const GEO_FUENTE_LABEL: Record<string, string> = { tablero: 'Tablero (importación)', manual: 'Manual (panel)', direccion: 'Geocodificado por dirección' };

const CAMPO_PENDIENTE_LABEL: Record<string, string> = {
  partida: 'Partida inmobiliaria',
  padron: 'Padrón municipal',
  titulares: 'Titulares',
  direccion: 'Dirección',
};

function formatCampoPendiente(campo: string): string {
  const legible = campo.replace(/_/g, ' ');
  return legible.charAt(0).toUpperCase() + legible.slice(1);
}

const pill = (bg: string, color: string): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  padding: '3px 10px',
  borderRadius: '100px',
  background: bg,
  color,
  fontSize: '11px',
  fontWeight: 700,
  whiteSpace: 'nowrap',
});

function agruparPorFuente(titulares: Titular[]): { fuente: string; titulares: Titular[] }[] {
  // Ya vienen ordenados por precedencia de fuente; se respeta el orden de llegada.
  const grupos: { fuente: string; titulares: Titular[] }[] = [];
  for (const t of titulares) {
    const g = grupos.find((x) => x.fuente === t.fuente);
    if (g) g.titulares.push(t);
    else grupos.push({ fuente: t.fuente, titulares: [t] });
  }
  return grupos;
}

function ContactoItem({ c }: { c: Contacto }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border-subtle)', fontSize: '12.5px' }}>
      <div>
        <div style={{ fontWeight: 600 }}>{c.nombre}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {c.vinculo}{c.nota ? ` · ${c.nota}` : ''}
        </div>
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, textAlign: 'right' }}>
        <div style={{ fontSize: 10, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{c.tipo}</div>
        {c.valor}
      </div>
    </div>
  );
}

export function AdminFigmaFicha({
  resumen,
  ficha,
  isLoading,
  error,
  puedeEscribir,
  onBack,
  onEdit,
  onCambiarEstado,
  onReintentar,
  onMarcarDato,
}: AdminFigmaFichaProps) {
  const miniMapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<maplibregl.Map | null>(null);
  const [activeTab, setActiveTab] = useState<'datos' | 'titulares' | 'expedientes'>('datos');
  const [campoAbierto, setCampoAbierto] = useState<{ campo: CampoPendiente; accion: 'no_aplica' | 'inexistente' } | null>(null);

  const nro = ficha?.nro_relevamiento ?? resumen?.nro_relevamiento;
  const formattedId = nro != null ? `#${String(nro).padStart(4, '0')}` : '#0000';

  const tipo = ficha?.tipo || resumen?.tipo || 'carie';
  const tipoInfo = TIPO_LABELS[tipo] || TIPO_LABELS.carie;
  const estado = estadoInfo(ficha?.estado_registro);
  const isPatrimonio = Boolean(ficha?.patrimonio);

  const lat = ficha?.lat ?? null;
  const lng = ficha?.lng ?? null;

  // Mini-mapa
  useEffect(() => {
    if (!miniMapRef.current || lat == null || lng == null) return;
    if (mapInstance.current) {
      mapInstance.current.remove();
      mapInstance.current = null;
    }

    const map = new maplibregl.Map({
      container: miniMapRef.current,
      style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      center: [lng, lat],
      zoom: 15.8,
      interactive: false,
      attributionControl: false,
    });
    mapInstance.current = map;

    map.on('load', () => {
      map.addSource('pin', {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: {} },
      });
      map.addLayer({ id: 'pin-pulse', type: 'circle', source: 'pin', paint: { 'circle-radius': 14, 'circle-color': '#B5451B', 'circle-opacity': 0.15 } });
      map.addLayer({ id: 'pin-halo', type: 'circle', source: 'pin', paint: { 'circle-radius': 8, 'circle-color': '#ffffff', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#d1d5db' } });
      map.addLayer({ id: 'pin-dot', type: 'circle', source: 'pin', paint: { 'circle-radius': 5, 'circle-color': '#B5451B' } });
    });

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, [lat, lng]);

  const pendientes = ficha?.datos_pendientes.filter((d) => d.estado === 'pendiente') ?? [];
  const marcados = ficha?.datos_pendientes.filter((d) => d.estado !== 'pendiente') ?? [];
  const tieneTitulares = ficha ? 'titulares' in ficha : false;
  const grupos = ficha?.titulares ? agruparPorFuente(ficha.titulares) : [];
  const calidadPor = (fuente: string) => ficha?.titularidad_calidad?.find((c) => c.fuente === fuente);

  return (
    <div className="case-view">
      {/* Navegación y acciones */}
      <div className="case-nav-bar">
        <button type="button" onClick={onBack} className="back-link">
          ← Volver al listado
        </button>
        {puedeEscribir && ficha && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={onCambiarEstado} className="btn-outline" style={{ fontSize: '12px', height: '30px', padding: '0 12px' }}>
              Cambiar estado
            </button>
            <button type="button" onClick={onEdit} className="btn-black" style={{ fontSize: '12px', height: '30px', padding: '0 12px' }}>
              Editar
            </button>
          </div>
        )}
      </div>

      {/* Encabezado del caso */}
      <div className="case-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '4px' }}>
            <h1 className="case-title">Caso {formattedId}</h1>
            <span style={pill(tipoInfo.bg, tipoInfo.color)}>{tipoInfo.label}</span>
            {ficha && (
              <span style={pill(`${estado.color}1a`, estado.color)}>
                {estado.label}{ficha.estado_registro === 'eliminada' && ficha.motivo_baja ? ` · ${motivoBajaLabel(ficha.motivo_baja)}` : ''}
              </span>
            )}
            {isPatrimonio && (
              <span style={pill('rgba(217,119,6,0.1)', '#d97706')}>
                Patrimonio · {PATRIMONIO_LABEL[ficha!.patrimonio_tipo] ?? ficha!.patrimonio_tipo}
              </span>
            )}
          </div>
          <p className="case-sub">
            {ficha?.direccion || ficha?.nombre || resumen?.direccion || resumen?.nombre || 'Sin dirección registrada'}
            {' — '}
            {ficha?.distrito || resumen?.distrito ? `Dist. ${ficha?.distrito ?? resumen?.distrito}` : 'Sin distrito'}
            {ficha?.vecinal ? ` · ${ficha.vecinal}` : ''}, Santa Fe
          </p>
          {ficha?.nombre && ficha.direccion && ficha.nombre !== ficha.direccion && (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{ficha.nombre}</p>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', background: '#f5f4f2', padding: '4px 8px', borderRadius: '4px' }}>
            Actualizado {formatearFechaHora(ficha?.actualizado_en)}
          </span>
          {pendientes.length > 0 && (
            <span style={{ fontSize: '11px', color: '#b45309', background: '#fffbeb', padding: '4px 8px', borderRadius: '4px', border: '1px solid #fde68a' }}>
              {pendientes.length === 1 ? 'Falta 1 dato' : `Faltan ${pendientes.length} datos`}
            </span>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="case-card" style={{ alignItems: 'center', padding: 32, color: 'var(--text-muted)', fontSize: 12.5 }}>
          Cargando ficha completa…
        </div>
      )}

      {!isLoading && !!error && (
        <div className="case-card" style={{ borderColor: '#fecaca', background: '#fef2f2' }}>
          <span style={{ color: '#b91c1c', fontSize: 12.5, fontWeight: 600 }}>No se pudo cargar la ficha: {mensajeDeError(error)}</span>
          <div>
            <button type="button" className="btn-outline" onClick={onReintentar}>Reintentar</button>
          </div>
        </div>
      )}

      {ficha && (
        <>
          {/* Tabs de navegación */}
          <div className="ficha-tabs">
            {(['datos', 'titulares', 'expedientes'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`ficha-tab ${activeTab === tab ? 'active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab === 'datos' ? 'Datos del lote' : tab === 'titulares' ? 'Titularidad' : `Expedientes (${ficha.proyectos.length})`}
              </button>
            ))}
          </div>

          <div className="case-grid">
            {/* Columna Izquierda — cambia según tab */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {activeTab === 'datos' && (
                <div className="case-card">
                  <span className="card-heading">Datos catastrales del inmueble</span>
                  <div className="data-pairs">
                    <div className="data-pair">
                      <span className="data-label">Superficie del terreno</span>
                      <span className="data-value">{formatearM2(ficha.superficie_terreno_m2)}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Superficie construida</span>
                      <span className="data-value">{formatearM2(ficha.sup_construida_m2)}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Año de plano registrado</span>
                      <span className="data-value">{ficha.plano_registrado_anio ?? '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Zonificación (ROU)</span>
                      <span className="data-value">{ficha.rou ?? '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Zona inmobiliaria</span>
                      <span className="data-value">{ficha.zona_inmobiliaria ?? '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Manzana</span>
                      <span className="data-value">{ficha.manzana ?? '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Padrones municipales</span>
                      <span className="data-value" style={{ fontFamily: 'var(--font-mono)' }}>{ficha.padrones.length ? ficha.padrones.join(', ') : '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Partidas provinciales</span>
                      <span className="data-value" style={{ fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>{ficha.partidas.length ? ficha.partidas.join(', ') : '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Distrito / vecinal</span>
                      <span className="data-value">{ficha.distrito ?? '—'}{ficha.vecinal ? ` · ${ficha.vecinal}` : ''}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Georreferenciación</span>
                      <span className="data-value">
                        {GEO_FUENTE_LABEL[ficha.geo_fuente] ?? ficha.geo_fuente}
                        <span style={{ marginLeft: 6, fontSize: 10.5, color: ficha.geo_verificado ? '#15803d' : '#b45309' }}>
                          {ficha.geo_verificado ? '✓ verificado' : 'sin verificar'}
                        </span>
                      </span>
                    </div>
                    <div className="data-pair" style={{ gridColumn: '1 / -1' }}>
                      <span className="data-label">Descripción</span>
                      <span className="data-value" style={{ fontWeight: 500, color: 'var(--text-secondary)', fontSize: '12.5px', whiteSpace: 'pre-wrap' }}>
                        {ficha.descripcion || 'Sin descripción cargada.'}
                      </span>
                    </div>
                  </div>

                  {pendientes.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
                      <span className="card-heading" style={{ border: 'none', padding: 0 }}>Datos pendientes</span>
                      {pendientes.map((p) => (
                        <AdminDatoPendienteRow
                          key={p.campo}
                          campo={p.campo}
                          dato={p}
                          label={CAMPO_PENDIENTE_LABEL[p.campo] ?? formatCampoPendiente(p.campo)}
                          puedeEscribir={puedeEscribir}
                          accionAbierta={campoAbierto?.campo === p.campo ? campoAbierto.accion : null}
                          onAbrir={(accion) => setCampoAbierto({ campo: p.campo, accion })}
                          onCerrar={() => setCampoAbierto(null)}
                          onMarcar={(campo, dto) => onMarcarDato(ficha.id, campo, dto)}
                        />
                      ))}
                    </div>
                  )}

                  {marcados.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16 }}>
                      <span className="card-heading" style={{ border: 'none', padding: 0 }}>Datos marcados</span>
                      {marcados.map((p) => (
                        <AdminDatoPendienteRow
                          key={p.campo}
                          campo={p.campo}
                          dato={p}
                          label={CAMPO_PENDIENTE_LABEL[p.campo] ?? formatCampoPendiente(p.campo)}
                          puedeEscribir={puedeEscribir}
                          onMarcar={(campo, dto) => onMarcarDato(ficha.id, campo, dto)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'titulares' && (
                <div className="case-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span className="card-heading" style={{ border: 'none', padding: 0 }}>Titularidad</span>
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Acceso auditado · Ley 25.326</span>
                  </div>

                  {!tieneTitulares && (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0' }}>
                      Tu rol no accede a los datos de titulares y contactos.
                    </div>
                  )}

                  {tieneTitulares && grupos.length === 0 && (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0' }}>
                      Sin titulares registrados para este inmueble.
                    </div>
                  )}

                  {grupos.map((g) => {
                    const calidad = calidadPor(g.fuente);
                    const revisar = calidad && (!calidad.suma_valida || !calidad.porcentajes_validos);
                    return (
                      <div key={g.fuente} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          <span>{FUENTE_LABEL[g.fuente] ?? g.fuente}</span>
                          {calidad && (
                            <span style={{ fontWeight: 600, textTransform: 'none', letterSpacing: 0, color: revisar ? '#b91c1c' : 'var(--text-muted)' }}>
                              {revisar ? '⚠ Revisar · ' : ''}suma {formatearPorcentaje(calidad.suma_porcentaje)}
                            </span>
                          )}
                        </div>
                        {g.titulares.map((t) => {
                          const fallecido = t.estado_supervivencia === 'fallecido';
                          const alerta = fallecido || !t.porcentaje_valido;
                          return (
                            <div
                              key={`${g.fuente}-${t.titular_id}`}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 12,
                                padding: '10px 12px',
                                background: alerta ? '#fff8f6' : '#f9fafb',
                                borderRadius: '6px',
                                border: `1px solid ${alerta ? 'rgba(181,69,27,0.2)' : '#f0f0f2'}`,
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600, fontSize: '12.5px', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                  {t.nombre}
                                  {fallecido && <span style={pill('rgba(181,69,27,0.12)', '#B5451B')}>Fallecido · sucesión</span>}
                                  {t.estado_supervivencia === 'desconocido' && <span style={pill('#f3f4f6', '#6b7280')}>Supervivencia desconocida</span>}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: 2 }}>
                                  {t.dni ? `DNI ${t.dni}` : t.cuit ? `CUIT ${t.cuit}` : 'Sin documento'}
                                  {t.dni && t.cuit ? ` · CUIT ${t.cuit}` : ''}
                                  {' · '}{ROL_TITULAR_LABEL[t.rol] ?? t.rol}
                                  {' · '}{TIPO_TITULAR_LABEL[t.tipo] ?? t.tipo}
                                </div>
                                {t.domicilio_fiscal && (
                                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Dom. fiscal: {t.domicilio_fiscal}</div>
                                )}
                              </div>
                              <div style={{ fontWeight: 700, fontSize: '13px', color: t.porcentaje_valido ? 'var(--text)' : '#b91c1c', flexShrink: 0 }}>
                                {formatearPorcentaje(t.porcentaje)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}

                  {tieneTitulares && (
                    <div style={{ marginTop: 6 }}>
                      <span className="card-heading" style={{ display: 'block' }}>Contactos ({ficha.contactos?.length ?? 0})</span>
                      {ficha.contactos && ficha.contactos.length > 0 ? (
                        ficha.contactos.map((c) => <ContactoItem key={c.id} c={c} />)
                      ) : (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', paddingTop: 8 }}>Sin contactos registrados.</div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'expedientes' && (
                <div className="case-card">
                  <span className="card-heading">Proyectos y expedientes</span>
                  {ficha.proyectos.length === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0' }}>
                      Sin expedientes asociados.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {ficha.proyectos.map((p) => (
                        <div key={p.id} style={{ padding: '10px 12px', background: '#f9fafb', borderRadius: 6, border: '1px solid #f0f0f2' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                            <span>{p.numero_expediente}</span>
                            <span>{p.numero_resolucion ? `Res. ${p.numero_resolucion}` : p.estado}</span>
                          </div>
                          <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>{p.titulo}</div>
                          {p.numero_resolucion && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.estado}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Cronología real: historial de estados */}
              <div className="case-card">
                <span className="card-heading">Cronología de actuaciones</span>
                <div className="timeline-list">
                  {ficha.historial_estados.length === 0 && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Sin movimientos registrados.</div>
                  )}
                  {[...ficha.historial_estados].reverse().map((h, i) => {
                    const e = estadoInfo(h.estado);
                    return (
                      <div key={i} className="timeline-item">
                        <span className="timeline-bullet" style={{ color: e.color }}>●</span>
                        <div>
                          <strong style={{ color: 'var(--text)' }}>{formatearFechaDate(h.fecha)}</strong>
                          {' — '}
                          <span style={{ fontWeight: 600, color: e.color }}>{e.label}</span>
                          {h.nota ? ` · ${h.nota}` : ''}
                          <span style={{ color: 'var(--text-muted)' }}> · {h.usuario}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Columna Derecha: Mapa */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="case-card">
                <span className="card-heading">Ubicación georreferenciada</span>
                <div style={{ width: '100%', height: '220px', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border)', background: '#f3f4f6' }}>
                  {lat != null && lng != null ? (
                    <div ref={miniMapRef} style={{ width: '100%', height: '100%' }} />
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', fontSize: '12px' }}>
                      Sin coordenadas registradas
                    </div>
                  )}
                </div>
                {lat != null && lng != null && (
                  <div style={{ display: 'flex', gap: '8px', fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    <span>Lat: {lat.toFixed(5)}</span>
                    <span>·</span>
                    <span>Lng: {lng.toFixed(5)}</span>
                  </div>
                )}
              </div>

              {/* Panel de resumen rápido */}
              <div className="case-card summary-panel">
                <span className="card-heading">Resumen del registro</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {[
                    { label: 'Tipo de inmueble', val: tipoInfo.label },
                    { label: 'Estado del registro', val: estado.label },
                    { label: 'Distrito', val: ficha.distrito ?? '—' },
                    { label: 'Vecinal', val: ficha.vecinal ?? '—' },
                    { label: 'Valor patrimonial', val: PATRIMONIO_LABEL[ficha.patrimonio_tipo] ?? ficha.patrimonio_tipo },
                    { label: 'Alta en el sistema', val: formatearFechaHora(ficha.creado_en) },
                    { label: 'ID interno', val: String(ficha.id) },
                  ].map((row, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, fontSize: '12px', padding: '5px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                      <span style={{ color: 'var(--text-muted)' }}>{row.label}</span>
                      <span style={{ fontWeight: 600, color: 'var(--text)', textAlign: 'right' }}>{row.val}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
