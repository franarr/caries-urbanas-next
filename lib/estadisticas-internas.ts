/**
 * Estadísticas internas del panel (`/admin/estadisticas`, §8.1c). Lógica pura: sin DOM ni fetch, para
 * poder probarla. El backend manda solo conteos; acá se les pone nombre legible y se arman las barras.
 */
import {
  ESTADOS_DENUNCIA,
  ESTADOS_REGISTRO,
  labelDe,
  campoPendienteLabel,
  categoriaExpedienteLabel,
  motivoBajaLabel,
  type ConteoEstadistica,
  type EstadisticasInternas,
} from './api-admin';

/** Lo que el backend manda cuando la clave es nula (casos sin vecinal, sin distrito…). */
export const SIN_DATO = 'sin dato';

const TIPO_LABEL: Record<string, string> = { carie: 'Carie urbana', vacancia: 'Vacancia' };

const PROTECCION_LABEL: Record<string, string> = {
  ninguno: 'No catalogado',
  parcial: 'Protección parcial',
  cautelar: 'Protección cautelar',
  integral: 'Protección integral',
  monumento: 'Monumento',
};

function capitalizar(s: string): string {
  return s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

/** Cómo se nombra cada clave de cada eje. "sin dato" se muestra igual en todos. */
const ETIQUETAS: Record<EjeEstadistica, (clave: string) => string> = {
  por_tipo: (c) => TIPO_LABEL[c] ?? c,
  por_estado: (c) => labelDe(ESTADOS_REGISTRO, c),
  por_distrito: capitalizar,
  por_vecinal: capitalizar,
  por_zona_inmobiliaria: (c) => `Zona ${c}`,
  por_proteccion_patrimonial: (c) => PROTECCION_LABEL[c] ?? c,
  pendientes_por_campo: campoPendienteLabel,
  bajas_por_motivo: motivoBajaLabel,
  expedientes_por_categoria: categoriaExpedienteLabel,
  aportes_por_estado: (c) => labelDe(ESTADOS_DENUNCIA, c),
};

export type EjeEstadistica = Exclude<keyof EstadisticasInternas, 'generado_en' | 'totales'>;

export interface BarraEstadistica {
  clave: string;
  etiqueta: string;
  cantidad: number;
  /** 0–100, relativo a la barra más larga del bloque (no al total): es el ancho de la barra. */
  ancho: number;
  /** "12%" del total del bloque. */
  porcentaje: string;
}

/**
 * Barras de un eje, en el orden que manda el backend (mayor a menor). Con `max`, las primeras y una barra
 * "Otras (N)" que suma el resto; "sin dato" va siempre al final, para que no se confunda con un valor real.
 */
export function barrasDe(eje: EjeEstadistica, conteos: readonly ConteoEstadistica[], max?: number): BarraEstadistica[] {
  const conDato = conteos.filter((c) => c.clave !== SIN_DATO && c.cantidad > 0);
  const sinDato = conteos.filter((c) => c.clave === SIN_DATO && c.cantidad > 0);
  const etiquetar = ETIQUETAS[eje];

  let filas: { clave: string; etiqueta: string; cantidad: number }[] = conDato.map((c) => ({ clave: c.clave, etiqueta: etiquetar(c.clave), cantidad: c.cantidad }));
  if (max != null && filas.length > max) {
    const resto = filas.slice(max);
    filas = [...filas.slice(0, max), { clave: '__otras', etiqueta: `Otras (${resto.length})`, cantidad: resto.reduce((s, f) => s + f.cantidad, 0) }];
  }
  filas.push(...sinDato.map((c) => ({ clave: c.clave, etiqueta: 'Sin dato', cantidad: c.cantidad })));

  const total = filas.reduce((s, f) => s + f.cantidad, 0);
  const mayor = Math.max(0, ...filas.map((f) => f.cantidad));
  return filas.map((f) => ({
    ...f,
    ancho: mayor === 0 ? 0 : Math.round((f.cantidad / mayor) * 100),
    porcentaje: total === 0 ? '0%' : `${Math.round((f.cantidad / total) * 100)}%`,
  }));
}

/** "37 (10%)" sobre los vigentes; sin vigentes, solo la cantidad. */
export function cantidadSobre(cantidad: number, total: number): string {
  if (total <= 0) return String(cantidad);
  return `${cantidad} (${Math.round((cantidad / total) * 100)}%)`;
}
