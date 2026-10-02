'use client';

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { filtrarOpciones, moverActivo, type OpcionFiltro } from '@/lib/combobox-filtro';

interface AdminFiltroComboProps {
  /** Texto del chip: "Distrito". */
  etiqueta: string;
  /** Título completo, para el panel y el lector de pantalla: "Distrito de descentralización". */
  titulo: string;
  /** Valor elegido; `todos` es "sin filtro". */
  valor: string;
  /** Opciones, sin la de "todos": esa la agrega el componente. */
  opciones: OpcionFiltro[];
  todosLabel: string;
  onChange: (valor: string) => void;
}

/**
 * Selector con buscador para listas largas (87 vecinales): se escribe y filtra.
 * Teclado: ↓/↑ mueven, Enter elige, Esc cierra y devuelve el foco al chip. Solo desktop:
 * en mobile se usa el `<select>` nativo (ver `.filtro-combo` / `.filtro-nativo` en admin.css).
 */
export function AdminFiltroCombo({ etiqueta, titulo, valor, opciones, todosLabel, onChange }: AdminFiltroComboProps) {
  const id = useId();
  const listaId = `${id}-lista`;
  const [abierto, setAbierto] = useState(false);
  const [consulta, setConsulta] = useState('');
  const [activo, setActivo] = useState(0);
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const entrada = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const todas = useMemo<OpcionFiltro[]>(() => [{ valor: 'todos', etiqueta: todosLabel }, ...opciones], [opciones, todosLabel]);
  const visibles = useMemo(() => filtrarOpciones(todas, consulta), [todas, consulta]);
  const elegida = todas.find((o) => o.valor === valor) ?? todas[0];
  const idOpcion = (i: number) => `${id}-op-${i}`;

  const abrir = () => {
    setConsulta('');
    setActivo(Math.max(0, todas.findIndex((o) => o.valor === valor)));
    setAbierto(true);
  };
  const cerrar = (devolverFoco: boolean) => {
    setAbierto(false);
    if (devolverFoco) boton.current?.focus();
  };
  const elegir = (o: OpcionFiltro) => {
    onChange(o.valor);
    cerrar(true);
  };

  // El panel es `position: fixed` y se ubica junto al chip: así el `overflow: hidden` de la tabla no lo recorta.
  // Las coordenadas se fijan como variables CSS (sin style en el JSX).
  useLayoutEffect(() => {
    if (!abierto || !panel.current || !boton.current) return;
    const r = boton.current.getBoundingClientRect();
    const ancho = panel.current.offsetWidth;
    const izquierda = Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8));
    panel.current.style.setProperty('--combo-top', `${r.bottom + 4}px`);
    panel.current.style.setProperty('--combo-left', `${izquierda}px`);
  }, [abierto]);

  // Al hacer scroll o cambiar el tamaño de la ventana se cierra: un panel fijo quedaría desfasado del chip.
  useEffect(() => {
    if (!abierto) return;
    const alResize = () => setAbierto(false);
    // El scroll de la propia lista de opciones no cuenta: solo el de la página.
    const alScroll = (e: Event) => {
      if (panel.current?.contains(e.target as Node)) return;
      setAbierto(false);
    };
    window.addEventListener('resize', alResize);
    window.addEventListener('scroll', alScroll, true);
    return () => {
      window.removeEventListener('resize', alResize);
      window.removeEventListener('scroll', alScroll, true);
    };
  }, [abierto]);

  // Al abrir, el foco va al buscador.
  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);

  // Un clic afuera cierra.
  useEffect(() => {
    if (!abierto) return;
    const alClic = (e: MouseEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener('mousedown', alClic);
    return () => document.removeEventListener('mousedown', alClic);
  }, [abierto]);

  // La opción activa siempre a la vista.
  useEffect(() => {
    if (abierto) document.getElementById(idOpcion(activo))?.scrollIntoView({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto, activo]);

  const alTeclear = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActivo((a) => moverActivo(a, e.key === 'ArrowDown' ? 1 : -1, visibles.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const o = visibles[activo];
      if (o) elegir(o);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cerrar(true);
    } else if (e.key === 'Tab') {
      setAbierto(false);
    }
  };

  const filtrado = valor !== 'todos';

  return (
    <div className="filtro-combo" ref={raiz}>
      <button
        ref={boton}
        type="button"
        className={`clean-select filtro-combo-btn${filtrado ? ' activo' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-controls={abierto ? listaId : undefined}
        aria-label={`${titulo}: ${elegida.etiqueta}`}
        onClick={() => (abierto ? cerrar(false) : abrir())}
        onKeyDown={(e) => {
          if (!abierto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            abrir();
          }
        }}
      >
        {etiqueta}: {elegida.etiqueta}
      </button>

      {abierto && (
        <div className="filtro-combo-panel" ref={panel}>
          <div className="filtro-combo-titulo">{titulo}</div>
          <input
            ref={entrada}
            type="text"
            className="clean-input"
            role="combobox"
            aria-expanded="true"
            aria-controls={listaId}
            aria-autocomplete="list"
            aria-activedescendant={visibles.length ? idOpcion(activo) : undefined}
            aria-label={`Buscar en ${titulo}`}
            placeholder="Escribí para buscar…"
            value={consulta}
            onChange={(e) => {
              setConsulta(e.target.value);
              setActivo(0);
            }}
            onKeyDown={alTeclear}
          />
          <ul id={listaId} role="listbox" aria-label={titulo} className="filtro-combo-lista">
            {visibles.map((o, i) => (
              <li
                key={o.valor}
                id={idOpcion(i)}
                role="option"
                aria-selected={o.valor === valor}
                className={`filtro-combo-opcion${i === activo ? ' activa' : ''}`}
                onMouseEnter={() => setActivo(i)}
                // mousedown solo evita que el buscador pierda el foco; la elección es con click (teclado, mouse y toque)
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(o)}
              >
                <span>{o.valor === valor ? '✓ ' : ''}{o.etiqueta}</span>
                {o.cantidad != null && <span className="filtro-combo-cant">{o.cantidad}</span>}
              </li>
            ))}
          </ul>
          {visibles.length === 0 && <div className="filtro-combo-vacio" role="status">Sin resultados</div>}
        </div>
      )}
    </div>
  );
}
