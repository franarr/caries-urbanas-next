import { describe, expect, it } from 'vitest';
import { fotosPorCaso, masCercano, radioPunto } from './mapa-panel';

describe('masCercano', () => {
  it('elige el punto más próximo al toque', () => {
    expect(masCercano([{ item: 'a', x: 0, y: 10 }, { item: 'b', x: 3, y: 4 }], 0, 0)).toBe('b');
  });
  it('sin puntos cerca no hay ninguno', () => {
    expect(masCercano([], 0, 0)).toBeNull();
  });
});

describe('fotosPorCaso', () => {
  it('arma la URL pública y deja afuera los casos sin foto', () => {
    const fotos = fotosPorCaso([{ id: 1, properties: { foto_id: 9 } }, { id: 2, properties: { foto_id: null } }, { id: 3 }], 'https://api.test');
    expect([...fotos]).toEqual([[1, 'https://api.test/public/media/9']]);
  });
  it('una respuesta inesperada no rompe', () => {
    expect(fotosPorCaso(undefined, '').size).toBe(0);
  });
});

it('el radio crece con el zoom y suma el extra', () => {
  const [, , , ...pasos] = radioPunto(2) as unknown as [string, unknown, unknown, ...number[]];
  const radios = pasos.filter((_, i) => i % 2 === 1);
  expect(radios).toEqual([...radios].sort((a, b) => a - b));
  expect(radios[0]).toBe(5);
});
