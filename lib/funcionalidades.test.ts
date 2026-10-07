import { describe, expect, it } from 'vitest';
import { leerBandera } from './funcionalidades';

describe('leerBandera', () => {
  it('sin valor o vacío queda el valor por defecto', () => {
    expect(leerBandera(undefined, true)).toBe(true);
    expect(leerBandera('', true)).toBe(true);
    expect(leerBandera('   ', true)).toBe(true);
    expect(leerBandera(undefined, false)).toBe(false);
  });

  it('0, false, off y no la apagan, sin distinguir mayúsculas ni espacios', () => {
    for (const v of ['0', 'false', 'FALSE', 'off', 'Off', 'no', ' no ']) {
      expect(leerBandera(v, true)).toBe(false);
    }
  });

  it('cualquier otro texto la prende', () => {
    for (const v of ['1', 'true', 'on', 'si', 'x']) {
      expect(leerBandera(v, false)).toBe(true);
    }
  });
});
