'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Catalogos, EditarRelevamientoDto, FichaCompleta } from '@/lib/api-admin';
import { dentroDeSantaFe } from '@/lib/api-admin';
import { MAX_DIRECCIONES_ADICIONALES, detectarCambiosRelevamiento, territorioInicial, validarChip, validarDirecciones } from '@/lib/relevamiento-form';
import { formatearNroCaso } from '@/lib/ficha-vista';
import { MAPBOX_TOKEN, direccionDelPunto, textoAyudaUbicacion } from '@/lib/geocodificacion';
import { AdminModalShell } from './AdminModalShell';
import { MapaSelectorPin, type Coordenada } from './MapaSelectorPin';
import { DireccionAutocomplete } from './DireccionAutocomplete';

/** Lo que el modal entrega al guardar. Solo lo que cambió respecto del inicial. */
export interface CrudResultado {
  tipo: string;
  campos: EditarRelevamientoDto;
  geo: Coordenada | null;
  /** Fuerza que el backend vuelva a derivar distrito, vecinal, zona y ROU del pin y apague `territorio_manual` (§8.6). Va con `geo`. */
  recalcularTerritorio: boolean;
}

/** Campo que recibe el foco al abrir la edición (viene del "+" de Datos pendientes). */
export type CampoFoco = 'direccion' | 'padrones' | 'partidas';

const ID_FOCO: Record<CampoFoco, string> = { direccion: 'crud-direccion', padrones: 'crud-padrones', partidas: 'crud-partidas' };

interface AdminCrudModalProps {
  mode: 'add' | 'edit';
  focoInicial?: CampoFoco;
  /** En edición, la ficha completa (trae descripcion y manzana). */
  initialData?: FichaCompleta;
  /** En el alta, el punto elegido en el mapa grande: el pin arranca ahí y se busca su dirección. */
  geoInicial?: Coordenada;
  catalogos?: Catalogos;
  guardando?: boolean;
  /** Mensaje de error del backend (ej. 400 de validación). No cierra el modal ni borra lo cargado. */
  saveError?: string | null;
  onClose: () => void;
  onSave: (r: CrudResultado) => void;
}

const TIPO_LABEL: Record<string, string> = { carie: 'Carie urbana', vacancia: 'Vacancia' };

const PATRIMONIO_TIPO_LABEL: Record<string, string> = {
  ninguno: 'No catalogado',
  parcial: 'Protección parcial',
  cautelar: 'Protección cautelar',
  integral: 'Protección integral',
  monumento: 'Monumento',
};

interface ChipListFieldProps {
  label: string;
  htmlId: string;
  values: string[];
  onChange: (next: string[]) => void;
  draft: string;
  onDraftChange: (v: string) => void;
  maxLen: number;
  placeholder: string;
  onInvalid: (msg: string) => void;
}

