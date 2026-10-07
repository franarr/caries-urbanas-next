import { describe, expect, it } from 'vitest';
import { MAX_MEDIA_BYTES, armarCambiosMedia, fechaIso, formatearTamano, normalizarFecha, puedePublicarse, validarArchivo } from './media-form';

describe('validarArchivo', () => {
  it('acepta JPG, PNG, WebP y PDF dentro del tope', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
      expect(validarArchivo({ type, size: 1000 })).toBeNull();
    }
    expect(validarArchivo({ type: 'image/jpeg', size: MAX_MEDIA_BYTES })).toBeNull();
  });

  it('rechaza otros tipos, vacíos y pasados de tamaño', () => {
    expect(validarArchivo({ type: 'image/svg+xml', size: 1000 })).toMatch(/JPG, PNG o WebP/);
    expect(validarArchivo({ type: 'image/heic', size: 1000 })).not.toBeNull();
    expect(validarArchivo({ type: '', size: 1000 })).not.toBeNull();
    expect(validarArchivo({ type: 'image/jpeg', size: 0 })).toMatch(/vacío/);
    expect(validarArchivo({ type: 'image/jpeg', size: MAX_MEDIA_BYTES + 1 })).toMatch(/10 MB/);
  });
});

describe('normalizarFecha', () => {
  const hoy = new Date(2026, 9, 7); // 7/10/2026

  it('vacía es null', () => {
    expect(normalizarFecha('', hoy)).toEqual({ valor: null });
    expect(normalizarFecha('  ', hoy)).toEqual({ valor: null });
  });

  it('acepta hoy y días pasados', () => {
    expect(normalizarFecha('2026-10-07', hoy)).toEqual({ valor: '2026-10-07' });
    expect(normalizarFecha('2025-01-31', hoy)).toEqual({ valor: '2025-01-31' });
  });

  it('rechaza futuras, inexistentes y mal formadas', () => {
    expect(normalizarFecha('2026-10-08', hoy)).toHaveProperty('error');
    expect(normalizarFecha('2026-02-30', hoy)).toHaveProperty('error');
    expect(normalizarFecha('07/10/2026', hoy)).toHaveProperty('error');
  });
});

describe('fechaIso', () => {
  it('rellena mes y día', () => {
    expect(fechaIso(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('armarCambiosMedia', () => {
  const original = { fecha: '2026-10-01', descripcion: 'Frente', visita_id: 5 };

  it('sin cambios no manda nada', () => {
    expect(armarCambiosMedia(original, { fecha: '2026-10-01', descripcion: ' Frente ', visitaId: 5 })).toEqual({});
  });

  it('manda solo lo que cambió', () => {
    expect(armarCambiosMedia(original, { fecha: '2026-10-02', descripcion: 'Frente', visitaId: 5 })).toEqual({ fecha: '2026-10-02' });
    expect(armarCambiosMedia(original, { fecha: '2026-10-01', descripcion: 'Contrafrente', visitaId: 5 })).toEqual({ descripcion: 'Contrafrente' });
  });

  it('vaciar el epígrafe o la visita manda null; la fecha vacía se ignora', () => {
    expect(armarCambiosMedia(original, { fecha: null, descripcion: '  ', visitaId: null })).toEqual({ descripcion: null, visita_id: null });
  });

  it('acepta la fecha original con hora', () => {
    expect(armarCambiosMedia({ ...original, fecha: '2026-10-01T00:00:00.000Z' }, { fecha: '2026-10-01', descripcion: 'Frente', visitaId: 5 })).toEqual({});
  });
});

describe('formatearTamano', () => {
  it('KB por debajo del mega y MB con coma decimal', () => {
    expect(formatearTamano(310 * 1024)).toBe('310 KB');
    expect(formatearTamano(10)).toBe('1 KB');
    expect(formatearTamano(2.4 * 1024 * 1024)).toBe('2,4 MB');
  });
});

describe('puedePublicarse', () => {
  it('solo las fotos', () => {
    expect(puedePublicarse({ tipo: 'foto' })).toBe(true);
    expect(puedePublicarse({ tipo: 'documento' })).toBe(false);
  });
});
