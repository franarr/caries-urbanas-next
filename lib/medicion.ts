export type AccionMedicion = 'regla' | 'cruz';

/**
 * Qué pasa con la herramienta de medición al tocar la regla o la cruz de la barra.
 * La regla activa o desactiva; la cruz siempre cierra la herramienta. En los dos casos la medición anterior se borra.
 */
export function siguienteMedicion(activa: boolean, accion: AccionMedicion): { activa: boolean; borrar: boolean } {
  if (accion === 'cruz') return { activa: false, borrar: true };
  return { activa: !activa, borrar: true };
}
