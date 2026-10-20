'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { useQuery } from '@tanstack/react-query';
import {
  campoPendienteLabel,
  estadoInfo,
  fetchDenunciasDeCarie,
  fetchVisitasCarie,
  formatearFechaHora,
  formatearM2,
  mensajeDeError,
  motivoBajaLabel,
  pendientesDetalle,
  type CampoPendiente,
  type CrearEditarProyectoDto,
  type FichaCompleta,
  type MarcarDatoPendienteDto,
  type ProyectoCatalogo,
} from '@/lib/api-admin';
import { AdminDatoPendienteRow } from './AdminDatoPendienteRow';
import { AdminDeudasPanel } from './AdminDeudasPanel';
import { AdminDenunciasCarie } from './AdminDenunciasCarie';
import { AdminExpedientesPanel } from './AdminExpedientesPanel';
import { AdminFotosPanel } from './AdminFotosPanel';
import { AdminVisitasPanel } from './AdminVisitasPanel';
import { AdminTitularidadPanel, type AccionesTitularidad } from './AdminTitularidadPanel';
import { TABS_FICHA, keyDenunciasCarie, keyVisitasCarie, type TabFicha } from '@/lib/admin-nav';
import { armarCronologia } from '@/lib/cronologia';
import { colorTipo, TOKENS, tipoVisual } from '@/lib/admin-tokens';
import { formatearNroCaso, lineaUbicacion, urlUbicacion } from '@/lib/ficha-vista';
import { FUENTE_SATELITE, agregarCapaSatelite, mostrarSatelite } from '@/lib/mapa-base';
import { AdminMapaBaseToggle } from './AdminMapaBaseToggle';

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
  /** "+" de un dato pendiente: el padre decide si abre la edición enfocada o cambia a Titularidad. */
  onCompletarDato: (campo: CampoPendiente) => void;
  /** Abre "Agregar titular" al montar la pestaña Titularidad (viene del "+" de titulares). */
  agregarTitularAlAbrir: boolean;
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

const TIPO_LABELS: Record<string, string> = { carie: 'Carie urbana', vacancia: 'Vacancia' };

const PATRIMONIO_LABEL: Record<string, string> = {
  ninguno: 'No catalogado',
  parcial: 'Protección parcial',
  cautelar: 'Protección cautelar',
  integral: 'Protección integral',
  monumento: 'Monumento',
};

const GEO_FUENTE_LABEL: Record<string, string> = { tablero: 'Tablero (importación)', manual: 'Manual (panel)', direccion: 'Geocodificado por dirección' };

const TITULO_TAB: Record<TabFicha, string> = {
  datos: 'Datos del lote',
  titularidad: 'Titularidad',
  deudas: 'Deudas',
  expedientes: 'Expedientes',
  visitas: 'Visitas',
  fotos: 'Fotos',
};

