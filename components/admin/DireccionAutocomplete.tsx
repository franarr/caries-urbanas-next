'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { MAPBOX_TOKEN, MIN_CARACTERES_BUSQUEDA, buscarDirecciones, type SugerenciaDireccion } from '@/lib/geocodificacion';

interface DireccionAutocompleteProps {
  id: string;
  value: string;
  onChange: (texto: string) => void;
  /** Al elegir una sugerencia: el campo ya quedó con `s.direccion`; el pin va a `s.lat`/`s.lng`. */
  onSelect: (s: SugerenciaDireccion) => void;
  placeholder?: string;
}

/**
 * Campo "Dirección" con sugerencias de Mapbox mientras se escribe. Sin token es un input común.
 * Solo busca cuando el cambio viene del teclado: si la dirección la completa el mapa, no abre la lista.
 */
export function DireccionAutocomplete({ id, value, onChange, onSelect, placeholder }: DireccionAutocompleteProps) {
  const listaId = useId();
  const [sugerencias, setSugerencias] = useState<SugerenciaDireccion[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);
  const [cargando, setCargando] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const esperaRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelar = () => {
    if (esperaRef.current) clearTimeout(esperaRef.current);
    abortRef.current?.abort();
    setCargando(false);
  };

  useEffect(() => () => {
    if (esperaRef.current) clearTimeout(esperaRef.current);
    abortRef.current?.abort();
  }, []);

  /** Busca con una espera de 300 ms desde la última tecla; cada búsqueda nueva aborta la anterior. */
  const buscar = (texto: string) => {
    cancelar();
    if (texto.trim().length < MIN_CARACTERES_BUSQUEDA) {
      setSugerencias([]);
      setAbierto(false);
      return;
    }
    esperaRef.current = setTimeout(() => {
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setCargando(true);
      buscarDirecciones(texto, ctrl.signal)
        .then((r) => {
          if (ctrl.signal.aborted) return;
          setSugerencias(r);
          setActivo(-1);
          setAbierto(r.length > 0);
        })
        .catch(() => {
          // Abortada o sin respuesta: la dirección se puede seguir escribiendo a mano.
          if (!ctrl.signal.aborted) setSugerencias([]);
        })
        .finally(() => {
          if (abortRef.current === ctrl) setCargando(false);
        });
    }, 300);
  };

  if (!MAPBOX_TOKEN) {
    return (
      <input id={id} type="text" className="form-input" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    );
  }

  const elegir = (s: SugerenciaDireccion) => {
    cancelar();
    setSugerencias([]);
    setAbierto(false);
    onChange(s.direccion);
    onSelect(s);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!abierto || sugerencias.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActivo((i) => (i + 1) % sugerencias.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActivo((i) => (i <= 0 ? sugerencias.length - 1 : i - 1));
    } else if (e.key === 'Enter' && activo >= 0) {
      // Sin esto, Enter enviaría el formulario del modal.
      e.preventDefault();
      elegir(sugerencias[activo]);
    } else if (e.key === 'Escape') {
      // Que Escape cierre la lista y no el modal.
      e.stopPropagation();
      setAbierto(false);
    }
  };

  return (
    <div className="dir-autocomplete">
      <input
        id={id}
        type="text"
        className="form-input"
        placeholder={placeholder}
        value={value}
        autoComplete="off"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={listaId}
        aria-autocomplete="list"
        aria-activedescendant={abierto && activo >= 0 ? `${listaId}-${activo}` : undefined}
        onChange={(e) => {
          onChange(e.target.value);
          buscar(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => sugerencias.length > 0 && setAbierto(true)}
        onBlur={() => setAbierto(false)}
      />
      {cargando && <Loader2 className="dir-autocomplete-spinner" size={16} aria-hidden />}
      {abierto && (
        <ul id={listaId} role="listbox" className="dir-autocomplete-lista">
          {sugerencias.map((s, i) => (
            <li
              key={s.id}
              id={`${listaId}-${i}`}
              role="option"
              aria-selected={i === activo}
              className="dir-autocomplete-opcion"
              // mousedown: el click llegaría después del blur, con la lista ya cerrada.
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(s);
              }}
              onMouseEnter={() => setActivo(i)}
            >
              <MapPin size={14} aria-hidden />
              <span>
                <span className="dir-autocomplete-principal">{s.direccion}</span>
                <span className="dir-autocomplete-detalle">{s.detalle}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
