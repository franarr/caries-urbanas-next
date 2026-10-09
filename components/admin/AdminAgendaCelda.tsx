'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Mail, MapPin, Phone } from 'lucide-react';
import { enlaceContacto, notaEsLarga } from '@/lib/agenda-contactos';

const ICONOS: Record<string, typeof Phone> = { telefono: Phone, email: Mail, domicilio: MapPin };

/**
 * Valor de un contacto de la agenda: ícono según el tipo, link `tel:` / `mailto:` cuando el valor sirve
 * y un botón para copiar. Los datos no se escriben en consola.
 */
export function AdminContactoValor({ tipo, valor }: { tipo: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current); }, []);

  const Icono = ICONOS[tipo] ?? MapPin;
  const href = enlaceContacto(tipo, valor);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => setCopiado(false), 1800);
    } catch {
      // Sin permiso de portapapeles el botón no hace nada: el valor sigue a la vista para copiarlo a mano.
    }
  };

  return (
    <div className="agenda-valor">
      <Icono className="agenda-valor-icono" size={16} aria-hidden="true" />
      {href ? (
        <a className="agenda-valor-texto agenda-valor-link" href={href}>{valor}</a>
      ) : (
        <span className="agenda-valor-texto">{valor}</span>
      )}
      <button type="button" className="agenda-copiar" onClick={copiar} aria-label={copiado ? 'Copiado' : 'Copiar contacto'} title={copiado ? 'Copiado' : 'Copiar'}>
        {copiado ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Nota de un contacto: dos líneas como máximo, con "Ver más" para expandir cuando no entra. */
export function AdminNotaExpandible({ nota }: { nota: string | null }) {
  const [abierta, setAbierta] = useState(false);
  if (!nota) return <span className="text-muted-inline">—</span>;
  const larga = notaEsLarga(nota);
  return (
    <div className="agenda-nota">
      <p className={abierta ? 'agenda-nota-texto' : 'agenda-nota-texto agenda-nota-corta'}>{nota}</p>
      {larga && (
        <button type="button" className="agenda-nota-toggle" onClick={() => setAbierta((a) => !a)} aria-expanded={abierta}>
          {abierta ? 'Ver menos' : 'Ver más'}
        </button>
      )}
    </div>
  );
}
