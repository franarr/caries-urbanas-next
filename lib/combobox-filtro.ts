/** Lógica pura del selector con buscador (distrito, vecinal, zona). Sin React: se prueba en `combobox-filtro.test.ts`. */

export interface OpcionFiltro {
  valor: string;
  etiqueta: string;
  cantidad?: number;
}

/** Minúsculas y sin tildes: "Núñez" se encuentra escribiendo "nunez". */
export function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/**
 * Opciones que coinciden con lo escrito. Sin texto, todas. Las que empiezan con el texto van primero;
 * después las que lo contienen, cada grupo en su orden original.
 */
export function filtrarOpciones(opciones: readonly OpcionFiltro[], consulta: string): OpcionFiltro[] {
  const q = normalizar(consulta);
  if (!q) return [...opciones];
  const empiezan: OpcionFiltro[] = [];
  const contienen: OpcionFiltro[] = [];
  for (const o of opciones) {
    const e = normalizar(o.etiqueta);
    if (e.startsWith(q)) empiezan.push(o);
    else if (e.includes(q)) contienen.push(o);
  }
  return [...empiezan, ...contienen];
}

/** Mueve la opción activa con las flechas, dando la vuelta en los bordes. Sin opciones devuelve -1. */
export function moverActivo(actual: number, delta: 1 | -1, largo: number): number {
  if (largo <= 0) return -1;
  if (actual < 0) return delta === 1 ? 0 : largo - 1;
  return (actual + delta + largo) % largo;
}
