'use client';

import { parsearSeleccion } from '@/lib/filtros-listado';

interface AdminSeleccionCasosProps {
  id: string;
  valor: string;
  onChange: (valor: string) => void;
  /** Desktop: va en la barra de filtros, sin etiqueta visible (la reemplaza el placeholder). */
  compacto?: boolean;
}

/**
 * Selección múltiple (pedido del equipo): ver solo los casos elegidos por número y ocultar el resto, en
 * el mapa y en la lista. Acepta "12, 40-45, 431". Mientras el texto tenga un error, no filtra.
 */
export function AdminSeleccionCasos({ id, valor, onChange, compacto = false }: AdminSeleccionCasosProps) {
  const { error, nros } = parsearSeleccion(valor);
  const ayuda = error ?? (nros && nros.length > 0 ? `${nros.length} ${nros.length === 1 ? 'caso elegido' : 'casos elegidos'}` : null);
  return (
    <div className={`form-field seleccion-casos${compacto ? ' seleccion-casos--compacto' : ''}`}>
      <label className={compacto ? 'sr-only' : 'form-label'} htmlFor={id}>Ver solo estos casos</label>
      <div className="seleccion-casos-campo">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          className={compacto ? 'clean-input' : 'form-input'}
          placeholder={compacto ? 'Casos: 12, 40-45' : 'Ej: 12, 40-45, 431'}
          title="Números de caso separados por coma; un guion indica un rango"
          value={valor}
          aria-invalid={error != null}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {valor && (
          <button type="button" className="chip-remove-btn" onClick={() => onChange('')} aria-label="Quitar la selección">×</button>
        )}
      </div>
      {ayuda && (
        <span id={`${id}-ayuda`} className={`nota-campo${error ? ' texto-error' : ''}`}>{ayuda}</span>
      )}
    </div>
  );
}
