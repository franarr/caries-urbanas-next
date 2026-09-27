'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { Catalogos, EditarRelevamientoDto, FichaCompleta } from '@/lib/api-admin';
import { dentroDeSantaFe } from '@/lib/api-admin';
import { MapaSelectorPin, type Coordenada } from './MapaSelectorPin';

/** Lo que el modal entrega al guardar. Solo lo que cambió respecto del inicial. */
export interface CrudResultado {
  tipo: string;
  campos: EditarRelevamientoDto;
  geo: Coordenada | null;
}

interface AdminCrudModalProps {
  mode: 'add' | 'edit';
  /** En edición, la ficha completa (trae descripcion y manzana). */
  initialData?: FichaCompleta;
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

/** Valida y arma la lista con el chip nuevo. `{}` significa "nada que agregar" (draft vacío). */
function validarChip(draft: string, values: string[], maxLen: number, label: string): { next?: string[]; error?: string } {
  const v = draft.trim();
  if (!v) return {};
  if (v.length > maxLen) return { error: `"${v}" supera los ${maxLen} caracteres permitidos para ${label}.` };
  if (values.includes(v)) return { error: `"${v}" ya está en la lista de ${label}.` };
  if (values.length >= 50) return { error: `Ya llegaste al máximo de 50 valores en ${label}.` };
  return { next: [...values, v] };
}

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

export function AdminCrudModal({ mode, initialData, catalogos, guardando = false, saveError = null, onClose, onSave }: AdminCrudModalProps) {
  const tipos = catalogos?.tipos_relevamiento ?? [{ id: 0, nombre: 'carie' }];

  const [tipo, setTipo] = useState(initialData?.tipo ?? tipos[0]?.nombre ?? 'carie');
  const [nombre, setNombre] = useState(initialData?.nombre ?? '');
  const [direccion, setDireccion] = useState(initialData?.direccion ?? '');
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
  const [geo, setGeo] = useState<Coordenada | null>(
    initialData?.lat != null && initialData?.lng != null ? { lat: initialData.lat, lng: initialData.lng } : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  const overlayRef = useRef<HTMLDivElement>(null);

  // Animacion de entrada
  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // Cerrar con Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleClose() {
    if (guardando) return;
    setVisible(false);
    setTimeout(onClose, 180);
  }

  function handleOverlayClick(e: React.MouseEvent<HTMLDivElement>) {
    if (e.target === overlayRef.current) handleClose();
  }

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
      setError('El año de plano registrado tiene que ser un entero entre 1850 y 2100.');
      return;
    }

    // Solo campos que cambiaron: un PATCH con el objeto entero es 400 (§3).
    const limpiar = (v: string) => v.trim();
    const campos: EditarRelevamientoDto = {};
    const inicial = {
      nombre: initialData?.nombre ?? '',
      direccion: initialData?.direccion ?? '',
      descripcion: initialData?.descripcion ?? '',
      manzana: initialData?.manzana ?? '',
    };
    const actual = { nombre: limpiar(nombre), direccion: limpiar(direccion), descripcion: limpiar(descripcion), manzana: limpiar(manzana) };
    for (const k of ['nombre', 'direccion', 'descripcion', 'manzana'] as const) {
      if (mode === 'add' ? actual[k] !== '' : actual[k] !== inicial[k]) campos[k] = actual[k] === '' ? null : actual[k];
    }

    const numOrNull = (s: string): number | null => (s.trim() === '' ? null : Number(s.trim()));
    const setsIguales = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

    if (mode === 'edit') {
      if (patrimonio !== (initialData?.patrimonio ?? false)) campos.patrimonio = patrimonio;
      if (patrimonioTipo !== (initialData?.patrimonio_tipo ?? 'ninguno')) campos.patrimonio_tipo = patrimonioTipo;
      if (numOrNull(superficieTerreno) !== numOrNull(initialData?.superficie_terreno_m2 ?? '')) campos.superficie_terreno_m2 = numOrNull(superficieTerreno);
      if (numOrNull(supConstruida) !== numOrNull(initialData?.sup_construida_m2 ?? '')) campos.sup_construida_m2 = numOrNull(supConstruida);
      if (numOrNull(planoAnio) !== (initialData?.plano_registrado_anio ?? null)) campos.plano_registrado_anio = numOrNull(planoAnio);
      if (!setsIguales(padronesFinal, initialData?.padrones ?? [])) campos.padrones = padronesFinal;
      if (!setsIguales(partidasFinal, initialData?.partidas ?? [])) campos.partidas = partidasFinal;
    }

