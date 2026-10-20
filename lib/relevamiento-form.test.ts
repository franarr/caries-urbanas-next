import { describe, expect, it } from 'vitest';
import type { FichaCompleta } from './api-admin';
import { detectarCambiosRelevamiento, territorioInicial, type RelevamientoFormValues, validarChip, validarDirecciones } from './relevamiento-form';

describe('validarChip', () => {
  it('draft vacío o solo espacios: no hay nada que agregar', () => {
    expect(validarChip('', [], 10, 'Padrones')).toEqual({});
    expect(validarChip('   ', [], 10, 'Padrones')).toEqual({});
  });

  it('largo máximo excedido: error', () => {
    const r = validarChip('12345678901234567', [], 16, 'Partidas');
    expect(r.next).toBeUndefined();
    expect(r.error).toMatch(/supera los 16 caracteres/);
  });

  it('valor duplicado: error', () => {
    const r = validarChip('11588', ['11588'], 10, 'Padrones');
    expect(r.next).toBeUndefined();
    expect(r.error).toMatch(/ya está en la lista/);
  });

  it('tope de 50 valores: rechaza aunque el draft sea válido', () => {
    const values = Array.from({ length: 50 }, (_, i) => String(i));
    const r = validarChip('nuevo', values, 10, 'Padrones');
    expect(r.next).toBeUndefined();
    expect(r.error).toMatch(/máximo de 50/);
  });

  it('recorta espacios antes de agregar', () => {
    const r = validarChip('  11588  ', [], 10, 'Padrones');
    expect(r.next).toEqual(['11588']);
  });

  it('nunca convierte a número: un valor con ceros a la izquierda se preserva como string', () => {
    const r = validarChip('007', [], 16, 'Partidas');
    expect(r.next?.[0]).toBe('007');
    expect(typeof r.next?.[0]).toBe('string');
  });
});

function valoresFixture(overrides: Partial<RelevamientoFormValues> = {}): RelevamientoFormValues {
  return {
    nombre: 'Ex frigorífico',
    direccion: 'San Martín 1234',
    direccionesAdicionales: [],
    descripcion: 'Predio sin uso desde 2011.',
    manzana: '0123',
    patrimonio: false,
    patrimonioTipo: 'ninguno',
    superficieTerreno: '480',
    supConstruida: '312.5',
    planoAnio: '1974',
    padronesFinal: ['11588'],
    partidasFinal: ['1010203040506070'],
    distritoId: '7',
    vecinalId: '12',
    zonaId: '4',
    rou: '0421',
    recalcularTerritorio: false,
    ...overrides,
  };
}

function fichaFixture(overrides: Partial<FichaCompleta> = {}): FichaCompleta {
  return {
    id: 1,
    nro_relevamiento: 1,
    tipo: 'carie',
    nombre: 'Ex frigorífico',
    direccion: 'San Martín 1234',
    direcciones_adicionales: [],
    descripcion: 'Predio sin uso desde 2011.',
    distrito: 'CENTRO',
    vecinal: 'Barrio Sur',
    zona_inmobiliaria: 'Z12',
    rou: '0421',
    territorio_manual: false,
    distrito_id: 7,
    vecinal_id: 12,
    zona_inmobiliaria_id: 4,
    rou_codigo: '0421',
    patrimonio: false,
    patrimonio_tipo: 'ninguno',
    manzana: '0123',
    superficie_terreno_m2: '480.00',
    sup_construida_m2: '312.50',
    plano_registrado_anio: 1974,
    estado_registro: 'carga',
    motivo_baja: null,
    lat: -31.63822,
    lng: -60.70241,
    geo_fuente: 'tablero',
    geo_verificado: false,
    activo: true,
    fichaje: false,
    creado_en: '2026-08-28T14:02:00.000Z',
    actualizado_en: '2026-09-01T18:22:10.481Z',
    padrones: ['11588'],
    partidas: ['1010203040506070'],
    proyectos: [],
    datos_pendientes: [],
    historial_estados: [],
    ...overrides,
  };
}

