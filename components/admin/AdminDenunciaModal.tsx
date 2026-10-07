'use client';

import React, { useState } from 'react';
import {
  ESTADOS_DENUNCIA,
  tipoDenunciaLabel,
  type CrearDenunciaDto,
  type EstadoDenuncia,
  type TipoDenuncia,
} from '@/lib/api-admin';
import { CONTACTO_MAX, DESCRIPCION_MAX, armarDenuncia, type CasoRef } from '@/lib/denuncia-form';
import { AdminModalShell } from './AdminModalShell';
import { DireccionAutocomplete } from './DireccionAutocomplete';
import { MapaSelectorPin, type Coordenada } from './MapaSelectorPin';

const TIPOS: TipoDenuncia[] = ['baldio', 'casa_abandonada', 'ambiental'];

interface AdminDenunciaModalProps {
  /** Casos cargados, para resolver el número de caso a su id. */
  casos: readonly CasoRef[];
  /** Mientras la lista de casos carga no se puede asociar uno: el número no se podría resolver. */
  cargandoCasos?: boolean;
  guardando: boolean;
  /** Error del backend (400 de validación, etc.). No cierra el modal ni borra lo cargado. */
  error: string | null;
  onClose: () => void;
  onSave: (dto: CrearDenunciaDto) => void;
}

/** Alta de una denuncia desde el panel (§8.9): una persona la carga a mano (llamado, nota, mail). */
export function AdminDenunciaModal({ casos, cargandoCasos = false, guardando, error, onClose, onSave }: AdminDenunciaModalProps) {
  const [tipo, setTipo] = useState<TipoDenuncia>('baldio');
  const [descripcion, setDescripcion] = useState('');
  const [direccion, setDireccion] = useState('');
  const [pin, setPin] = useState<Coordenada | null>(null);
  const [contacto, setContacto] = useState('');
  const [nroCaso, setNroCaso] = useState('');
  const [estado, setEstado] = useState<EstadoDenuncia>('pendiente');
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = armarDenuncia({ tipo, descripcion, direccion, pin, contacto, nroCaso, estado }, casos);
    if ('error' in r) {
      setErrorLocal(r.error);
      return;
    }
    setErrorLocal(null);
    onSave(r.dto);
  };

  const mensajeError = errorLocal ?? error;

  return (
    <AdminModalShell
      titulo="Nueva denuncia"
      hint="Para cargar a mano un reporte que no llegó por el formulario del mapa."
      ancho
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={handleSubmit}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </>
      )}
    >
      <div className="crud-form">
        <section className="form-seccion">
          <h3 className="form-seccion-titulo">Reporte</h3>
          <div className="crud-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="denuncia-tipo">Motivo</label>
              <select id="denuncia-tipo" className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDenuncia)}>
                {TIPOS.map((t) => <option key={t} value={t}>{tipoDenunciaLabel(t)}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="denuncia-estado">Estado</label>
              <select id="denuncia-estado" className="form-select" value={estado} onChange={(e) => setEstado(e.target.value as EstadoDenuncia)}>
                {ESTADOS_DENUNCIA.map((e) => <option key={e.valor} value={e.valor}>{e.label}</option>)}
              </select>
            </div>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="denuncia-descripcion">Descripción</label>
            <textarea
              id="denuncia-descripcion"
              className="form-input form-textarea"
              rows={4}
              maxLength={DESCRIPCION_MAX}
              placeholder="Qué se ve, desde cuándo, qué problema genera…"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
            <p className="nota-campo">{descripcion.trim().length} / {DESCRIPCION_MAX} caracteres (mínimo 10).</p>
          </div>
        </section>

        <section className="form-seccion">
          <h3 className="form-seccion-titulo">Ubicación</h3>
          <div className="form-field">
            <label className="form-label" htmlFor="denuncia-direccion">Dirección</label>
            <DireccionAutocomplete
              id="denuncia-direccion"
              placeholder="Ej: Rivadavia al 3400"
              value={direccion}
              onChange={setDireccion}
              onSelect={(s) => setPin({ lat: s.lat, lng: s.lng })}
            />
          </div>
          <MapaSelectorPin
            valor={pin}
            onChange={setPin}
            alto={180}
            ayuda="Opcional: marcá el punto en el mapa. Hace falta la dirección o el punto."
          />
        </section>

        <section className="form-seccion">
          <h3 className="form-seccion-titulo">Seguimiento</h3>
          <div className="crud-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="denuncia-caso">Caso asociado (opcional)</label>
              <input
                id="denuncia-caso"
                type="text"
                inputMode="numeric"
                className="form-input"
                placeholder={cargandoCasos ? 'Cargando casos…' : 'Número de caso, ej: 17'}
                disabled={cargandoCasos}
                value={nroCaso}
                onChange={(e) => setNroCaso(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="denuncia-contacto">Contacto del vecino (opcional)</label>
              <input
                id="denuncia-contacto"
                type="text"
                className="form-input"
                maxLength={CONTACTO_MAX}
                placeholder="Teléfono o email"
                value={contacto}
                onChange={(e) => setContacto(e.target.value)}
              />
            </div>
          </div>
          <p className="nota-campo">El contacto se guarda aparte y solo lo ve quien lo pide con “Ver contacto”.</p>
        </section>

        {mensajeError && <div className="form-error" role="alert">{mensajeError}</div>}
      </div>
    </AdminModalShell>
  );
}
