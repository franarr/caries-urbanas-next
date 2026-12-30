/**
 * Réplica en TS de los colores de `app/admin/admin.css` (bloque `:root`).
 *
 * Existe solo para lo que no acepta `var(--...)`: las capas de MapLibre (`paint`) y los
 * marcadores. TIENEN QUE COINCIDIR con admin.css; `admin-tokens.test.ts` lo verifica.
 * En CSS y en componentes se usan siempre las variables, nunca estos valores.
 */
export const TOKENS = {
  '--tipo-carie': '#C2410C',
  '--tipo-vacancia': '#2563EB',
  '--tipo-patrimonio': '#0f766e',
  '--tipo-baja': '#9ca3af',
  '--accent': '#B5451B',
  '--surface': '#ffffff',
  '--border': '#e5e7eb',
} as const;

/** Los tipos de inmueble son dos. Patrimonio no es un tipo: es una marca que puede tener cualquiera de los dos. */
export type TipoInmueble = 'carie' | 'vacancia';

/** Colores disponibles: los dos tipos, el de la marca de patrimonio (aro) y el gris tenue de las bajas. */
export type ColorTipo = TipoInmueble | 'patrimonio' | 'baja';

export function tipoVisual(tipo: string | null | undefined): TipoInmueble {
  return tipo === 'vacancia' ? 'vacancia' : 'carie';
}

export function colorTipo(tipo: ColorTipo): string {
  return TOKENS[`--tipo-${tipo}`];
}
