import { describe, expect, it } from 'vitest';
import { filtrarOpciones, moverActivo, normalizar, type OpcionFiltro } from './combobox-filtro';

const opciones: OpcionFiltro[] = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'a', etiqueta: 'Barrio Sur', cantidad: 12 },
  { valor: 'b', etiqueta: 'Sur Oeste', cantidad: 3 },
  { valor: 'c', etiqueta: 'Candioti Norte', cantidad: 7 },
  { valor: 'd', etiqueta: 'Núñez', cantidad: 1 },
];

describe('normalizar', () => {
  it('pasa a minúsculas, saca tildes y recorta', () => {
    expect(normalizar('  NÚÑEZ ')).toBe('nunez');
    expect(normalizar('Zona Inmobiliaria')).toBe('zona inmobiliaria');
  });
});

describe('filtrarOpciones', () => {
  it('sin texto devuelve todas, en su orden, sin tocar la lista original', () => {
    const copia = [...opciones];
    expect(filtrarOpciones(opciones, '')).toEqual(opciones);
    expect(filtrarOpciones(opciones, '   ')).toEqual(opciones);
    expect(opciones).toEqual(copia);
  });

  it('filtra por lo escrito, ignorando mayúsculas y tildes', () => {
    expect(filtrarOpciones(opciones, 'nunez').map((o) => o.valor)).toEqual(['d']);
    expect(filtrarOpciones(opciones, 'CANDI').map((o) => o.valor)).toEqual(['c']);
  });

  it('las que empiezan con el texto van antes que las que solo lo contienen', () => {
    expect(filtrarOpciones(opciones, 'sur').map((o) => o.valor)).toEqual(['b', 'a']);
  });

  it('sin coincidencias devuelve una lista vacía', () => {
    expect(filtrarOpciones(opciones, 'zzz')).toEqual([]);
  });
});

describe('moverActivo', () => {
  it('avanza y retrocede dando la vuelta', () => {
    expect(moverActivo(0, 1, 3)).toBe(1);
    expect(moverActivo(2, 1, 3)).toBe(0);
    expect(moverActivo(0, -1, 3)).toBe(2);
  });

  it('sin opción activa, flecha abajo va a la primera y flecha arriba a la última', () => {
    expect(moverActivo(-1, 1, 4)).toBe(0);
    expect(moverActivo(-1, -1, 4)).toBe(3);
  });

  it('sin opciones no hay activa', () => {
    expect(moverActivo(0, 1, 0)).toBe(-1);
    expect(moverActivo(-1, -1, 0)).toBe(-1);
  });
});
