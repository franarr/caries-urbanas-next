'use client';

import React, { useState } from 'react';
import type {
  CrearTituloEjecutivoDto,
  DeudaMunicipal,
  DeudaMunicipalDto,
  DeudaProvincial,
  DeudaProvincialDto,
  EditarTituloEjecutivoDto,
  TituloEjecutivo,
} from '@/lib/api-admin';
import { formatearFechaDate } from '@/lib/api-admin';
import {
  armarDeudaMunicipal,
  armarDeudaProvincial,
  armarTituloEdicion,
  armarTituloNuevo,
  deudaMunicipalInicial,
  deudaProvincialInicial,
  tituloInicial,
} from '@/lib/deuda-form';
import { AdminModalShell } from './AdminModalShell';

interface BaseProps {
  guardando: boolean;
  /** Error del backend (400, 404…). No cierra el modal ni borra lo cargado. */
  error: string | null;
  onClose: () => void;
}

/** Marco común: título, botones y el error (el local de validación o el del backend). */
function MarcoForm({ titulo, hint, chico = false, guardando, error, onClose, onSubmit, children }: BaseProps & {
  titulo: string;
  hint?: string;
  chico?: boolean;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <AdminModalShell
      titulo={titulo}
      hint={hint}
      chico={chico}
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={onSubmit}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </>
      )}
    >
      <div className="crud-form">
        {children}
        {error && <div className="form-error" role="alert">{error}</div>}
      </div>
    </AdminModalShell>
  );
}

function CampoMonto({ id, label, valor, onChange }: { id: string; label: string; valor: string; onChange: (v: string) => void }) {
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      <input id={id} type="text" inputMode="decimal" className="form-input" placeholder="Sin dato" value={valor} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function CampoExento({ id, valor, onChange }: { id: string; valor: boolean; onChange: (v: boolean) => void }) {
  return (
    <>
      <label className="check-row" htmlFor={id}>
        <input id={id} type="checkbox" checked={valor} onChange={(e) => onChange(e.target.checked)} />
        <span>Exento</span>
      </label>
      <p className="nota-campo">Exento no es deuda 0: no cargues 0 para indicarlo.</p>
    </>
  );
}

/** Opciones del padrón (o la partida): solo los que la carie ya tiene vinculados; si no, el backend responde 400. */
function SelectCodigo({ id, label, valor, opciones, onChange }: {
  id: string; label: string; valor: string; opciones: string[]; onChange: (v: string) => void;
}) {
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={id}>{label}</label>
      <select id={id} className="form-select" value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">Elegí…</option>
        {opciones.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );
}

// ─── Deuda municipal ────────────────────────────────────
export function DeudaMunicipalForm({ padrones, inicial, guardando, error, onClose, onSave }: BaseProps & {
  padrones: string[];
  /** Mes que se edita; sin él es un alta. El padrón y la fecha identifican el mes y no se cambian. */
  inicial?: DeudaMunicipal;
  onSave: (dto: DeudaMunicipalDto) => void;
}) {
  const [f, setF] = useState(() => deudaMunicipalInicial(inicial));
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((prev) => ({ ...prev, [k]: v }));

  return (
    <MarcoForm
      titulo={inicial ? 'Editar deuda municipal' : 'Cargar deuda municipal'}
      hint={inicial ? `Padrón ${inicial.padron} · ${formatearFechaDate(inicial.fecha)}` : 'Si el mes ya existe, se actualiza: no se duplica.'}
      guardando={guardando}
      error={errorLocal ?? error}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        const r = armarDeudaMunicipal(f, inicial);
        if ('error' in r) { setErrorLocal(r.error); return; }
        setErrorLocal(null);
        onSave(r.dto);
      }}
    >
      {!inicial && (
        <div className="crud-row-2">
          <SelectCodigo id="deuda-mun-padron" label="Padrón" valor={f.padron} opciones={padrones} onChange={(v) => set('padron', v)} />
          <div className="form-field">
            <label className="form-label" htmlFor="deuda-mun-fecha">Fecha</label>
            <input id="deuda-mun-fecha" type="date" className="form-input" value={f.fecha} onChange={(e) => set('fecha', e.target.value)} />
          </div>
        </div>
      )}
      <div className="crud-row-2">
        <CampoMonto id="deuda-mun-tgi" label="TGI mensual" valor={f.tgiMensual} onChange={(v) => set('tgiMensual', v)} />
        <CampoMonto id="deuda-mun-total" label="Total TGI" valor={f.totalTgi} onChange={(v) => set('totalTgi', v)} />
      </div>
      <div className="crud-row-2">
        <CampoMonto id="deuda-mun-multa" label="Multa 31 bis" valor={f.multa31bis} onChange={(v) => set('multa31bis', v)} />
        <CampoMonto id="deuda-mun-vallas" label="Vallas" valor={f.deudaVallas} onChange={(v) => set('deudaVallas', v)} />
      </div>
      <label className="check-row" htmlFor="deuda-mun-sobretasa">
        <input id="deuda-mun-sobretasa" type="checkbox" checked={f.sobretasaBaldio} onChange={(e) => set('sobretasaBaldio', e.target.checked)} />
        <span>Sobretasa por baldío</span>
      </label>
      <CampoExento id="deuda-mun-exento" valor={f.exento} onChange={(v) => set('exento', v)} />
    </MarcoForm>
  );
}

