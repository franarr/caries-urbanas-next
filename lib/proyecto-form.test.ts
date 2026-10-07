import { describe, expect, it } from 'vitest';
import { MAX_ENLACE_SIEM, enlaceSiemSeguro, normalizarEnlaceSiem } from './proyecto-form';

describe('normalizarEnlaceSiem', () => {
  it('vacío es null (sin enlace)', () => {
    expect(normalizarEnlaceSiem('')).toEqual({ valor: null });
    expect(normalizarEnlaceSiem('   ')).toEqual({ valor: null });
  });

  it('acepta http y https y recorta los espacios', () => {
    expect(normalizarEnlaceSiem(' https://siem.santafeciudad.gov.ar/expedientes/CO-0062 ')).toEqual({
      valor: 'https://siem.santafeciudad.gov.ar/expedientes/CO-0062',
    });
    expect(normalizarEnlaceSiem('http://siem/exp/1')).toEqual({ valor: 'http://siem/exp/1' });
  });

  it('rechaza otros esquemas y texto suelto', () => {
    for (const malo of ['javascript:alert(1)', 'ftp://siem/exp', 'siem.gov.ar/exp', 'expediente 62', 'data:text/html,hola']) {
      expect(normalizarEnlaceSiem(malo)).toHaveProperty('error');
    }
  });

  it('rechaza más de 500 caracteres', () => {
    const largo = `https://siem.gov.ar/${'a'.repeat(MAX_ENLACE_SIEM)}`;
    expect(normalizarEnlaceSiem(largo)).toHaveProperty('error');
    const justo = `https://siem.gov.ar/${'a'.repeat(MAX_ENLACE_SIEM - 'https://siem.gov.ar/'.length)}`;
    expect(normalizarEnlaceSiem(justo)).toEqual({ valor: justo });
  });
});

describe('enlaceSiemSeguro', () => {
  it('devuelve el enlace solo si es http/https', () => {
    expect(enlaceSiemSeguro('https://siem/exp/1')).toBe('https://siem/exp/1');
    expect(enlaceSiemSeguro('javascript:alert(1)')).toBeNull();
    expect(enlaceSiemSeguro(null)).toBeNull();
    expect(enlaceSiemSeguro(undefined)).toBeNull();
    expect(enlaceSiemSeguro('')).toBeNull();
  });
});
