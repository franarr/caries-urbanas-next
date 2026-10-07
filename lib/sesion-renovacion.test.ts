import { describe, expect, it } from 'vitest';
import { MARGEN_RENOVACION_MS, debeRenovar } from './sesion-renovacion';

const HORA = 60 * 60 * 1000;
const ahora = Date.parse('2026-10-07T12:00:00.000Z');

describe('debeRenovar', () => {
  it('con más de una hora de margen no renueva', () => {
    expect(debeRenovar(ahora + 5 * HORA, ahora)).toBe(false);
    expect(debeRenovar(ahora + HORA + 1, ahora)).toBe(false);
  });

  it('con menos de una hora de margen renueva', () => {
    expect(debeRenovar(ahora + HORA - 1, ahora)).toBe(true);
    expect(debeRenovar(ahora + 1000, ahora)).toBe(true);
  });

  it('justo en el margen todavía no renueva', () => {
    expect(debeRenovar(ahora + MARGEN_RENOVACION_MS, ahora)).toBe(false);
  });

  it('con el token ya vencido no renueva: el backend respondería 401', () => {
    expect(debeRenovar(ahora, ahora)).toBe(false);
    expect(debeRenovar(ahora - 1, ahora)).toBe(false);
  });

  it('sin fecha de vencimiento conocida no renueva', () => {
    expect(debeRenovar(null, ahora)).toBe(false);
  });

  it('el margen se puede cambiar', () => {
    expect(debeRenovar(ahora + 10 * 60 * 1000, ahora, 15 * 60 * 1000)).toBe(true);
    expect(debeRenovar(ahora + 20 * 60 * 1000, ahora, 15 * 60 * 1000)).toBe(false);
  });
});