describe('detectarCambiosRelevamiento', () => {
  it('edit: sin cambios respecto de la ficha inicial devuelve {}', () => {
    const ficha = fichaFixture();
    expect(detectarCambiosRelevamiento('edit', ficha, valoresFixture())).toEqual({});
  });

  it.each(['nombre', 'direccion', 'descripcion', 'manzana'] as const)(
    'edit: solo %s cambiado aparece en el resultado, el resto queda ausente',
    (campo) => {
      const ficha = fichaFixture();
      const actual = valoresFixture({ [campo]: 'Valor nuevo' } as Partial<RelevamientoFormValues>);
      const campos = detectarCambiosRelevamiento('edit', ficha, actual);
      expect(campos).toEqual({ [campo]: 'Valor nuevo' });
    },
  );

  it('edit: un campo de texto vaciado se manda como null', () => {
    const ficha = fichaFixture();
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ manzana: '' }));
    expect(campos.manzana).toBeNull();
  });

  it('add: incluye lo que no quedó vacío, aunque no haya initialData', () => {
    const campos = detectarCambiosRelevamiento('add', undefined, valoresFixture({ nombre: 'Nuevo caso', direccion: '' }));
    expect(campos.nombre).toBe('Nuevo caso');
    expect(campos).not.toHaveProperty('direccion');
  });

  it('padrones: quitar uno y agregar otro distinto (mismo largo) igual manda la lista completa', () => {
    const ficha = fichaFixture({ padrones: ['11588'] });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ padronesFinal: ['22222'] }));
    expect(campos.padrones).toEqual(['22222']);
  });

  it('padrones: mismo set en otro orden no dispara el envío', () => {
    const ficha = fichaFixture({ padrones: ['11588', '22222'] });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ padronesFinal: ['22222', '11588'] }));
    expect(campos).not.toHaveProperty('padrones');
  });

  it('partidas: quitar una y agregar otra distinta (mismo largo) igual manda la lista completa', () => {
    const ficha = fichaFixture({ partidas: ['1010203040506070'] });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ partidasFinal: ['9999999999999999'] }));
    expect(campos.partidas).toEqual(['9999999999999999']);
  });

  it('partidas: mismo set en otro orden no dispara el envío', () => {
    const ficha = fichaFixture({ partidas: ['1010203040506070', '2020304050607080'] });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ partidasFinal: ['2020304050607080', '1010203040506070'] }));
    expect(campos).not.toHaveProperty('partidas');
  });

  it('patrimonio a "No" fuerza patrimonio_tipo "ninguno" en el diff, aunque llegue un patrimonioTipo viejo', () => {
    const ficha = fichaFixture({ patrimonio: true, patrimonio_tipo: 'cautelar' });
    const campos = detectarCambiosRelevamiento(
      'edit',
      ficha,
      valoresFixture({ patrimonio: false, patrimonioTipo: 'cautelar' }),
    );
    expect(campos.patrimonio).toBe(false);
    expect(campos.patrimonio_tipo).toBe('ninguno');
  });

  it('patrimonio sin cambios no manda patrimonio_tipo', () => {
    const ficha = fichaFixture({ patrimonio: true, patrimonio_tipo: 'cautelar' });
    const campos = detectarCambiosRelevamiento(
      'edit',
      ficha,
      valoresFixture({ patrimonio: true, patrimonioTipo: 'cautelar' }),
    );
    expect(campos).not.toHaveProperty('patrimonio');
    expect(campos).not.toHaveProperty('patrimonio_tipo');
  });

  it('superficies: vacía se manda como null', () => {
    const ficha = fichaFixture({ superficie_terreno_m2: '480.00' });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ superficieTerreno: '' }));
    expect(campos.superficie_terreno_m2).toBeNull();
  });

  it('superficies: con valor se manda como number, no como string', () => {
    const ficha = fichaFixture({ superficie_terreno_m2: '480.00' });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ superficieTerreno: '500' }));
    expect(campos.superficie_terreno_m2).toBe(500);
    expect(typeof campos.superficie_terreno_m2).toBe('number');
  });

  it('plano_registrado_anio sin cambios queda ausente del resultado', () => {
    const ficha = fichaFixture({ plano_registrado_anio: 1974 });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ planoAnio: '1974' }));
    expect(campos).not.toHaveProperty('plano_registrado_anio');
  });
});

