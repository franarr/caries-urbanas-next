import { describe, expect, it } from 'vitest';
import { MAX_LADO_FOTO, UMBRAL_REDUCIR_BYTES, calcularTamano, debeReducir } from './media-imagen';

describe('calcularTamano', () => {
  it('no toca lo que ya entra', () => {
    expect(calcularTamano(1600, 1200)).toEqual({ ancho: 1600, alto: 1200, cambia: false });
    expect(calcularTamano(MAX_LADO_FOTO, 100)).toMatchObject({ cambia: false });
  });

  it('achica por el lado mayor manteniendo la proporción', () => {
    expect(calcularTamano(4400, 3300)).toEqual({ ancho: 2200, alto: 1650, cambia: true });
    expect(calcularTamano(3000, 6000)).toEqual({ ancho: 1100, alto: 2200, cambia: true });
  });

  it('nunca deja un lado en cero', () => {
    expect(calcularTamano(100000, 10)).toEqual({ ancho: 2200, alto: 1, cambia: true });
  });
});

describe('debeReducir', () => {
  it('reduce por peso o por dimensiones', () => {
    expect(debeReducir(UMBRAL_REDUCIR_BYTES + 1, 1000, 800)).toBe(true);
    expect(debeReducir(500_000, 4000, 3000)).toBe(true);
  });

  it('una foto liviana y chica se deja como está', () => {
    expect(debeReducir(UMBRAL_REDUCIR_BYTES, 2000, 1500)).toBe(false);
  });
});
