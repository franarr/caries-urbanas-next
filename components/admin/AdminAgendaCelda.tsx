'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Copy, Mail, MapPin, Phone } from 'lucide-react';
import { enlaceContacto } from '@/lib/agenda-contactos';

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

/**
 * Nota de un contacto en la lista: siempre una línea, truncada con puntos suspensivos. Si no entra completa aparece
 * "Ver más", que abre la nota entera en un panel aparte (`onVerMas`).
 */
export function AdminNotaLinea({ nota, onVerMas }: { nota: string | null; onVerMas: () => void }) {
  const texto = useRef<HTMLParagraphElement>(null);
  const [desborda, setDesborda] = useState(false);

  useLayoutEffect(() => {
    const el = texto.current;
    if (!el) return;
    const medir = () => setDesborda(el.scrollWidth > el.clientWidth + 1);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [nota]);

  if (!nota) return <span className="text-muted-inline">—</span>;
  return (
    <div className="agenda-nota">
      <p ref={texto} className="agenda-nota-texto agenda-nota-linea">{nota}</p>
      {desborda && (
        <button type="button" className="agenda-nota-toggle" onClick={onVerMas}>Ver más</button>
      )}
    </div>
  );
}
