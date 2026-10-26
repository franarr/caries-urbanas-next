const VALORES_APAGADO = new Set(['0', 'false', 'off', 'no']);

/**
 * Lee una bandera de entorno. Sin valor (o vacío) queda `porDefecto`; `0`, `false`, `off` y `no`
 * (sin distinguir mayúsculas) la apagan; cualquier otro texto la prende.
 */
export function leerBandera(valor: string | undefined, porDefecto: boolean): boolean {
  const v = valor?.trim().toLowerCase();
  if (!v) return porDefecto;
  return !VALORES_APAGADO.has(v);
}

// Las variables NEXT_PUBLIC_* se reemplazan al compilar solo si se leen por su nombre completo: cambiar una exige rebuildear.
/** Participación ciudadana del mapa público (botón "Participar" y formulario de denuncias). Prendida salvo que se apague. */
export const PARTICIPACION_ACTIVA = leerBandera(process.env.NEXT_PUBLIC_PARTICIPACION, true);
/** Recorrido guiado del mapa público (reemplazado por el modal de bienvenida). Apagado salvo que se prenda. */
export const RECORRIDO_ACTIVO = leerBandera(process.env.NEXT_PUBLIC_RECORRIDO, false);
