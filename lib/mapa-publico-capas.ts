/**
 * Estilo de los puntos del mapa público. Todos llevan el mismo color (el naranja de la marca) y un borde blanco
 * fino; el público no ve estados ni marcas de patrimonio (el aro de patrimonio es solo del panel admin).
 * Sin DOM, para poder probarlo.
 */

/**
 * Color de los puntos: el de la variable CSS `--punto`. Si por algo no está definida, un color con nombre
 * (MapLibre falla con un color vacío y la capa no se dibujaría).
 */
export function colorDePuntos(valorCss: string | null | undefined): string {
  const color = valorCss ? valorCss.trim() : '';
  return color || 'crimson';
}
