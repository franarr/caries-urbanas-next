import { describe, expect, it } from 'vitest';
import { siguienteMedicion } from './medicion';

describe('siguienteMedicion', () => {
  it('la regla activa la herramienta si estaba apagada', () => {
    expect(siguienteMedicion(false, 'regla')).toEqual({ activa: true, borrar: true });
  });

  it('la regla la desactiva si estaba activa', () => {
    expect(siguienteMedicion(true, 'regla')).toEqual({ activa: false, borrar: true });
  });

  it('la cruz cierra la herramienta y borra la medición en un solo toque', () => {
    expect(siguienteMedicion(true, 'cruz')).toEqual({ activa: false, borrar: true });
  });
});
