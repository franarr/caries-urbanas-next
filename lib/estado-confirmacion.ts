import type { CampoPendiente, DatoPendiente, EstadoRegistro } from './api-admin';

/**
 * Datos que faltan y que hay que avisar antes de confirmar una carie.
 * Solo cuenta `pendiente` (§8.12): `no_aplica` e `inexistente` son marcas de una persona, no faltantes.
 * Solo se avisa al pasar a `confirmada`; cualquier otro estado cambia sin advertencia.
 */
export function pendientesAlConfirmar(datos: readonly DatoPendiente[], estadoNuevo: EstadoRegistro | string): CampoPendiente[] {
  if (estadoNuevo !== 'confirmada') return [];
  return datos.filter((d) => d.estado === 'pendiente').map((d) => d.campo);
}
