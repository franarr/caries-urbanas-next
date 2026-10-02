/**
 * Réplica en TS de los colores de `app/admin/admin.css` (bloque `:root`).
 *
 * Existe solo para lo que no acepta `var(--...)`: las capas de MapLibre (`paint`) y los
 * marcadores. TIENEN QUE COINCIDIR con admin.css; `admin-tokens.test.ts` lo verifica.
 * En CSS y en componentes se usan siempre las variables, nunca estos valores.
 */
export const TOKENS = {
  '--tipo-carie': '#1f2937',
  '--tipo-vacancia': '#64748b',
  '--tipo-patrimonio': '#0f766e',
  '--accent': '#B5451B',
  '--surface': '#ffffff',
  '--border': '#e5e7eb',
} as const;

export type TipoInmueble = 'carie' | 'vacancia' | 'patrimonio';

/** Patrimonio gana sobre el tipo: así lo muestran la leyenda, los chips y las pastillas. */
export function tipoVisual(tipo: string | null | undefined, patrimonio: boolean | null | undefined): TipoInmueble {
  if (patrimonio) return 'patrimonio';
  return tipo === 'vacancia' ? 'vacancia' : 'carie';
}

export function colorTipo(tipo: TipoInmueble): string {
  return TOKENS[`--tipo-${tipo}`];
}
