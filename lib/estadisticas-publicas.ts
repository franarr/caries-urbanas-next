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

// ─── "Actualizado: mes año" ───────────────────────────────────────────────────

/** Los casos del geojson público: de cada uno solo se lee `properties.actualizado_en`. */
interface CasoConFecha {
  properties?: { actualizado_en?: string | null } | null;
}

const ZONA_HORARIA = 'America/Argentina/Buenos_Aires';

/** La fecha de actualización más reciente entre los casos, o null si ninguno trae una fecha legible. */
export function ultimaActualizacion(casos: readonly CasoConFecha[]): Date | null {
  let masReciente: number | null = null;
  for (const caso of casos) {
    const bruto = caso.properties?.actualizado_en;
    if (!bruto) continue;
    const marca = Date.parse(bruto);
    if (!Number.isNaN(marca) && (masReciente === null || marca > masReciente)) masReciente = marca;
  }
  return masReciente === null ? null : new Date(masReciente);
}

/** "Actualizado: octubre 2026", con el mes en hora argentina; null si los datos no traen fecha (se quita el texto). */
export function textoActualizado(casos: readonly CasoConFecha[]): string | null {
  const fecha = ultimaActualizacion(casos);
  if (!fecha) return null;
  const partes = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: ZONA_HORARIA }).formatToParts(fecha);
  const mes = partes.find((p) => p.type === 'month')?.value;
  const anio = partes.find((p) => p.type === 'year')?.value;
  return mes && anio ? `Actualizado: ${mes} ${anio}` : null;
}

// ─── Tarjetas del Observatorio: vacancias y patrimoniales ─────────────────────

/** Los casos del geojson público: de cada uno solo se leen `properties.tipo` y `properties.patrimonio`. */
interface CasoConTipo {
  properties?: { tipo?: string | null; patrimonio?: boolean | null } | null;
}

/** Cuántos casos son vacancias (`tipo: "vacancia"`). */
export function contarVacancias(casos: readonly CasoConTipo[]): number {
  return casos.filter((c) => c.properties?.tipo === 'vacancia').length;
}

/** Cuántos casos son patrimoniales: patrimonio es una marca que puede tener una carie o una vacancia. */
export function contarPatrimoniales(casos: readonly CasoConTipo[]): number {
  return casos.filter((c) => c.properties?.patrimonio === true).length;
}
