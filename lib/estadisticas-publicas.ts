/** Estadísticas del mapa público. Lógica pura: sin DOM ni fetch, para poder probarla. */

export interface BarraZona {
  nombre: string;
  cantidad: number;
  /** Solo en la barra "Otras": cuántas zonas junta. */
  zonasAgrupadas?: number;
}

export const ZONAS_VISIBLES = 5;

/**
 * Las `max` zonas con más casos y, si hay más, una barra "Otras" que suma el resto. Empates por nombre,
 * para que el orden no cambie entre cargas. "Otras" va siempre al final, aunque sea más grande que alguna.
 */
export function topZonasConOtras(conteos: Readonly<Record<string, number>>, max = ZONAS_VISIBLES): BarraZona[] {
  const ordenadas = Object.entries(conteos)
    .filter(([, cantidad]) => cantidad > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es', { numeric: true }))
    .map(([nombre, cantidad]) => ({ nombre, cantidad }));

  if (ordenadas.length <= max) return ordenadas;

  const resto = ordenadas.slice(max);
  return [
    ...ordenadas.slice(0, max),
    {
      nombre: `Otras (${resto.length})`,
      cantidad: resto.reduce((suma, z) => suma + z.cantidad, 0),
      zonasAgrupadas: resto.length,
    },
  ];
}
