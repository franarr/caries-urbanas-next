/**
 * Interruptor de los chips de filtro del mapa público (En carga / En revisión / Confirmadas): solo se
 * muestran si `NEXT_PUBLIC_PUBLICO_CHIPS` vale "1". Su código sigue en `lib/mapLogic.ts`; esto solo
 * decide si se dibujan. Sin React ni fetch, para poder probarlo.
 */
export function chipsPublicosActivos(valor: string | null | undefined): boolean {
  return valor === '1';
}

export const CHIPS_PUBLICOS = chipsPublicosActivos(process.env.NEXT_PUBLIC_PUBLICO_CHIPS);
