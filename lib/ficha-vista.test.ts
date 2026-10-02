import { describe, expect, it } from 'vitest';
import { formatearNroCaso, lineaUbicacion, urlUbicacion } from './ficha-vista';

describe('formatearNroCaso', () => {
  it('rellena con ceros y tolera nulos', () => {
    expect(formatearNroCaso(45)).toBe('#0045');
    expect(formatearNroCaso(12345)).toBe('#12345');
    expect(formatearNroCaso(null)).toBe('#0000');
  });
});

describe('lineaUbicacion', () => {
  it('arma "tipo · vecinal, distrito"', () => {
    expect(lineaUbicacion({ tipo: 'Carie urbana', vecinal: 'Barrio Sur', distrito: 'CENTRO' })).toBe('Carie urbana · Barrio Sur, CENTRO');
  });

  it('omite lo que falta sin dejar separadores sueltos', () => {
    expect(lineaUbicacion({ tipo: 'Vacancia', vecinal: null, distrito: 'ESTE' })).toBe('Vacancia · ESTE');
    expect(lineaUbicacion({ tipo: 'Vacancia', vecinal: 'Barrio Sur', distrito: null })).toBe('Vacancia · Barrio Sur');
    expect(lineaUbicacion({ tipo: 'Vacancia', vecinal: '  ', distrito: '' })).toBe('Vacancia');
  });

  it('suma el patrimonio cuando lo hay', () => {
    expect(lineaUbicacion({ tipo: 'Carie urbana', patrimonio: 'Protección parcial', vecinal: 'Barrio Sur', distrito: 'CENTRO' }))
      .toBe('Carie urbana · Patrimonio: Protección parcial · Barrio Sur, CENTRO');
  });
});

describe('urlUbicacion', () => {
  it('lleva las coordenadas con 6 decimales', () => {
    expect(urlUbicacion(-31.63822, -60.70241)).toBe('https://www.google.com/maps/search/?api=1&query=-31.638220,-60.702410');
  });
});