describe('territorio editable (§8.5)', () => {
  it('sin cambios no manda ningún campo de territorio', () => {
    const campos = detectarCambiosRelevamiento('edit', fichaFixture(), valoresFixture());
    for (const k of ['distrito_id', 'vecinal_id', 'zona_inmobiliaria_id', 'rou']) expect(campos).not.toHaveProperty(k);
  });

  it('un cambio de distrito manda solo el distrito, como número', () => {
    const campos = detectarCambiosRelevamiento('edit', fichaFixture(), valoresFixture({ distritoId: '3' }));
    expect(campos).toEqual({ distrito_id: 3 });
  });

  it('vecinal y zona: cada uno viaja por su cuenta', () => {
    const campos = detectarCambiosRelevamiento('edit', fichaFixture(), valoresFixture({ vecinalId: '99', zonaId: '8' }));
    expect(campos).toEqual({ vecinal_id: 99, zona_inmobiliaria_id: 8 });
  });

  it('dejar un id sin asignar se manda como null', () => {
    const campos = detectarCambiosRelevamiento('edit', fichaFixture(), valoresFixture({ vecinalId: '' }));
    expect(campos).toEqual({ vecinal_id: null });
  });

  it('el ROU viaja como código (texto) y vacío es null', () => {
    expect(detectarCambiosRelevamiento('edit', fichaFixture(), valoresFixture({ rou: 'R2a' }))).toEqual({ rou: 'R2a' });
    expect(detectarCambiosRelevamiento('edit', fichaFixture(), valoresFixture({ rou: '' }))).toEqual({ rou: null });
  });

  it('una ficha sin territorio asignado no manda nada mientras el formulario siga vacío', () => {
    const ficha = fichaFixture({ distrito_id: null, vecinal_id: null, zona_inmobiliaria_id: null, rou_codigo: null });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ distritoId: '', vecinalId: '', zonaId: '', rou: '' }));
    expect(campos).toEqual({});
  });

  it('recalcular desde el pin: el territorio no se manda aunque los selects hayan cambiado', () => {
    const campos = detectarCambiosRelevamiento('edit', fichaFixture(), valoresFixture({ distritoId: '3', rou: 'R2a', recalcularTerritorio: true }));
    expect(campos).toEqual({});
  });

  it('en el alta el territorio no se manda: lo deriva el backend del pin', () => {
    const campos = detectarCambiosRelevamiento('add', undefined, valoresFixture({ distritoId: '3', nombre: 'Nuevo' }));
    expect(campos).toEqual({ nombre: 'Nuevo', direccion: 'San Martín 1234', descripcion: 'Predio sin uso desde 2011.', manzana: '0123' });
  });
});

describe('territorioInicial', () => {
  it('pasa los ids a texto y el ROU tal cual', () => {
    expect(territorioInicial(fichaFixture())).toEqual({ distritoId: '7', vecinalId: '12', zonaId: '4', rou: '0421' });
  });

  it('sin valores (o sin ficha) queda vacío', () => {
    expect(territorioInicial(fichaFixture({ distrito_id: null, vecinal_id: null, zona_inmobiliaria_id: null, rou_codigo: null })))
      .toEqual({ distritoId: '', vecinalId: '', zonaId: '', rou: '' });
    expect(territorioInicial(undefined)).toEqual({ distritoId: '', vecinalId: '', zonaId: '', rou: '' });
  });
});

describe('otros domicilios (§8.4)', () => {
  it('limpia vacíos y repetidos, y manda la lista completa si cambió', () => {
    const ficha = fichaFixture({ direcciones_adicionales: ['Belgrano 10'] });
    const campos = detectarCambiosRelevamiento('edit', ficha, valoresFixture({ direccionesAdicionales: [' Belgrano 10 ', '', 'Mitre 5', 'mitre 5'] }));
    expect(campos.direcciones_adicionales).toEqual(['Belgrano 10', 'Mitre 5']);
  });

  it('sin cambios no se manda; vaciarlos manda []', () => {
    const ficha = fichaFixture({ direcciones_adicionales: ['Belgrano 10'] });
    expect(detectarCambiosRelevamiento('edit', ficha, valoresFixture({ direccionesAdicionales: ['Belgrano 10', ' '] }))).toEqual({});
    expect(detectarCambiosRelevamiento('edit', ficha, valoresFixture({ direccionesAdicionales: [] })).direcciones_adicionales).toEqual([]);
  });

  it('en el alta solo viajan si hay alguno', () => {
    expect(detectarCambiosRelevamiento('add', undefined, valoresFixture({ direccionesAdicionales: [''] }))).not.toHaveProperty('direcciones_adicionales');
    expect(detectarCambiosRelevamiento('add', undefined, valoresFixture({ direccionesAdicionales: ['Mitre 5'] })).direcciones_adicionales).toEqual(['Mitre 5']);
  });

  it('validarDirecciones avisa más de 20 o uno demasiado largo', () => {
    expect(validarDirecciones(['a'])).toBeNull();
    expect(validarDirecciones(Array.from({ length: 21 }, (_, i) => `Calle ${i}`))).not.toBeNull();
    expect(validarDirecciones(['x'.repeat(301)])).not.toBeNull();
  });
});