// ─── Deuda provincial ───────────────────────────────────
export function DeudaProvincialForm({ partidas, inicial, guardando, error, onClose, onSave }: BaseProps & {
  partidas: string[];
  inicial?: DeudaProvincial;
  onSave: (dto: DeudaProvincialDto) => void;
}) {
  const [f, setF] = useState(() => deudaProvincialInicial(inicial));
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((prev) => ({ ...prev, [k]: v }));

  return (
    <MarcoForm
      titulo={inicial ? 'Editar deuda provincial' : 'Cargar deuda provincial'}
      hint={inicial ? `Partida ${inicial.partida} · ${formatearFechaDate(inicial.fecha)}` : 'Si el mes ya existe, se actualiza: no se duplica.'}
      guardando={guardando}
      error={errorLocal ?? error}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        const r = armarDeudaProvincial(f, inicial);
        if ('error' in r) { setErrorLocal(r.error); return; }
        setErrorLocal(null);
        onSave(r.dto);
      }}
    >
      {!inicial && (
        <div className="crud-row-2">
          <SelectCodigo id="deuda-prov-partida" label="Partida" valor={f.partida} opciones={partidas} onChange={(v) => set('partida', v)} />
          <div className="form-field">
            <label className="form-label" htmlFor="deuda-prov-fecha">Fecha</label>
            <input id="deuda-prov-fecha" type="date" className="form-input" value={f.fecha} onChange={(e) => set('fecha', e.target.value)} />
          </div>
        </div>
      )}
      <div className="crud-row-2">
        <CampoMonto id="deuda-prov-api" label="Deuda API" valor={f.deudaApi} onChange={(v) => set('deudaApi', v)} />
        <CampoMonto id="deuda-prov-valuacion" label="Valuación" valor={f.valuacion} onChange={(v) => set('valuacion', v)} />
      </div>
      <CampoExento id="deuda-prov-exento" valor={f.exento} onChange={(v) => set('exento', v)} />
    </MarcoForm>
  );
}

// ─── Título ejecutivo ───────────────────────────────────
export function TituloEjecutivoForm({ padrones, inicial, guardando, error, onClose, onSaveNuevo, onSaveEdicion }: BaseProps & {
  padrones: string[];
  /** Título que se edita; sin él es un alta. El padrón no se cambia. */
  inicial?: TituloEjecutivo;
  onSaveNuevo: (dto: CrearTituloEjecutivoDto) => void;
  onSaveEdicion: (dto: EditarTituloEjecutivoDto) => void;
}) {
  const [f, setF] = useState(() => tituloInicial(inicial));
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((prev) => ({ ...prev, [k]: v }));

  return (
    <MarcoForm
      titulo={inicial ? 'Editar título ejecutivo' : 'Agregar título ejecutivo'}
      hint={inicial ? `Padrón ${inicial.padron}` : undefined}
      chico
      guardando={guardando}
      error={errorLocal ?? error}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        if (inicial) {
          const r = armarTituloEdicion(f, inicial);
          if ('error' in r) { setErrorLocal(r.error); return; }
          setErrorLocal(null);
          onSaveEdicion(r.dto);
        } else {
          const r = armarTituloNuevo(f);
          if ('error' in r) { setErrorLocal(r.error); return; }
          setErrorLocal(null);
          onSaveNuevo(r.dto);
        }
      }}
    >
      {!inicial && <SelectCodigo id="titulo-padron" label="Padrón" valor={f.padron} opciones={padrones} onChange={(v) => set('padron', v)} />}
      <div className="crud-row-2">
        <div className="form-field">
          <label className="form-label" htmlFor="titulo-numero">Número</label>
          <input id="titulo-numero" type="text" className="form-input" value={f.numero} onChange={(e) => set('numero', e.target.value)} />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="titulo-anio">Año</label>
          <input id="titulo-anio" type="text" inputMode="numeric" maxLength={4} className="form-input" placeholder="Ej: 2024" value={f.anio} onChange={(e) => set('anio', e.target.value)} />
        </div>
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="titulo-referencia">Referencia</label>
        <input id="titulo-referencia" type="text" className="form-input" value={f.referencia} onChange={(e) => set('referencia', e.target.value)} />
      </div>
    </MarcoForm>
  );
}
