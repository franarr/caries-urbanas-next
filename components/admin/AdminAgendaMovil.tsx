'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Mail, MapPin, Phone, Search, SlidersHorizontal } from 'lucide-react';
import {
  TIPOS_CONTACTO,
  VINCULOS_CONTACTO,
  labelDe,
  type ContactoAgenda,
  type TipoContacto,
  type VinculoContacto,
} from '@/lib/api-admin';
import { enlaceContacto, enlaceMapaDomicilio, nroCarieCorto, type FiltrosAgenda } from '@/lib/agenda-contactos';
import { AdminModalShell } from './AdminModalShell';

/** Agenda de contactos en mobile (menos de 768px): barra fija, hoja de filtros y lista compacta. Los datos no se escriben en consola. */

const ICONOS: Record<string, typeof Phone> = { telefono: Phone, email: Mail, domicilio: MapPin };

interface BarraProps {
  q: string;
  onQ: (q: string) => void;
  /** Busca con Enter o con la lupa, nunca por tecla (cada resultado se audita). */
  onBuscar: (e: React.FormEvent) => void;
  activos: number;
  onAbrirFiltros: () => void;
  buscando: boolean;
}

export function AgendaBarraMovil({ q, onQ, onBuscar, activos, onAbrirFiltros, buscando }: BarraProps) {
  return (
    <div className="agenda-mbarra">
      <form className="agenda-mbarra-fila" onSubmit={onBuscar} role="search">
        <div className="agenda-mbusca">
          <input
            type="search"
            className="agenda-mbusca-input"
            placeholder="Nombre, teléfono, email o nota"
            aria-label="Buscar contacto"
            enterKeyHint="search"
            value={q}
            onChange={(e) => onQ(e.target.value)}
          />
          <button type="submit" className="agenda-mbusca-lupa" aria-label="Buscar" disabled={buscando}>
            <Search size={18} aria-hidden="true" />
          </button>
        </div>
        <button type="button" className="agenda-mfiltros" onClick={onAbrirFiltros} aria-label={activos > 0 ? `Filtros, ${activos} activos` : 'Filtros'}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>Filtros</span>
          {activos > 0 && <span className="agenda-mfiltros-num">{activos}</span>}
        </button>
      </form>
      <div className="agenda-mbarra-audit">Acceso auditado · Ley 25.326</div>
    </div>
  );
}

interface HojaProps {
  filtros: FiltrosAgenda;
  onCambio: <K extends keyof FiltrosAgenda>(k: K, v: FiltrosAgenda[K]) => void;
  onAplicar: (e: React.FormEvent) => void;
  onLimpiar: () => void;
  onClose: () => void;
}

/** Panel desde abajo con N° de carie, vínculo y tipo. "Aplicar" busca; "Limpiar" borra los tres y busca. */
export function AgendaFiltrosHoja({ filtros, onCambio, onAplicar, onLimpiar, onClose }: HojaProps) {
  return (
    <AdminModalShell
      titulo="Filtros"
      hoja
      onClose={onClose}
      onSubmit={(e) => { onAplicar(e); onClose(); }}
      acciones={() => (
        <>
          <button type="button" className="btn-outline" onClick={() => { onLimpiar(); onClose(); }}>Limpiar</button>
          <button type="submit" className="btn-main">Aplicar</button>
        </>
      )}
    >
      <div className="crud-form">
        <div className="form-field">
          <label className="form-label" htmlFor="agenda-f-nro">N° de carie</label>
          <input
            id="agenda-f-nro"
            type="text"
            inputMode="numeric"
            className="form-input"
            placeholder="Ej: 435"
            value={filtros.nroRelevamiento}
            onChange={(e) => onCambio('nroRelevamiento', e.target.value)}
          />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="agenda-f-vinculo">Vínculo</label>
          <select id="agenda-f-vinculo" className="form-select" value={filtros.vinculo} onChange={(e) => onCambio('vinculo', e.target.value as VinculoContacto | 'todos')}>
            <option value="todos">Todos los vínculos</option>
            {VINCULOS_CONTACTO.map((v) => <option key={v.valor} value={v.valor}>{v.label}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="agenda-f-tipo">Tipo de contacto</label>
          <select id="agenda-f-tipo" className="form-select" value={filtros.tipo} onChange={(e) => onCambio('tipo', e.target.value as TipoContacto | 'todos')}>
            <option value="todos">Todos los tipos</option>
            {TIPOS_CONTACTO.map((t) => <option key={t.valor} value={t.valor}>{t.label}</option>)}
          </select>
        </div>
      </div>
    </AdminModalShell>
  );
}

function ContactoFila({ c }: { c: ContactoAgenda }) {
  const [copiado, setCopiado] = useState(false);
  const [notaAbierta, setNotaAbierta] = useState(false);
  const [notaDesborda, setNotaDesborda] = useState(false);
  const notaRef = useRef<HTMLParagraphElement>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current); }, []);

  // "Ver más" solo si la nota no entra en una línea.
  useLayoutEffect(() => {
    const el = notaRef.current;
    if (el && !notaAbierta) setNotaDesborda(el.scrollWidth > el.clientWidth + 1);
  }, [c.nota, notaAbierta]);

  const Icono = ICONOS[c.tipo] ?? MapPin;
  const esDomicilio = c.tipo === 'domicilio';
  const href = esDomicilio ? enlaceMapaDomicilio(c.valor) : enlaceContacto(c.tipo, c.valor);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(c.valor);
      setCopiado(true);
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => setCopiado(false), 1800);
    } catch {
      // Sin permiso de portapapeles no pasa nada: el valor sigue a la vista.
    }
  };

  const contenido = (
    <>
      <Icono className="agenda-item-icono" size={18} aria-hidden="true" />
      <span className="agenda-item-valor-texto">{c.valor}</span>
    </>
  );

  return (
    <li className="agenda-item">
      <div className="agenda-item-top">
        <strong className="agenda-item-nombre">{c.nombre}</strong>
        <span className="pill pill-chica">{labelDe(VINCULOS_CONTACTO, c.vinculo)}</span>
      </div>

      <div className="agenda-item-contacto">
        {href ? (
          <a
            className="agenda-item-valor"
            href={href}
            {...(esDomicilio ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {contenido}
          </a>
        ) : (
          <span className="agenda-item-valor agenda-item-valor-plano">{contenido}</span>
        )}
        <button type="button" className="agenda-item-copiar" onClick={copiar} aria-label={copiado ? 'Copiado' : 'Copiar contacto'}>
          {copiado ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
        </button>
      </div>

      <Link href={`/admin?caso=${c.relevamiento_id}`} className="agenda-item-carie">
        <span className="agenda-item-carie-nro">{nroCarieCorto(c.nro_relevamiento)}</span>
        <span className="agenda-item-carie-dir"> · {c.direccion ?? 'Sin dirección'}</span>
      </Link>

      {c.nota && (
        <div className={notaAbierta ? 'agenda-item-nota agenda-item-nota-abierta' : 'agenda-item-nota'}>
          <p ref={notaRef} className="agenda-item-nota-texto">{c.nota}</p>
          {(notaDesborda || notaAbierta) && (
            <button type="button" className="agenda-nota-toggle" onClick={() => setNotaAbierta((a) => !a)} aria-expanded={notaAbierta}>
              {notaAbierta ? 'Ver menos' : 'Ver más'}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function AgendaListaMovil({ items }: { items: ContactoAgenda[] }) {
  return (
    <ul className="agenda-lista">
      {items.map((c) => <ContactoFila key={c.id} c={c} />)}
    </ul>
  );
}
