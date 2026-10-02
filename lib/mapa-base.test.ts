import { describe, expect, it } from 'vitest';
import { leerFuenteSatelite } from './mapa-base';

const URL_OK = 'https://tiles.ejemplo.test/imagen/{z}/{y}/{x}.jpg';

describe('leerFuenteSatelite', () => {
  it('con URL válida y atribución devuelve la fuente', () => {
    expect(leerFuenteSatelite(URL_OK, 'Imágenes © Proveedor Ejemplo', '17')).toEqual({
      url: URL_OK,
      atribucion: 'Imágenes © Proveedor Ejemplo',
      maxZoom: 17,
    });
  });

  it('sin configurar no hay fuente (y por lo tanto no hay botón)', () => {
    expect(leerFuenteSatelite(undefined, undefined)).toBeNull();
    expect(leerFuenteSatelite('', '')).toBeNull();
  });

  it('sin atribución no se activa: es una condición de uso, no un detalle', () => {
    expect(leerFuenteSatelite(URL_OK, undefined)).toBeNull();
    expect(leerFuenteSatelite(URL_OK, '   ')).toBeNull();
  });

  it('exige https y los tres marcadores de tesela', () => {
    expect(leerFuenteSatelite('http://tiles.ejemplo.test/{z}/{x}/{y}.jpg', 'x')).toBeNull();
    expect(leerFuenteSatelite('https://tiles.ejemplo.test/{z}/{x}.jpg', 'x')).toBeNull();
    expect(leerFuenteSatelite('https://tiles.ejemplo.test/mapa.jpg', 'x')).toBeNull();
  });

  it('el zoom máximo inválido o ausente cae en 19', () => {
    expect(leerFuenteSatelite(URL_OK, 'x')?.maxZoom).toBe(19);
    expect(leerFuenteSatelite(URL_OK, 'x', 'abc')?.maxZoom).toBe(19);
    expect(leerFuenteSatelite(URL_OK, 'x', '40')?.maxZoom).toBe(19);
    expect(leerFuenteSatelite(URL_OK, 'x', '8')?.maxZoom).toBe(8);
  });

  it('recorta espacios alrededor de la URL y la atribución', () => {
    const f = leerFuenteSatelite(`  ${URL_OK} `, '  Atribución ');
    expect(f?.url).toBe(URL_OK);
    expect(f?.atribucion).toBe('Atribución');
  });
});
