import { describe, expect, it } from 'vitest';
import { PASO_LISTA, cantidadVigente, hayMas, llegoAlFinal, siguienteCantidad } from './lista-continua';

describe('siguienteCantidad', () => {
  it('suma un paso sin pasarse del total', () => {
    expect(siguienteCantidad(30, 275)).toBe(60);
    expect(siguienteCantidad(270, 275)).toBe(275);
    expect(siguienteCantidad(275, 275)).toBe(275);
  });

  it('sin resultados no hay nada que mostrar', () => {
    expect(siguienteCantidad(30, 0)).toBe(0);
  });

  it('acepta otro paso y tolera cantidades negativas', () => {
    expect(siguienteCantidad(0, 100, 10)).toBe(10);
    expect(siguienteCantidad(-5, 100, 10)).toBe(10);
  });
});

describe('hayMas', () => {
  it('quedan tarjetas mientras lo mostrado sea menos que el total', () => {
    expect(hayMas(30, 275)).toBe(true);
    expect(hayMas(275, 275)).toBe(false);
    expect(hayMas(0, 0)).toBe(false);
  });
});

describe('llegoAlFinal', () => {
  it('llega cuando lo que falta por ver cabe dentro del margen', () => {
    expect(llegoAlFinal(1100, 450, 1600)).toBe(true);
    expect(llegoAlFinal(1150, 450, 1600)).toBe(true);
  });

  it('a mitad de la lista todavía no', () => {
    expect(llegoAlFinal(400, 450, 1600)).toBe(false);
    expect(llegoAlFinal(0, 450, 1600)).toBe(false);
  });

  it('una lista que entra entera en pantalla ya está al final', () => {
    expect(llegoAlFinal(0, 450, 300)).toBe(true);
  });

  it('respeta un margen propio', () => {
    expect(llegoAlFinal(1000, 450, 1600, 0)).toBe(false);
    expect(llegoAlFinal(1150, 450, 1600, 0)).toBe(true);
  });
});

describe('cantidadVigente', () => {
  it('con los mismos filtros conserva lo ya cargado', () => {
    expect(cantidadVigente({ clave: 'a', cantidad: 90 }, 'a')).toBe(90);
  });

  it('si los filtros cambiaron, vuelve al primer paso', () => {
    expect(cantidadVigente({ clave: 'a', cantidad: 90 }, 'b')).toBe(PASO_LISTA);
  });
});
