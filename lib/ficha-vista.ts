/** Lógica pura de la ficha del caso: textos de la carátula y link a la ubicación. Sin React. */

/** Número de caso con ceros a la izquierda: 45 → "#0045". */
export function formatearNroCaso(nro: number | null | undefined): string {
  return nro != null ? `#${String(nro).padStart(4, '0')}` : '#0000';
}

/**
 * Línea bajo el título: "tipo · vecinal, distrito". El distrito es el de descentralización.
 * Lo que no hay se omite, sin separadores sueltos.
 */
export function lineaUbicacion(p: { tipo: string; patrimonio?: string | null; vecinal?: string | null; distrito?: string | null }): string {
  const zona = [p.vecinal, p.distrito].filter((x): x is string => Boolean(x && x.trim())).join(', ');
  return [p.tipo, p.patrimonio ? `Patrimonio: ${p.patrimonio}` : null, zona || null].filter(Boolean).join(' · ');
}

/** Abre la ubicación en una pestaña nueva. Solo se usa en un clic de la persona. */
export function urlUbicacion(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}
