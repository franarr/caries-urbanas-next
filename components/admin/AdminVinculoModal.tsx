'use client';

import React, { useState } from 'react';
import {
  FUENTES,
  ROLES_TITULAR,
  SUPERVIVENCIAS,
  TIPOS_TITULAR,
  mensajeDeError,
  type EditarPersonaDto,
  type EditarVinculoDto,
  type EstadoSupervivencia,
  type FuenteTitular,
  type RolTitular,
  type TipoTitular,
  type Titular,
} from '@/lib/api-admin';
import { diffPersona, diffVinculo, validarCuit } from '@/lib/titularidad';
import { AdminModalShell } from './AdminModalShell';
import { AdminUnidadVinculo } from './AdminUnidadVinculo';

interface AdminVinculoModalProps {
  /** Estado actual del titular en la ficha: se actualiza si el vínculo se guarda y la persona falla. */
  titular: Titular;
  /** Padrones y partidas de la carie, para elegir a cuál corresponde el vínculo. */
  padrones: string[];
  partidas: string[];
  onGuardarVinculo: (dto: EditarVinculoDto) => Promise<unknown>;
  onGuardarPersona: (dto: EditarPersonaDto) => Promise<unknown>;
  onClose: () => void;
}

export function AdminVinculoModal({ titular, padrones, partidas, onGuardarVinculo, onGuardarPersona, onClose }: AdminVinculoModalProps) {
  // Vínculo con este inmueble.
  const [porcentaje, setPorcentaje] = useState(titular.porcentaje == null ? '' : String(Number(titular.porcentaje)));
  const [rol, setRol] = useState<RolTitular>(titular.rol as RolTitular);
  const [fuente, setFuente] = useState<FuenteTitular>(titular.fuente as FuenteTitular);
  const [padron, setPadron] = useState(titular.padron ?? '');
  const [partida, setPartida] = useState(titular.partida ?? '');
  // Datos de la persona.
  const [nombre, setNombre] = useState(titular.nombre);
  const [tipo, setTipo] = useState<TipoTitular>(titular.tipo as TipoTitular);
  const [supervivencia, setSupervivencia] = useState<EstadoSupervivencia>(titular.estado_supervivencia as EstadoSupervivencia);
  const [dni, setDni] = useState(titular.dni ?? '');
  const [cuit, setCuit] = useState(titular.cuit ?? '');
  const [domicilio, setDomicilio] = useState(titular.domicilio_fiscal ?? '');

  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    setError(null);

    // Sin padrones (o partidas) en la carie no hay selector: ese dato no se toca.
    const vinculo = diffVinculo(titular, {
      porcentaje,
      rol,
      fuente,
      ...((padrones.length > 0 || titular.padron) && { padron }),
      ...((partidas.length > 0 || titular.partida) && { partida }),
    });
    if (vinculo.error) { setError(vinculo.error); return; }

    const errorCuit = validarCuit(cuit);
    if (errorCuit) { setError(errorCuit); return; }
    const persona = diffPersona(titular, {
      nombre, tipo, dni, cuit, domicilio_fiscal: domicilio, estado_supervivencia: supervivencia,
    });
    if (persona.vaciados.length > 0) {
      setError(`No se pueden dejar vacíos datos ya cargados (${persona.vaciados.join(', ')}). Reemplazalos por el valor correcto.`);
      return;
    }

    const hayVinculo = Object.keys(vinculo.dto).length > 0;
    const hayPersona = Object.keys(persona.dto).length > 0;
    if (!hayVinculo && !hayPersona) { setError('No cambiaste ningún dato.'); return; }

    setGuardando(true);
    let vinculoGuardado = false;
    try {
      if (hayVinculo) {
        await onGuardarVinculo(vinculo.dto);
        vinculoGuardado = true;
      }
      if (hayPersona) await onGuardarPersona(persona.dto);
      onClose();
    } catch (err) {
      const mensaje = mensajeDeError(err);
      setError(vinculoGuardado ? `El vínculo se guardó, pero los datos de la persona no: ${mensaje}` : mensaje);
      setGuardando(false);
    }
  }

  return (
    <AdminModalShell
      titulo="Editar vínculo"
      hint="Se guardan solo los campos que cambiaste."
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
        <div className="tit-section">
          <span className="tit-section-title">Vínculo con este inmueble</span>
          <div className="crud-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="vin-porcentaje">Porcentaje</label>
              <input
                id="vin-porcentaje"
                type="text"
                inputMode="decimal"
                className="form-input"
                value={porcentaje}
                onChange={(e) => setPorcentaje(e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="vin-rol">Rol</label>
              <select id="vin-rol" className="form-select" value={rol} onChange={(e) => setRol(e.target.value as RolTitular)}>
                {ROLES_TITULAR.map((r) => <option key={r.valor} value={r.valor}>{r.label}</option>)}
              </select>
            </div>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="vin-fuente">Fuente</label>
            <select id="vin-fuente" className="form-select" value={fuente} onChange={(e) => setFuente(e.target.value as FuenteTitular)}>
              {FUENTES.map((f) => <option key={f.valor} value={f.valor}>{f.label}</option>)}
            </select>
          </div>
          <AdminUnidadVinculo
            idPrefijo="vin"
            padrones={padrones}
            partidas={partidas}
            padron={padron}
            partida={partida}
            onPadron={setPadron}
            onPartida={setPartida}
          />
        </div>

        <div className="tit-section">
          <span className="tit-section-title">Datos de la persona</span>
          <div className="tit-notice">Los cambios en los datos de una persona impactan en todas sus caries.</div>
          <div className="form-field">
            <label className="form-label" htmlFor="vin-nombre">Nombre o razón social</label>
            <input id="vin-nombre" type="text" className="form-input" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
          <div className="crud-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="vin-tipo">Tipo de persona</label>
              <select id="vin-tipo" className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value as TipoTitular)}>
                {TIPOS_TITULAR.map((t) => <option key={t.valor} value={t.valor}>{t.label}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="vin-superv">Supervivencia</label>
              <select id="vin-superv" className="form-select" value={supervivencia} onChange={(e) => setSupervivencia(e.target.value as EstadoSupervivencia)}>
                {SUPERVIVENCIAS.map((s) => <option key={s.valor} value={s.valor}>{s.label}</option>)}
              </select>
            </div>
          </div>
          <div className="crud-row-2">
            <div className="form-field">
              <label className="form-label" htmlFor="vin-dni">DNI</label>
              <input id="vin-dni" type="text" inputMode="numeric" className="form-input" value={dni} onChange={(e) => setDni(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="vin-cuit">CUIT</label>
              <input id="vin-cuit" type="text" inputMode="numeric" className="form-input" value={cuit} onChange={(e) => setCuit(e.target.value)} />
            </div>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="vin-domicilio">Domicilio fiscal</label>
            <input id="vin-domicilio" type="text" className="form-input" value={domicilio} onChange={(e) => setDomicilio(e.target.value)} />
          </div>
        </div>

        {error && <div className="crud-error">{error}</div>}
      </div>
    </AdminModalShell>
  );
}
