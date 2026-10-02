/** Lista continua de mobile: en vez de páginas, se muestran más tarjetas al llegar al final. Sin React. */

/** Cuántas tarjetas se agregan cada vez que se llega al final. */
export const PASO_LISTA = 30;

/** Cantidad que se muestra después de pedir más: suma un paso sin pasarse del total. */
export function siguienteCantidad(actual: number, total: number, paso: number = PASO_LISTA): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(actual, 0) + paso, total);
}

/** ¿Quedan tarjetas por mostrar? */
export function hayMas(mostradas: number, total: number): boolean {
  return mostradas < total;
}

/** ¿La lista llegó (casi) al final? `margen` anticipa la carga para que el usuario no espere al tocar fondo. */
export function llegoAlFinal(scrollTop: number, alto: number, altoTotal: number, margen: number = 160): boolean {
  return scrollTop + alto >= altoTotal - margen;
}

/**
 * Cantidad vigente. Se guarda junto con la clave de los filtros con que se pidió: si los filtros cambian,
 * la lista vuelve al primer paso sin tener que resetear el estado desde un efecto.
 */
export function cantidadVigente(guardada: { clave: string; cantidad: number }, claveActual: string, paso: number = PASO_LISTA): number {
  return guardada.clave === claveActual ? guardada.cantidad : paso;
}
