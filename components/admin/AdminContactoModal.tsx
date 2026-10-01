'use client';

import React, { useState } from 'react';
import {
  TIPOS_CONTACTO,
  VINCULOS_CONTACTO,
  mensajeDeError,
  type Contacto,
  type CrearContactoDto,
  type EditarContactoDto,
  type TipoContacto,
  type VinculoContacto,
} from '@/lib/api-admin';
import { AdminModalShell } from './AdminModalShell';

interface AdminContactoModalProps {
  /** Personas vinculadas a ESTA carie: un contacto con titular tiene que ser de una de ellas. */
  personas: { titular_id: number; nombre: string }[];
  /** Sin `contacto` es un alta; con `contacto`, una edición. */
  contacto?: Contacto;
  onCrear: (dto: CrearContactoDto) => Promise<unknown>;
  onEditar: (id: number, dto: EditarContactoDto) => Promise<unknown>;
  onClose: () => void;
}

const OTRA_PERSONA = 'otra';

export function AdminContactoModal({ personas, contacto, onCrear, onEditar, onClose }: AdminContactoModalProps) {
  const editando = contacto !== undefined;
  const sinTitular = editando && contacto.titular_id == null;

  const [destinatario, setDestinatario] = useState<string>(personas[0] ? String(personas[0].titular_id) : OTRA_PERSONA);
  const [nombre, setNombre] = useState(sinTitular ? contacto.nombre : '');
  const [vinculo, setVinculo] = useState<VinculoContacto>((contacto?.vinculo as VinculoContacto | undefined) ?? 'otro');
  const [tipo, setTipo] = useState<TipoContacto>((contacto?.tipo as TipoContacto | undefined) ?? 'telefono');
  const [valor, setValor] = useState(contacto?.valor ?? '');
  const [nota, setNota] = useState(contacto?.nota ?? '');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const pideNombre = editando ? sinTitular : destinatario === OTRA_PERSONA;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    setError(null);

    const valorLimpio = valor.trim();
    const nombreLimpio = nombre.trim();
    if (pideNombre && !nombreLimpio) { setError('Un contacto sin titular necesita un nombre.'); return; }
    if (!valorLimpio) { setError('Ingresá el dato de contacto.'); return; }
    const notaLimpia = nota.trim();

    setGuardando(true);
    try {
      if (editando) {
        // Edición: solo lo que cambió. `nota: null` borra la nota.
        const dto: EditarContactoDto = {};
        if (sinTitular && nombreLimpio !== contacto.nombre) dto.nombre = nombreLimpio;
        if (vinculo !== contacto.vinculo) dto.vinculo = vinculo;
        if (tipo !== contacto.tipo) dto.tipo = tipo;
        if (valorLimpio !== contacto.valor) dto.valor = valorLimpio;
        if (notaLimpia !== (contacto.nota ?? '')) dto.nota = notaLimpia || null;
        if (Object.keys(dto).length === 0) {
          setError('No cambiaste ningún dato.');
          setGuardando(false);
          return;
        }
        await onEditar(contacto.id, dto);
      } else {
        await onCrear({
          ...(pideNombre ? { nombre: nombreLimpio } : { titular_id: Number(destinatario) }),
          vinculo,
          tipo,
          valor: valorLimpio,
          ...(notaLimpia && { nota: notaLimpia }),
        });
      }
      onClose();
    } catch (err) {
      setError(mensajeDeError(err));
      setGuardando(false);
    }
  }

  return (
    <AdminModalShell
      titulo={editando ? 'Editar contacto' : 'Agregar contacto'}
      hint={editando ? 'Se guardan solo los campos que cambiaste.' : 'El contacto es de un titular de este inmueble o de otra persona, con su nombre.'}
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={handleSubmit}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-black" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </>
      )}
    >
      <div className="crud-form">
        {editando && !sinTitular && (
          <div className="form-field">
            <span className="form-label">Contacto de</span>
            <span>{contacto.nombre}</span>
          </div>
        )}

        {!editando && (
          <div className="form-field">
            <label className="form-label" htmlFor="con-destinatario">Contacto de</label>
            <select id="con-destinatario" className="form-select" value={destinatario} onChange={(e) => setDestinatario(e.target.value)}>
              {personas.map((p) => <option key={p.titular_id} value={String(p.titular_id)}>{p.nombre}</option>)}
              <option value={OTRA_PERSONA}>Otra persona (con nombre)</option>
            </select>
          </div>
        )}

        {pideNombre && (
          <div className="form-field">
            <label className="form-label" htmlFor="con-nombre">Nombre</label>
            <input id="con-nombre" type="text" className="form-input" placeholder="Ej: Vecina del 1236" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </div>
        )}

        <div className="crud-row-2">
          <div className="form-field">
            <label className="form-label" htmlFor="con-vinculo">Vínculo</label>
            <select id="con-vinculo" className="form-select" value={vinculo} onChange={(e) => setVinculo(e.target.value as VinculoContacto)}>
              {VINCULOS_CONTACTO.map((v) => <option key={v.valor} value={v.valor}>{v.label}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="con-tipo">Tipo</label>
            <select id="con-tipo" className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value as TipoContacto)}>
              {TIPOS_CONTACTO.map((t) => <option key={t.valor} value={t.valor}>{t.label}</option>)}
            </select>
          </div>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="con-valor">Dato de contacto</label>
          <input id="con-valor" type="text" className="form-input" placeholder="Teléfono, email o domicilio" value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor="con-nota">Nota</label>
          <input id="con-nota" type="text" className="form-input" placeholder="Opcional" value={nota} onChange={(e) => setNota(e.target.value)} />
        </div>

        {error && <div className="crud-error">{error}</div>}
      </div>
    </AdminModalShell>
  );
}
