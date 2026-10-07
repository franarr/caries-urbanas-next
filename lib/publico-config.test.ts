import { describe, expect, it } from 'vitest';
import { chipsPublicosActivos } from './publico-config';

describe('chipsPublicosActivos', () => {
  it('apagado por defecto: sin variable o vacía los chips no se muestran', () => {
    expect(chipsPublicosActivos(undefined)).toBe(false);
    expect(chipsPublicosActivos(null)).toBe(false);
    expect(chipsPublicosActivos('')).toBe(false);
  });

  it('solo el valor "1" los enciende', () => {
    expect(chipsPublicosActivos('1')).toBe(true);
    expect(chipsPublicosActivos('0')).toBe(false);
    expect(chipsPublicosActivos('true')).toBe(false);
  });
});