function ChipListField({ label, htmlId, values, onChange, draft, onDraftChange, maxLen, placeholder, onInvalid }: ChipListFieldProps) {
  const commit = () => {
    const r = validarChip(draft, values, maxLen, label);
    if (r.error) { onInvalid(r.error); return; }
    if (r.next) { onChange(r.next); onDraftChange(''); }
  };

  return (
    <div className="form-field">
      <label className="form-label" htmlFor={htmlId}>{label}</label>
      <div className="chip-list-input">
        {values.map((v) => (
          <span key={v} className="chip-item">
            <span>{v}</span>
            <button type="button" className="chip-remove-btn" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Quitar ${v}`}>×</button>
          </span>
        ))}
        <input
          id={htmlId}
          type="text"
          className="chip-input-field"
          placeholder={values.length === 0 ? placeholder : ''}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Backspace' && draft === '' && values.length > 0) {
              onChange(values.slice(0, -1));
            }
          }}
          onBlur={commit}
        />
      </div>
    </div>
  );
}

interface DireccionesAdicionalesFieldProps {
  values: string[];
  onChange: (next: string[]) => void;
}

/**
 * Otros domicilios del caso (§8.4): una carie puede ocupar varios números de la cuadra o dar a dos
 * calles. Un campo por domicilio (no chips: una dirección puede llevar comas). Los vacíos se descartan al guardar.
 */
function DireccionesAdicionalesField({ values, onChange }: DireccionesAdicionalesFieldProps) {
  const cambiar = (i: number, v: string) => onChange(values.map((x, j) => (j === i ? v : x)));
  const lleno = values.length >= MAX_DIRECCIONES_ADICIONALES;
  return (
    <div className="form-field">
      <span className="form-label" id="crud-dir-adicionales-label">Otros domicilios (opcional)</span>
      {values.map((v, i) => (
        <div key={i} className="dir-adicional-row">
          <input
            type="text"
            className="form-input"
            aria-labelledby="crud-dir-adicionales-label"
            placeholder="Ej: San Martín 1240"
            maxLength={300}
            value={v}
            onChange={(e) => cambiar(i, e.target.value)}
          />
          <button type="button" className="chip-remove-btn dir-adicional-quitar" onClick={() => onChange(values.filter((_, j) => j !== i))} aria-label={`Quitar el domicilio ${v || i + 1}`}>
            ×
          </button>
        </div>
      ))}
      <div>
        <button type="button" className="link-accion" disabled={lleno} onClick={() => onChange([...values, ''])}>
          + Agregar otro domicilio
        </button>
      </div>
      <p className="nota-campo">Para casos con más de un número o frente. También entran en la búsqueda del listado.</p>
    </div>
  );
}

/** Sección del formulario: título y campos. */
function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="form-seccion">
      <h3 className="form-seccion-titulo">{titulo}</h3>
      {children}
    </section>
  );
}

/** Alta: tipo, ubicación y dirección; el resto es opcional. Edición: todo agrupado, el tipo no se cambia. */
export function AdminCrudModal({ mode, focoInicial, initialData, geoInicial, catalogos, guardando = false, saveError = null, onClose, onSave }: AdminCrudModalProps) {
  const alta = mode === 'add';
  const tipos = catalogos?.tipos_relevamiento ?? [{ id: 0, nombre: 'carie' }];

  const [tipo, setTipo] = useState(initialData?.tipo ?? tipos[0]?.nombre ?? 'carie');
  const [nombre, setNombre] = useState(initialData?.nombre ?? '');
  const [direccion, setDireccion] = useState(initialData?.direccion ?? '');
  const [direccionesAdicionales, setDireccionesAdicionales] = useState<string[]>(initialData?.direcciones_adicionales ?? []);
  const [descripcion, setDescripcion] = useState(initialData?.descripcion ?? '');
  const [manzana, setManzana] = useState(initialData?.manzana ?? '');
  const [patrimonio, setPatrimonio] = useState<boolean>(initialData?.patrimonio ?? false);
  const [patrimonioTipo, setPatrimonioTipo] = useState<string>(initialData?.patrimonio_tipo ?? 'ninguno');
  const [superficieTerreno, setSuperficieTerreno] = useState(initialData?.superficie_terreno_m2 ?? '');
  const [supConstruida, setSupConstruida] = useState(initialData?.sup_construida_m2 ?? '');
  const [planoAnio, setPlanoAnio] = useState(initialData?.plano_registrado_anio != null ? String(initialData.plano_registrado_anio) : '');
  const [padrones, setPadrones] = useState<string[]>(initialData?.padrones ?? []);
  const [padronesDraft, setPadronesDraft] = useState('');
  const [partidas, setPartidas] = useState<string[]>(initialData?.partidas ?? []);
  const [partidasDraft, setPartidasDraft] = useState('');
  const [distritoId, setDistritoId] = useState(() => territorioInicial(initialData).distritoId);
  const [vecinalId, setVecinalId] = useState(() => territorioInicial(initialData).vecinalId);
  const [zonaId, setZonaId] = useState(() => territorioInicial(initialData).zonaId);
  const [rou, setRou] = useState(() => territorioInicial(initialData).rou);
  const [recalcularTerritorio, setRecalcularTerritorio] = useState(false);
  const [geo, setGeo] = useState<Coordenada | null>(
    initialData?.lat != null && initialData?.lng != null ? { lat: initialData.lat, lng: initialData.lng } : (geoInicial ?? null),
  );
  // Dirección del punto marcado en el mapa (Mapbox). Se completa sola solo si el campo está vacío o
  // si lo que tiene lo había puesto el mapa; si la escribió el usuario, queda como sugerencia.
  const [direccionDelPin, setDireccionDelPin] = useState<string | null>(null);
  // Con un punto que viene del mapa grande, la dirección se busca apenas abre el modal.
  const [buscandoDireccion, setBuscandoDireccion] = useState(() => mode === 'add' && geoInicial != null && Boolean(MAPBOX_TOKEN));
  const direccionAutoRef = useRef<string | null>(null);
  // La respuesta llega después: se compara con lo que haya en el campo en ese momento.
  const direccionActualRef = useRef(direccion);
  useEffect(() => {
    direccionActualRef.current = direccion;
  }, [direccion]);
  const inversaRef = useRef<AbortController | null>(null);
  useEffect(() => () => inversaRef.current?.abort(), []);

  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // El modal puede ser largo: ante un error, que se vea sin buscarlo.
  const mensajeError = error || saveError;
  useEffect(() => {
    if (mensajeError) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [mensajeError]);

  // Foco en el campo que se vino a completar (con el scroll del modal hasta ahí)
  useEffect(() => {
    if (!focoInicial) return;
    const t = setTimeout(() => {
      const el = document.getElementById(ID_FOCO[focoInicial]);
      el?.scrollIntoView({ block: 'center' });
      el?.focus();
    }, 80);
    return () => clearTimeout(t);
  }, [focoInicial]);

  function cambiarDireccion(texto: string) {
    setDireccion(texto);
    setDireccionDelPin(null);
  }

  function pinDesdeMapa(c: Coordenada) {
    setGeo(c);
    setDireccionDelPin(null);
    if (!MAPBOX_TOKEN) return;
    setBuscandoDireccion(true);
    buscarDireccionDelPin(c);
  }

  /** Dirección del punto (Mapbox): completa el campo si está vacío o lo había puesto el mapa; si no, la sugiere. */
  function buscarDireccionDelPin(c: Coordenada) {
    inversaRef.current?.abort();
    const ctrl = new AbortController();
    inversaRef.current = ctrl;
    direccionDelPunto(c.lat, c.lng, ctrl.signal)
      .then((d) => {
        if (!d || ctrl.signal.aborted) return;
        const actual = direccionActualRef.current;
        if (actual.trim() === '' || actual === direccionAutoRef.current) {
          direccionAutoRef.current = d;
          setDireccion(d);
        } else if (actual.trim() !== d) {
          setDireccionDelPin(d);
        }
      })
      .catch(() => {
        // Sin dirección sugerida: el pin igual queda puesto y la dirección se escribe a mano.
      })
      .finally(() => {
        if (inversaRef.current === ctrl) setBuscandoDireccion(false);
      });
  }

  // Punto elegido en el mapa grande: se le busca la dirección una vez, al abrir.
  const geoInicialRef = useRef(mode === 'add' ? geoInicial : undefined);
  useEffect(() => {
    if (geoInicialRef.current && MAPBOX_TOKEN) buscarDireccionDelPin(geoInicialRef.current);
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!geo) {
      setError('Ubicá el inmueble en el mapa: la coordenada es obligatoria.');
      return;
    }
    if (!dentroDeSantaFe(geo.lat, geo.lng)) {
      setError('La coordenada cae fuera de la ciudad de Santa Fe.');
      return;
    }
    if (alta && !direccion.trim()) {
      setError('Ingresá la dirección del inmueble.');
      return;
    }
    const errorDirecciones = validarDirecciones(direccionesAdicionales);
    if (errorDirecciones) {
      setError(errorDirecciones);
      return;
    }

    // Si quedó texto sin confirmar en los chip-input, se agrega como chip al guardar.
    const rPadron = validarChip(padronesDraft, padrones, 10, 'Padrones');
    if (rPadron.error) { setError(rPadron.error); return; }
    const padronesFinal = rPadron.next ?? padrones;
    if (rPadron.next) { setPadrones(rPadron.next); setPadronesDraft(''); }

    const rPartida = validarChip(partidasDraft, partidas, 16, 'Partidas');
    if (rPartida.error) { setError(rPartida.error); return; }
    const partidasFinal = rPartida.next ?? partidas;
    if (rPartida.next) { setPartidas(rPartida.next); setPartidasDraft(''); }

    if (superficieTerreno.trim() !== '' && Number(superficieTerreno) < 0) {
      setError('La superficie de terreno no puede ser negativa.');
      return;
    }
    if (supConstruida.trim() !== '' && Number(supConstruida) < 0) {
      setError('La superficie construida no puede ser negativa.');
      return;
    }
    if (planoAnio.trim() !== '' && (!Number.isInteger(Number(planoAnio)) || Number(planoAnio) < 1850 || Number(planoAnio) > 2100)) {
      setError('El año de plano de construcción tiene que ser un entero entre 1850 y 2100.');
      return;
    }

    // Solo campos que cambiaron: un PATCH con el objeto entero es 400 (§3).
    const campos = detectarCambiosRelevamiento(mode, initialData, {
      nombre,
      direccion,
      direccionesAdicionales,
      descripcion,
      manzana,
      patrimonio,
      patrimonioTipo,
      superficieTerreno,
      supConstruida,
      planoAnio,
      padronesFinal,
      partidasFinal,
      distritoId,
      vecinalId,
      zonaId,
      rou,
      recalcularTerritorio,
    });

    const geoCambio =
      alta ||
      recalcularTerritorio ||
      initialData?.lat == null || initialData?.lng == null ||
      Math.abs(initialData.lat - geo.lat) > 1e-7 || Math.abs(initialData.lng - geo.lng) > 1e-7;

    if (mode === 'edit' && Object.keys(campos).length === 0 && !geoCambio) {
      setError('No cambiaste ningún dato.');
      return;
    }

    onSave({ tipo, campos, geo: geoCambio ? geo : null, recalcularTerritorio: !alta && recalcularTerritorio });
  }

  // Con el catálogo cargado el territorio se edita; sin él (falló la carga) se muestra solo lectura.
  const territorioEditable = !alta && catalogos != null;
  const territorioManual = initialData?.territorio_manual === true;
  const opcional = alta ? ' (opcional)' : '';
  const title = alta ? 'Agregar relevamiento' : `Editar caso ${formatearNroCaso(initialData?.nro_relevamiento)}`;

  return (
    <AdminModalShell
      titulo={title}
      hint={alta ? undefined : territorioManual ? 'El territorio está corregido a mano: mover el pin no lo recalcula.' : 'Si movés el pin, el sistema vuelve a calcular distrito, vecinal, zona y zonificación.'}
      ancho
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={handleSubmit}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </>
      )}
    >
      <div className="crud-form">
        <Seccion titulo="Ubicación">
          <MapaSelectorPin
            valor={geo}
            onChange={pinDesdeMapa}
            alto={200}
            ayuda={textoAyudaUbicacion(Boolean(MAPBOX_TOKEN))}
          />
          {!alta && initialData && (
            <>
              {territorioEditable ? (
                <>
                  <div className="crud-row-2">
                    <div className="form-field">
                      <label className="form-label" htmlFor="crud-distrito">Distrito de descentralización</label>
                      <select id="crud-distrito" className="form-select" value={distritoId} disabled={recalcularTerritorio} onChange={(e) => setDistritoId(e.target.value)}>
                        <option value="">Sin asignar</option>
                        {catalogos.distritos.map((d) => <option key={d.id} value={String(d.id)}>{d.nombre}</option>)}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="crud-vecinal">Vecinal</label>
                      <select id="crud-vecinal" className="form-select" value={vecinalId} disabled={recalcularTerritorio} onChange={(e) => setVecinalId(e.target.value)}>
                        <option value="">Sin asignar</option>
                        {catalogos.vecinales.map((v) => <option key={v.id} value={String(v.id)}>{v.nombre}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="crud-row-2">
                    <div className="form-field">
                      <label className="form-label" htmlFor="crud-zona">Zona inmobiliaria</label>
                      <select id="crud-zona" className="form-select" value={zonaId} disabled={recalcularTerritorio} onChange={(e) => setZonaId(e.target.value)}>
                        <option value="">Sin asignar</option>
                        {catalogos.zonas_inmobiliarias.map((z) => <option key={z.id} value={String(z.id)}>{z.nombre}</option>)}
                      </select>
                    </div>
                    <div className="form-field">
                      <label className="form-label" htmlFor="crud-rou">Zonificación (ROU)</label>
                      <select id="crud-rou" className="form-select" value={rou} disabled={recalcularTerritorio} onChange={(e) => setRou(e.target.value)}>
                        <option value="">Sin asignar</option>
                        {catalogos.rou_codigos.map((c) => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>
                  {territorioManual ? (
                    <label className="check-row">
                      <input type="checkbox" checked={recalcularTerritorio} onChange={(e) => setRecalcularTerritorio(e.target.checked)} />
                      <span>Volver a calcularlos según la ubicación del pin</span>
                    </label>
                  ) : (
                    <p className="nota-campo">Se calculan según la ubicación. Si los cambiás a mano, mover el pin ya no los recalcula.</p>
                  )}
                </>
              ) : (
                <>
                  <div className="data-pairs">
                    <div className="data-pair">
                      <span className="data-label">Distrito de descentralización</span>
                      <span className="data-value">{initialData.distrito ?? '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Vecinal</span>
                      <span className="data-value">{initialData.vecinal ?? '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Zona inmobiliaria</span>
                      <span className="data-value">{initialData.zona_inmobiliaria ?? '—'}</span>
                    </div>
                    <div className="data-pair">
                      <span className="data-label">Zonificación (ROU)</span>
                      <span className="data-value">{initialData.rou ?? '—'}</span>
                    </div>
                  </div>
                  <p className="nota-campo">Se calculan según la ubicación.</p>
                </>
              )}
            </>
          )}
        </Seccion>

        <Seccion titulo="Identificación">
          {alta ? (
            <div className="form-field">
              <label className="form-label" htmlFor="crud-tipo">Tipo de inmueble</label>
              <select id="crud-tipo" className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                {tipos.map((t) => (
                  <option key={t.id} value={t.nombre}>{TIPO_LABEL[t.nombre] ?? t.nombre}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="data-pair">
              <span className="data-label">Tipo de inmueble</span>
              <span className="data-value">{TIPO_LABEL[tipo] ?? tipo}</span>
            </div>
          )}

          <div className="form-field">
            <label className="form-label" htmlFor="crud-direccion">Dirección</label>
            <DireccionAutocomplete
              id="crud-direccion"
              placeholder="Ej: San Martín 1234"
              value={direccion}
              onChange={cambiarDireccion}
              onSelect={(s) => {
                inversaRef.current?.abort();
                setBuscandoDireccion(false);
                direccionAutoRef.current = s.direccion;
                setGeo({ lat: s.lat, lng: s.lng });
              }}
            />
            {buscandoDireccion && <p className="nota-campo">Buscando la dirección del punto…</p>}
            {direccionDelPin && (
              <p className="nota-campo dir-sugerida">
                Dirección del pin: <strong>{direccionDelPin}</strong>
                <button
                  type="button"
                  className="link-accion dir-sugerida-usar"
                  onClick={() => {
                    direccionAutoRef.current = direccionDelPin;
                    setDireccion(direccionDelPin);
                    setDireccionDelPin(null);
                  }}
                >
                  Usar esta
                </button>
              </p>
            )}
          </div>

          <DireccionesAdicionalesField values={direccionesAdicionales} onChange={setDireccionesAdicionales} />

          <div className="form-field">
            <label className="form-label" htmlFor="crud-nombre">Nombre / referencia{opcional}</label>
            <input
              id="crud-nombre"
              type="text"
              className="form-input"
              placeholder="Ej: Ex frigorífico"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="crud-descripcion">Descripción{opcional}</label>
            <textarea
              id="crud-descripcion"
              className="form-input form-textarea"
              placeholder="Observaciones sobre el estado del inmueble..."
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              rows={3}
            />
          </div>
        </Seccion>

        <Seccion titulo="Catastro">
          <div className="form-field">
            <label className="form-label" htmlFor="crud-manzana">Manzana{opcional}</label>
            <input id="crud-manzana" type="text" className="form-input" placeholder="Ej: 0123" value={manzana} onChange={(e) => setManzana(e.target.value)} />
          </div>

          {!alta && (
            <>
              <ChipListField
                label="Padrones"
                htmlId="crud-padrones"
                values={padrones}
                onChange={setPadrones}
                draft={padronesDraft}
                onDraftChange={setPadronesDraft}
                maxLen={10}
                placeholder="Escribí y presioná Enter o coma"
                onInvalid={setError}
              />
              <ChipListField
                label="Partidas"
                htmlId="crud-partidas"
                values={partidas}
                onChange={setPartidas}
                draft={partidasDraft}
                onDraftChange={setPartidasDraft}
                maxLen={16}
                placeholder="Escribí y presioná Enter o coma"
                onInvalid={setError}
              />
            </>
          )}
        </Seccion>

        {!alta && (
          <>
            <Seccion titulo="Terreno">
              <div className="crud-row-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="crud-superficie-terreno">Superficie de terreno (m²)</label>
                  <input
                    id="crud-superficie-terreno"
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input"
                    placeholder="Ej: 480"
                    value={superficieTerreno}
                    onChange={(e) => setSuperficieTerreno(e.target.value)}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="crud-sup-construida">Superficie construida (m²)</label>
                  <input
                    id="crud-sup-construida"
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input"
                    placeholder="Ej: 312.5"
                    value={supConstruida}
                    onChange={(e) => setSupConstruida(e.target.value)}
                  />
                </div>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="crud-plano-anio">Año de plano de construcción</label>
                <input
                  id="crud-plano-anio"
                  type="number"
                  step="1"
                  min="1850"
                  max="2100"
                  className="form-input"
                  placeholder="Ej: 1974"
                  value={planoAnio}
                  onChange={(e) => setPlanoAnio(e.target.value)}
                />
              </div>
            </Seccion>

            <Seccion titulo="Patrimonio">
              <div className="crud-row-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="crud-patrimonio">¿Es patrimonial?</label>
                  <select
                    id="crud-patrimonio"
                    className="form-select"
                    value={patrimonio ? 'si' : 'no'}
                    onChange={(e) => {
                      const v = e.target.value === 'si';
                      setPatrimonio(v);
                      if (!v) setPatrimonioTipo('ninguno');
                    }}
                  >
                    <option value="no">No</option>
                    <option value="si">Sí</option>
                  </select>
                </div>

                {/* Solo si hay patrimonio: con "No" el tipo no se muestra (y se manda como "ninguno") */}
                {patrimonio && (
                  <div className="form-field">
                    <label className="form-label" htmlFor="crud-patrimonio-tipo">Tipo de patrimonio</label>
                    <select id="crud-patrimonio-tipo" className="form-select" value={patrimonioTipo} onChange={(e) => setPatrimonioTipo(e.target.value)}>
                      {Object.keys(PATRIMONIO_TIPO_LABEL).map((k) => (
                        <option key={k} value={k}>{PATRIMONIO_TIPO_LABEL[k]}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </Seccion>
          </>
        )}

        {mensajeError && (
          <div ref={errorRef} className="form-error" role="alert">
            {mensajeError}
          </div>
        )}
      </div>
    </AdminModalShell>
  );
}