    const geoCambio =
      mode === 'add' ||
      initialData?.lat == null || initialData?.lng == null ||
      Math.abs(initialData.lat - geo.lat) > 1e-7 || Math.abs(initialData.lng - geo.lng) > 1e-7;

    if (mode === 'edit' && Object.keys(campos).length === 0 && !geoCambio) {
      setError('No cambiaste ningún dato.');
      return;
    }

    onSave({ tipo, campos, geo: geoCambio ? geo : null });
  }

  const title = mode === 'add' ? 'Agregar inmueble' : `Editar caso #${String(initialData?.nro_relevamiento ?? '').padStart(4, '0')}`;

  return (
    <>
      <style>{`
        .crud-modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.45);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          padding: 16px;
          transition: opacity 0.18s ease;
        }
        .crud-modal-overlay.hidden { opacity: 0; pointer-events: none; }
        .crud-modal {
          background: #fff;
          border-radius: 12px;
          padding: 24px 24px 20px;
          width: 100%;
          max-width: 520px;
          max-height: calc(100vh - 32px);
          overflow-y: auto;
          box-shadow: 0 20px 60px rgba(0,0,0,0.22);
          transition: transform 0.18s ease, opacity 0.18s ease;
        }
        .crud-modal.hidden { transform: translateY(16px); opacity: 0; }
        .crud-modal-title {
          font-family: var(--font-heading, sans-serif);
          font-size: 17px;
          font-weight: 800;
          color: #111827;
          margin-bottom: 4px;
        }
        .crud-modal-hint { font-size: 11.5px; color: #6b7280; margin-bottom: 16px; line-height: 1.4; }
        .crud-form { display: flex; flex-direction: column; gap: 12px; padding: 0; }
        .crud-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        @media (max-width: 480px) { .crud-row-2 { grid-template-columns: 1fr; } }
        .form-field { display: flex; flex-direction: column; gap: 4px; }
        .form-label {
          font-size: 11px;
          font-weight: 700;
          color: #374151;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .form-input, .form-select {
          border: 1.5px solid #d1d5db;
          border-radius: 7px;
          padding: 8px 10px;
          height: auto;
          font-size: 13px;
          color: #111827;
          outline: none;
          transition: border-color 0.14s;
          background: #fafafa;
          width: 100%;
          box-sizing: border-box;
          font-family: inherit;
        }
        .form-input:focus, .form-select:focus {
          border-color: #B5451B;
          background: #fff;
        }
        .chip-list-input {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          align-items: center;
          border: 1.5px solid #d1d5db;
          border-radius: 7px;
          padding: 6px 8px;
          background: #fafafa;
          min-height: 38px;
        }
        .chip-list-input:focus-within { border-color: #B5451B; background: #fff; }
        .chip-item {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          max-width: 100%;
          background: #e5e7eb;
          color: #111827;
          border-radius: 100px;
          padding: 2px 4px 2px 10px;
          font-size: 12px;
          font-weight: 600;
          overflow: hidden;
        }
        .chip-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .chip-remove-btn {
          border: none;
          background: transparent;
          cursor: pointer;
          font-size: 13px;
          line-height: 1;
          padding: 2px 6px;
          color: #6b7280;
          border-radius: 50%;
        }
        .chip-remove-btn:hover { background: #d1d5db; color: #111827; }
        .chip-input-field {
          flex: 1;
          min-width: 80px;
          border: none;
          outline: none;
          background: transparent;
          font-size: 13px;
          font-family: inherit;
          color: #111827;
        }
        .crud-error {
          background: #fef2f2; border: 1px solid #fecaca; color: #b91c1c;
          border-radius: 6px; padding: 8px 10px; font-size: 12px; font-weight: 500;
        }
        .crud-modal-actions { display: flex; gap: 10px; margin-top: 18px; }
        .crud-modal-actions .btn-black, .crud-modal-actions .btn-outline { flex: 1; height: 38px; }
        .crud-modal-actions button:disabled { opacity: 0.6; cursor: not-allowed; }
      `}</style>

      <div
        ref={overlayRef}
        className={`crud-modal-overlay${visible ? '' : ' hidden'}`}
        onClick={handleOverlayClick}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <form className={`crud-modal${visible ? '' : ' hidden'}`} onSubmit={handleSubmit}>
          <div className="crud-modal-title">{title}</div>
          <div className="crud-modal-hint">
            {mode === 'add'
              ? 'Alta mínima: tipo y ubicación. Distrito, vecinal, zona y ROU los deriva el sistema a partir del punto.'
              : 'Si movés el pin, el sistema vuelve a derivar distrito, vecinal, zona y ROU.'}
          </div>

          <div className="crud-form">
            {/* Ubicación */}
            <div className="form-field">
              <label className="form-label">Ubicación</label>
              <MapaSelectorPin valor={geo} onChange={setGeo} alto={200} />
            </div>

            <div className="crud-row-2">
              {/* Tipo (solo en alta: la API no lo edita) */}
              <div className="form-field">
                <label className="form-label" htmlFor="crud-tipo">Tipo</label>
                <select
                  id="crud-tipo"
                  className="form-select"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  disabled={mode === 'edit'}
                >
                  {tipos.map((t) => (
                    <option key={t.id} value={t.nombre}>{TIPO_LABEL[t.nombre] ?? t.nombre}</option>
                  ))}
                </select>
              </div>

              {/* Manzana */}
              <div className="form-field">
                <label className="form-label" htmlFor="crud-manzana">Manzana</label>
                <input
                  id="crud-manzana"
                  type="text"
                  className="form-input"
                  placeholder="Ej: 0123"
                  value={manzana}
                  onChange={(e) => setManzana(e.target.value)}
                />
              </div>
            </div>

            {/* Direccion */}
            <div className="form-field">
              <label className="form-label" htmlFor="crud-direccion">Dirección</label>
              <input
                id="crud-direccion"
                type="text"
                className="form-input"
                placeholder="Ej: San Martín 1234"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
              />
            </div>

            {/* Nombre */}
            <div className="form-field">
              <label className="form-label" htmlFor="crud-nombre">Nombre / referencia</label>
              <input
                id="crud-nombre"
                type="text"
                className="form-input"
                placeholder="Ej: Ex frigorífico"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
              />
            </div>

            {/* Descripcion */}
            <div className="form-field">
              <label className="form-label" htmlFor="crud-descripcion">Descripción</label>
              <textarea
                id="crud-descripcion"
                className="form-input"
                placeholder="Observaciones sobre el estado del inmueble..."
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                rows={3}
                style={{ resize: 'vertical', lineHeight: 1.4 }}
              />
            </div>

            {mode === 'edit' && (
              <>
                <div className="crud-row-2">
                  {/* Patrimonio */}
                  <div className="form-field">
                    <label className="form-label" htmlFor="crud-patrimonio">Patrimonio</label>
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

                  {/* Tipo de patrimonio (solo si patrimonio es sí) */}
                  <div className="form-field">
                    <label className="form-label" htmlFor="crud-patrimonio-tipo">Tipo de patrimonio</label>
                    <select
                      id="crud-patrimonio-tipo"
                      className="form-select"
                      value={patrimonioTipo}
                      onChange={(e) => setPatrimonioTipo(e.target.value)}
                      disabled={!patrimonio}
                    >
                      {Object.keys(PATRIMONIO_TIPO_LABEL).map((k) => (
                        <option key={k} value={k}>{PATRIMONIO_TIPO_LABEL[k]}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="crud-row-2">
                  {/* Superficie de terreno */}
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

                  {/* Superficie construida */}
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

                {/* Año de plano registrado */}
                <div className="form-field">
                  <label className="form-label" htmlFor="crud-plano-anio">Año de plano registrado</label>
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

            {(error || saveError) && <div className="crud-error">{error || saveError}</div>}
          </div>

          <div className="crud-modal-actions">
            <button type="button" className="btn-outline" onClick={handleClose} disabled={guardando}>Cancelar</button>
            <button type="submit" className="btn-black" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
