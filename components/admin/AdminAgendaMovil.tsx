'use client';

import React, { useEffect, useRef, useState } from 'react';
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
import { enlaceContacto, enlaceMapaDomicilio, lineaCarie, nroCarieCorto, type FiltrosAgenda } from '@/lib/agenda-contactos';
import { AdminModalShell } from './AdminModalShell';
import { AdminNotaLinea } from './AdminAgendaCelda';

/** Agenda de contactos en mobile (hasta 768px): barra fija, hoja de filtros y lista compacta. Los datos no se escriben en consola. */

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
            placeholder="Buscar contacto"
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

function GrupoChips<T extends string>({ titulo, valor, opciones, onElegir }: {
  titulo: string;
  valor: T | 'todos';
  opciones: { valor: T; label: string }[];
  onElegir: (v: T | 'todos') => void;
}) {
  const todas: { valor: T | 'todos'; label: string }[] = [{ valor: 'todos', label: 'Todos' }, ...opciones];
  return (
    <section className="agenda-hoja-seccion">
      <h3 className="agenda-hoja-titulo">{titulo}</h3>
      <div className="agenda-chips" role="radiogroup" aria-label={titulo}>
        {todas.map((o) => (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={valor === o.valor}
            className={`filter-chip${valor === o.valor ? ' active' : ''}`}
            onClick={() => onElegir(o.valor)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </section>
  );
}

interface HojaProps {
  filtros: FiltrosAgenda;
  onCambio: <K extends keyof FiltrosAgenda>(k: K, v: FiltrosAgenda[K]) => void;
  /** Busca con lo elegido. Devuelve `false` si algún filtro es inválido (la hoja queda abierta y muestra el aviso). */
  onAplicar: (e: React.FormEvent) => boolean;
  onClose: () => void;
  error: string | null;
}

/** Panel desde abajo con N° de carie y chips de vínculo y tipo. Nada se busca hasta tocar "Aplicar"; "Limpiar" solo borra lo elegido. */
export function AgendaFiltrosHoja({ filtros, onCambio, onAplicar, onClose, error }: HojaProps) {
  const limpiar = () => {
    onCambio('nroRelevamiento', '');
    onCambio('vinculo', 'todos');
    onCambio('tipo', 'todos');
  };
  return (
    <AdminModalShell
      titulo="Filtros"
      hoja
      onClose={onClose}
      onSubmit={(e) => { if (onAplicar(e)) onClose(); }}
      acciones={() => (
        <>
          <button type="button" className="btn-outline" onClick={limpiar}>Limpiar</button>
          <button type="submit" className="btn-main">Aplicar</button>
        </>
      )}
    >
      <div className="crud-form agenda-hoja">
        <section className="agenda-hoja-seccion">
          <label className="agenda-hoja-titulo" htmlFor="agenda-f-nro">N° de carie</label>
          <input
            id="agenda-f-nro"
            type="text"
            inputMode="numeric"
            className="form-input"
            placeholder="Ej: 435"
            value={filtros.nroRelevamiento}
            onChange={(e) => onCambio('nroRelevamiento', e.target.value)}
          />
        </section>
        <GrupoChips<VinculoContacto> titulo="Vínculo" valor={filtros.vinculo} opciones={VINCULOS_CONTACTO} onElegir={(v) => onCambio('vinculo', v)} />
        <GrupoChips<TipoContacto> titulo="Tipo de contacto" valor={filtros.tipo} opciones={TIPOS_CONTACTO} onElegir={(v) => onCambio('tipo', v)} />
        {error && <div className="text-error-inline" role="alert">{error}</div>}
      </div>
    </AdminModalShell>
  );
}

function ContactoFila({ c, onVerNota }: { c: ContactoAgenda; onVerNota: (c: ContactoAgenda) => void }) {
  const [copiado, setCopiado] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current); }, []);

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

      <Link href={`/admin?caso=${c.relevamiento_id}`} className="agenda-item-carie" title={lineaCarie(c.nro_relevamiento, c.direccion)}>
        <span className="agenda-item-carie-nro">{nroCarieCorto(c.nro_relevamiento)}</span> · {c.direccion ?? 'Sin dirección'}
      </Link>

      {c.nota && (
        <div className="agenda-item-nota">
          <AdminNotaLinea nota={c.nota} onVerMas={() => onVerNota(c)} />
        </div>
      )}
    </li>
  );
}

export function AgendaListaMovil({ items, onVerNota }: { items: ContactoAgenda[]; onVerNota: (c: ContactoAgenda) => void }) {
  return (
    <ul className="agenda-lista">
      {items.map((c) => <ContactoFila key={c.id} c={c} onVerNota={onVerNota} />)}
    </ul>
  );
}