/** Nombres cortos para la fila de pestañas en mobile (en desktop se ven los de `TITULO_TAB`). */
const TITULO_TAB_CORTO: Record<TabFicha, string> = {
  datos: 'Lote',
  titularidad: 'Titularidad',
  deudas: 'Deudas',
  expedientes: 'Expedientes',
  visitas: 'Visitas',
  fotos: 'Fotos',
};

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
  onCompletarDato,
  agregarTitularAlAbrir,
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
  const tabsRef = useRef<HTMLDivElement>(null);
  const [tabsAlFinal, setTabsAlFinal] = useState(false);
  const mapInstance = useRef<maplibregl.Map | null>(null);
  const [campoAbierto, setCampoAbierto] = useState<{ campo: CampoPendiente; accion: 'no_aplica' | 'inexistente' } | null>(null);
  const [satelite, setSatelite] = useState(false);
  const sateliteRef = useRef(satelite);

  useEffect(() => {
    sateliteRef.current = satelite;
    const map = mapInstance.current;
    if (!map) return;
    if (map.isStyleLoaded()) mostrarSatelite(map, satelite);
    else map.once('load', () => mostrarSatelite(map, satelite));
  }, [satelite]);

  // En mobile las pestañas van en una fila con scroll: la activa se desplaza a la vista y el desvanecido del borde
  // derecho avisa que hay más (se apaga al llegar al final).
  const hayFicha = ficha != null;
  useEffect(() => {
    const fila = tabsRef.current;
    if (!fila) return;
    const activa = fila.querySelector<HTMLElement>('.ficha-tab.active');
    if (activa) {
      const izq = activa.offsetLeft - (fila.clientWidth - activa.offsetWidth) / 2;
      fila.scrollTo({ left: Math.max(0, izq), behavior: 'smooth' });
    }
    const medir = () => setTabsAlFinal(fila.scrollLeft + fila.clientWidth >= fila.scrollWidth - 2);
    medir();
    fila.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      fila.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
    };
  }, [activeTab, hayFicha]);

  const nro = ficha?.nro_relevamiento ?? resumen?.nro_relevamiento;
  const tipo = ficha?.tipo || resumen?.tipo || 'carie';
  const estado = estadoInfo(ficha?.estado_registro);
  const isPatrimonio = Boolean(ficha?.patrimonio);
  const tipoPin = tipoVisual(tipo);
  const direccion = ficha?.direccion || resumen?.direccion || null;
  const titulo = direccion || ficha?.nombre || resumen?.nombre || 'Sin dirección registrada';
  const distrito = ficha?.distrito ?? resumen?.distrito ?? null;

  const lat = ficha?.lat ?? null;
  const lng = ficha?.lng ?? null;
  // El mapa solo vive en "Datos del lote": al cambiar de pestaña se desmonta y se vuelve a crear.
  const mostrarMapa = ficha != null && activeTab === 'datos' && lat != null && lng != null;

  useEffect(() => {
    if (!mostrarMapa || !miniMapRef.current || lat == null || lng == null) return;

    const map = new maplibregl.Map({
      container: miniMapRef.current,
      style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      center: [lng, lat],
      zoom: 16.2, // a este zoom el estilo ya rotula las calles
      interactive: false,
      attributionControl: false,
    });
    mapInstance.current = map;

    map.on('load', () => {
      map.addSource('pin', {
        type: 'geojson',
        data: { type: 'Feature', geometry: { type: 'Point', coordinates: [lng, lat] }, properties: {} },
      });
      if (FUENTE_SATELITE) {
        agregarCapaSatelite(map, FUENTE_SATELITE, 'pin-pulse');
        mostrarSatelite(map, sateliteRef.current);
      }
      const colorPin = colorTipo(tipoPin);
      map.addLayer({ id: 'pin-pulse', type: 'circle', source: 'pin', paint: { 'circle-radius': 14, 'circle-color': colorPin, 'circle-opacity': 0.15 } });
      map.addLayer({ id: 'pin-halo', type: 'circle', source: 'pin', paint: { 'circle-radius': 8, 'circle-color': TOKENS['--surface'], 'circle-stroke-width': 1.5, 'circle-stroke-color': TOKENS['--border'] } });
      // Patrimonial: aro del color de patrimonio alrededor del punto, que conserva el color de su tipo.
      map.addLayer({
        id: 'pin-dot',
        type: 'circle',
        source: 'pin',
        paint: {
          'circle-radius': 5,
          'circle-color': colorPin,
          ...(isPatrimonio && { 'circle-stroke-width': 2, 'circle-stroke-color': colorTipo('patrimonio') }),
        },
      });
    });

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, [mostrarMapa, lat, lng, tipoPin, isPatrimonio]);

  // La cronología suma visitas y denuncias a los cambios de estado. Son las mismas consultas (y la misma
  // caché) que usan los paneles de visitas y de denuncias: se piden una sola vez. Lo leen todos los roles.
  const fichaId = ficha?.id ?? null;
  const visitasQ = useQuery({
    queryKey: keyVisitasCarie(fichaId ?? 0),
    queryFn: () => fetchVisitasCarie(fichaId!),
    enabled: fichaId != null,
  });
  const denunciasQ = useQuery({
    queryKey: keyDenunciasCarie(fichaId ?? 0),
    queryFn: () => fetchDenunciasDeCarie(fichaId!),
    enabled: fichaId != null,
  });
  const eventos = useMemo(
    () =>
      armarCronologia({
        historial: ficha?.historial_estados ?? [],
        proyectos: ficha?.proyectos ?? [],
        visitas: visitasQ.data,
        denuncias: denunciasQ.data?.items,
      }),
    [ficha?.historial_estados, ficha?.proyectos, visitasQ.data, denunciasQ.data],
  );
  const cronologiaIncompleta = visitasQ.isError || denunciasQ.isError;

  const pendientes = ficha?.datos_pendientes.filter((d) => d.estado === 'pendiente') ?? [];
  const detallePendientes = pendientesDetalle(pendientes.map((p) => p.campo));
  const marcados = ficha?.datos_pendientes.filter((d) => d.estado !== 'pendiente') ?? [];
  const tieneTitulares = ficha ? 'titulares' in ficha : false;

  // Titulares solo para admin/tecnico: un "+" que lleve a una pestaña vacía para `lectura` no sirve.
  const completable = (campo: CampoPendiente) => (puedeEscribir && (campo !== 'titulares' || tieneTitulares) ? () => onCompletarDato(campo) : undefined);

  const dato = (label: string, valor: React.ReactNode, clases = '') => (
    <div className="data-pair">
      <span className="data-label">{label}</span>
      <span className={`data-value ${clases}`.trim()}>{valor}</span>
    </div>
  );

  return (
    <div className="case-view">
      <div className="case-nav-bar">
        <button type="button" onClick={onBack} className="back-link">
          ← Volver al listado
        </button>
      </div>

      {/* Carátula del caso */}
      <header className="caratula">
        <div className="caratula-main">
          <p className="caratula-relevamiento">
            Relevamiento <span className="caratula-relevamiento-nro">{formatearNroCaso(nro)}</span>
          </p>
          <h1 className="caratula-title">{titulo}</h1>
          <p className="caratula-sub" title="Tipo · vecinal y distrito de descentralización">
            {lineaUbicacion({
              tipo: TIPO_LABELS[tipo] ?? tipo,
              patrimonio: isPatrimonio ? PATRIMONIO_LABEL[ficha!.patrimonio_tipo] ?? ficha!.patrimonio_tipo : null,
              vecinal: ficha?.vecinal,
              distrito,
            })}
          </p>
          {ficha?.nombre && ficha.nombre !== titulo && <p className="case-subnote">{ficha.nombre}</p>}
          {/* Otros domicilios del caso (§8.4): un caso puede ocupar varios números o dar a dos calles. */}
          {ficha && ficha.direcciones_adicionales?.length > 0 && (
            <p className="case-subnote">También: {ficha.direcciones_adicionales.join(' · ')}</p>
          )}
          {ficha && (
            <div className="caratula-pills">
              <span className="pill">
                {estado.label}
                {ficha.estado_registro === 'eliminada' && ficha.motivo_baja ? ` · ${motivoBajaLabel(ficha.motivo_baja)}` : ''}
              </span>
              {pendientes.length > 0 && (
                <span className="pill pill-warn" title={detallePendientes.tooltip ?? undefined}>{detallePendientes.texto}</span>
              )}
            </div>
          )}
        </div>
        {puedeEscribir && ficha && (
          <div className="case-actions">
            <button type="button" onClick={onCambiarEstado} className="btn-outline">
              Cambiar estado
            </button>
            <button type="button" onClick={onEdit} className="btn-main">
              Editar
            </button>
          </div>
        )}
      </header>

      {isLoading && <div className="case-card case-card-estado">Cargando ficha completa…</div>}

      {!isLoading && !!error && (
        <div className="case-card case-card-error">
          <span className="texto-error">No se pudo cargar la ficha: {mensajeDeError(error)}</span>
          <div>
            <button type="button" className="btn-outline" onClick={onReintentar}>Reintentar</button>
          </div>
        </div>
      )}

      {ficha && (
        <>
          <div className={`ficha-tabs-caja${tabsAlFinal ? ' ficha-tabs-caja--fin' : ''}`}>
          <div className="ficha-tabs" ref={tabsRef}>
            {/* Deudas es auditado y `lectura` recibe 403: esa pestaña no se ofrece. */}
            {TABS_FICHA.filter((tab) => tab !== 'deudas' || puedeEscribir).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`ficha-tab ${activeTab === tab ? 'active' : ''}`}
                onClick={() => onTabChange(tab)}
              >
                <span className="ficha-tab-largo">{TITULO_TAB[tab]}</span>
                <span className="ficha-tab-corto">{TITULO_TAB_CORTO[tab]}</span>
              </button>
            ))}
          </div>
          </div>

          {activeTab === 'datos' && (
            <div className="case-grid">
              {/* Izquierda: los datos del lote, en bloques */}
              <div className="case-col">
                <section className="case-card">
                  <h2 className="card-heading">Catastro</h2>
                  <div className="data-pairs">
                    {dato('Padrones municipales', ficha.padrones.length ? ficha.padrones.join(', ') : '—', 'data-mono')}
                    {dato('Partidas provinciales', ficha.partidas.length ? ficha.partidas.join(', ') : '—', 'data-mono data-break')}
                    {dato('Manzana', ficha.manzana ?? '—')}
                  </div>
                </section>

                <section className="case-card">
                  <h2 className="card-heading">Terreno</h2>
                  <div className="data-pairs">
                    {dato('Superficie del terreno', formatearM2(ficha.superficie_terreno_m2))}
                    {dato('Superficie construida', formatearM2(ficha.sup_construida_m2))}
                    {dato('Año de plano de construcción', ficha.plano_registrado_anio ?? '—')}
                  </div>
                </section>

                <section className="case-card">
                  <h2 className="card-heading">Normativa</h2>
                  <div className="data-pairs">
                    {dato('Zonificación (ROU)', ficha.rou ?? '—')}
                    {dato('Zona inmobiliaria', ficha.zona_inmobiliaria ?? '—')}
                  </div>
                  <p className="nota-campo">
                    {ficha.territorio_manual
                      ? 'Distrito, vecinal, zona y zonificación corregidos a mano: mover el pin no los recalcula.'
                      : 'Se calcula según la ubicación.'}
                  </p>
                </section>

                <section className="case-card">
                  <h2 className="card-heading">Descripción</h2>
                  <p className="data-value data-value-texto">{ficha.descripcion || 'Sin descripción cargada.'}</p>
                </section>

                <AdminDenunciasCarie relevamientoId={ficha.id} puedeVerContacto={puedeEscribir} />
              </div>

              {/* Derecha: ubicación y datos pendientes */}
              <div className="case-col">
                <section className="case-card">
                  <h2 className="card-heading">Ubicación</h2>
                  {mostrarMapa ? (
                    <>
                      <div className="minimap-frame">
                        <div ref={miniMapRef} className="minimap-fill" />
                        <AdminMapaBaseToggle activo={satelite} onChange={setSatelite} />
                      </div>
                      <div className="coords-row coords-row-between">
                        <span>
                          {lat!.toFixed(5)}, {lng!.toFixed(5)}
                        </span>
                        <a className="link-accion" href={urlUbicacion(lat!, lng!)} target="_blank" rel="noopener noreferrer">
                          Abrir
                        </a>
                      </div>
                      <p className="nota-campo">
                        {GEO_FUENTE_LABEL[ficha.geo_fuente] ?? ficha.geo_fuente} · {ficha.geo_verificado ? 'verificada' : 'sin verificar'}
                      </p>
                    </>
                  ) : (
                    <div className="minimap-frame">
                      <div className="minimap-vacio">Sin coordenadas registradas</div>
                    </div>
                  )}
                </section>

                <section className="case-card">
                  <h2 className="card-heading">Datos pendientes</h2>
                  {pendientes.length === 0 ? (
                    <p className="nota-campo">No faltan datos.</p>
                  ) : (
                    <div className="subseccion subseccion-plana">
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
                          onCompletar={completable(p.campo)}
                          onMarcar={(campo, dto) => onMarcarDato(ficha.id, campo, dto)}
                        />
                      ))}
                    </div>
                  )}
                </section>

                {marcados.length > 0 && (
                  <section className="case-card">
                    <h2 className="card-heading">Datos marcados</h2>
                    <div className="subseccion subseccion-plana">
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
                  </section>
                )}
              </div>
            </div>
          )}

          {activeTab === 'titularidad' &&
            // La UI de titulares es solo para admin/tecnico; `lectura` ni siquiera recibe las claves (§8.3).
            (tieneTitulares && puedeEscribir && ficha.titulares && ficha.contactos ? (
              <AdminTitularidadPanel
                abrirAgregarAlMontar={agregarTitularAlAbrir}
                titulares={ficha.titulares}
                contactos={ficha.contactos}
                calidad={ficha.titularidad_calidad}
                padrones={ficha.padrones}
                partidas={ficha.partidas}
                acciones={titularidad}
              />
            ) : (
              <div className="case-card">
                <span className="card-heading">Titularidad</span>
                <div className="tit-empty">Tu rol no accede a los datos de titulares y contactos.</div>
              </div>
            ))}

          {activeTab === 'deudas' && puedeEscribir && <AdminDeudasPanel relevamientoId={ficha.id} padrones={ficha.padrones} partidas={ficha.partidas} />}

          {activeTab === 'visitas' && <AdminVisitasPanel relevamientoId={ficha.id} puedeEscribir={puedeEscribir} />}

          {activeTab === 'fotos' && <AdminFotosPanel relevamientoId={ficha.id} puedeEscribir={puedeEscribir} estadoRegistro={ficha.estado_registro} />}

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

          {/* Todo lo que pasó con el caso, lo más reciente primero: cambios de estado, visitas, expedientes y denuncias */}
          <section className="case-card">
            <h2 className="card-heading">Cronología de actuaciones</h2>
            <div className="timeline-list">
              {eventos.length === 0 && <div className="timeline-vacio">Sin movimientos registrados.</div>}
              {eventos.map((e) => (
                <div key={e.clave} className="timeline-item">
                  <span className="timeline-bullet">●</span>
                  <div>
                    <strong>{e.fechaTexto}</strong>
                    {' — '}
                    <span className="timeline-estado">{e.titulo}</span>
                    {e.detalle ? ` · ${e.detalle}` : ''}
                    {e.usuario && <span className="timeline-usuario"> · {e.usuario}</span>}
                  </div>
                </div>
              ))}
            </div>
            {cronologiaIncompleta && (
              <p className="nota-campo">No se pudieron cargar las visitas o los aportes: la cronología puede estar incompleta.</p>
            )}
          </section>

          <p className="ficha-pie">
            Alta en el sistema: {formatearFechaHora(ficha.creado_en)} · Actualizado: {formatearFechaHora(ficha.actualizado_en)} · ID interno: {ficha.id}
          </p>
        </>
      )}
    </div>
  );
}
