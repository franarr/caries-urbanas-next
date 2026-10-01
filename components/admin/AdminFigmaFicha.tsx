'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  campoPendienteLabel,
  estadoInfo,
  formatearFechaDate,
  formatearFechaHora,
  formatearM2,
  mensajeDeError,
  motivoBajaLabel,
  pendientesLabel,
  type CampoPendiente,
  type CrearEditarProyectoDto,
  type FichaCompleta,
  type MarcarDatoPendienteDto,
  type ProyectoCatalogo,
} from '@/lib/api-admin';
import { AdminDatoPendienteRow } from './AdminDatoPendienteRow';
import { AdminExpedientesPanel } from './AdminExpedientesPanel';
import { AdminTitularidadPanel, type AccionesTitularidad } from './AdminTitularidadPanel';
import { TABS_FICHA, type TabFicha } from '@/lib/admin-nav';

maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

interface AdminFigmaFichaProps {
  /** Resumen mínimo para pintar el encabezado mientras carga la ficha. */
  resumen?: { id: number; nro_relevamiento: number; tipo: string; direccion: string | null; nombre: string | null; distrito: string | null };
  ficha: FichaCompleta | undefined;
  isLoading: boolean;
  error: unknown;
  puedeEscribir: boolean;
  /** Pestaña activa: sale de `?tab=` en la URL. */
  tab: TabFicha;
  onTabChange: (tab: TabFicha) => void;
  onBack: () => void;
  onEdit: () => void;
  onCambiarEstado: () => void;
  onReintentar: () => void;
  onMarcarDato: (id: number, campo: CampoPendiente, dto: MarcarDatoPendienteDto) => Promise<unknown>;
  proyectosCatalogo: ProyectoCatalogo[] | undefined;
  onVincularProyecto: (proyectoId: number) => Promise<unknown>;
  onDesvincularProyecto: (proyectoId: number) => void;
  onCrearProyecto: (dto: CrearEditarProyectoDto) => Promise<unknown>;
  onEditarProyecto: (id: number, dto: CrearEditarProyectoDto) => Promise<unknown>;
  vinculandoProyecto: boolean;
  creandoProyecto: boolean;
  editandoProyecto: boolean;
  titularidad: AccionesTitularidad;
}

const TIPO_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  carie: { label: 'Carie urbana', color: '#B5451B', bg: 'rgba(181,69,27,0.08)' },
  vacancia: { label: 'Vacancia', color: '#4b5563', bg: '#f3f4f6' },
};

const PATRIMONIO_LABEL: Record<string, string> = {
  ninguno: 'No catalogado',
  parcial: 'Protección parcial',
  cautelar: 'Protección cautelar',
  integral: 'Protección integral',
  monumento: 'Monumento',
};

const GEO_FUENTE_LABEL: Record<string, string> = { tablero: 'Tablero (importación)', manual: 'Manual (panel)', direccion: 'Geocodificado por dirección' };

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

export function AdminFigmaFicha({
  resumen,
  ficha,
  isLoading,
  error,
  puedeEscribir,
  tab: activeTab,
  onTabChange,
  onBack,
  onEdit,
  onCambiarEstado,
  onReintentar,
  onMarcarDato,
  proyectosCatalogo,
  onVincularProyecto,
  onDesvincularProyecto,
  onCrearProyecto,
  onEditarProyecto,
  vinculandoProyecto,
  creandoProyecto,
  editandoProyecto,
  titularidad,
}: AdminFigmaFichaProps) {
  const miniMapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<maplibregl.Map | null>(null);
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
              {pendientesLabel(pendientes.length, { singular: 'dato', plural: 'datos' })}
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
            {TABS_FICHA.map((tab) => (
              <button
                key={tab}
                type="button"
                className={`ficha-tab ${activeTab === tab ? 'active' : ''}`}
                onClick={() => onTabChange(tab)}
              >
                {tab === 'datos' ? 'Datos del lote' : tab === 'titularidad' ? 'Titularidad' : `Expedientes (${ficha.proyectos.length})`}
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
                          label={campoPendienteLabel(p.campo)}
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
                          label={campoPendienteLabel(p.campo)}
                          puedeEscribir={puedeEscribir}
                          onMarcar={(campo, dto) => onMarcarDato(ficha.id, campo, dto)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'titularidad' && (
                // La UI de titulares es solo para admin/tecnico; `lectura` ni siquiera recibe las claves (§8.3).
                tieneTitulares && puedeEscribir && ficha.titulares && ficha.contactos ? (
                  <AdminTitularidadPanel
                    titulares={ficha.titulares}
                    contactos={ficha.contactos}
                    calidad={ficha.titularidad_calidad}
                    acciones={titularidad}
                  />
                ) : (
                  <div className="case-card">
                    <span className="card-heading">Titularidad</span>
                    <div className="tit-empty">Tu rol no accede a los datos de titulares y contactos.</div>
                  </div>
                )
              )}

              {activeTab === 'expedientes' && (
                <AdminExpedientesPanel
                  proyectos={ficha.proyectos}
                  catalogo={proyectosCatalogo}
                  puedeEscribir={puedeEscribir}
                  onVincular={onVincularProyecto}
                  onDesvincular={onDesvincularProyecto}
                  onCrear={onCrearProyecto}
                  onEditar={onEditarProyecto}
                  vinculando={vinculandoProyecto}
                  creando={creandoProyecto}
                  editando={editandoProyecto}
                />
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
