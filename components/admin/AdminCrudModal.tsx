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
  onClose: () => void;
  onSave: (r: CrudResultado) => void;
}

const TIPO_LABEL: Record<string, string> = { carie: 'Carie urbana', vacancia: 'Vacancia' };

export function AdminCrudModal({ mode, initialData, catalogos, guardando = false, onClose, onSave }: AdminCrudModalProps) {
  const tipos = catalogos?.tipos_relevamiento ?? [{ id: 0, nombre: 'carie' }];

  const [tipo, setTipo] = useState(initialData?.tipo ?? tipos[0]?.nombre ?? 'carie');
  const [nombre, setNombre] = useState(initialData?.nombre ?? '');
  const [direccion, setDireccion] = useState(initialData?.direccion ?? '');
  const [descripcion, setDescripcion] = useState(initialData?.descripcion ?? '');
  const [manzana, setManzana] = useState(initialData?.manzana ?? '');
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

  const title = mode === 'add' ? 'Agregar inmueble' : `Editar caso #${String(initialData?.nro_relevamiento ?? initialData?.id ?? '').padStart(4, '0')}`;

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

            {error && <div className="crud-error">{error}</div>}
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
