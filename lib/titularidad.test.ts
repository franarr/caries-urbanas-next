import { describe, expect, it } from 'vitest';
import type { Titular } from './api-admin';
import {
  agruparTitularidad,
  calidadDelGrupo,
  etiquetaUnidad,
  requiereAsignacion,
  unidadInicial,
  calidadDeGrupo,
  debeRevisar,
  descripcionDocumento,
  diffPersona,
  diffVinculo,
  formatearPorcentajeVinculo,
  normalizarNombre,
  parsePorcentaje,
  pastillaSupervivencia,
  personasDeFicha,
  soloDigitos,
  validarCuit,
} from './titularidad';

/** Titular ficticio mínimo; cada test pisa lo que le importa. */
function titular(overrides: Partial<Titular> = {}): Titular {
  return {
    vinculo_id: 1,
    titular_id: 1,
    nombre: 'PERSONA DE PRUEBA',
    tipo: 'fisica',
    dni: '10000001',
    cuit: null,
    domicilio_fiscal: null,
    estado_supervivencia: 'en_vida',
    porcentaje: '50.0000',
    porcentaje_valido: true,
    rol: 'titular',
    fuente: 'provincial_scit',
    padron: null,
    partida: null,
    ...overrides,
  };
}

describe('agruparTitularidad', () => {
  it('ordena los grupos por precedencia: provincial, municipal, propio, vecinal, otra', () => {
    const grupos = agruparTitularidad([
      titular({ vinculo_id: 1, fuente: 'otro' }),
      titular({ vinculo_id: 2, fuente: 'vecino' }),
      titular({ vinculo_id: 3, fuente: 'relevamiento_propio' }),
      titular({ vinculo_id: 4, fuente: 'municipal' }),
      titular({ vinculo_id: 5, fuente: 'provincial_scit' }),
    ]);
    expect(grupos.map((g) => g.fuente)).toEqual(['provincial_scit', 'municipal', 'relevamiento_propio', 'vecino', 'otro']);
  });

  it('solo devuelve los grupos que tienen titulares', () => {
    const grupos = agruparTitularidad([titular({ fuente: 'municipal' })]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].fuente).toBe('municipal');
  });

  it('junta en el mismo grupo a los titulares de una misma fuente, sin mezclar fuentes', () => {
    const grupos = agruparTitularidad([
      titular({ vinculo_id: 1, fuente: 'municipal' }),
      titular({ vinculo_id: 2, fuente: 'provincial_scit' }),
      titular({ vinculo_id: 3, fuente: 'municipal' }),
    ]);
    expect(grupos.find((g) => g.fuente === 'municipal')?.titulares.map((t) => t.vinculo_id)).toEqual([1, 3]);
    expect(grupos.find((g) => g.fuente === 'provincial_scit')?.titulares).toHaveLength(1);
  });

  it('una fuente desconocida va al final', () => {
    const grupos = agruparTitularidad([titular({ fuente: 'archivo_nuevo' }), titular({ fuente: 'otro' })]);
    expect(grupos.map((g) => g.fuente)).toEqual(['otro', 'archivo_nuevo']);
  });

  it('sin titulares no hay grupos', () => {
    expect(agruparTitularidad([])).toEqual([]);
  });
});

describe('calidadDeGrupo', () => {
  it('50 + 50 suma 100 y no hay que revisar', () => {
    const c = calidadDeGrupo('provincial_scit', [titular({ porcentaje: '50.0000' }), titular({ porcentaje: '50.0000' })]);
    expect(c.suma_porcentaje).toBe('100.0000');
    expect(c.suma_valida).toBe(true);
    expect(debeRevisar(c)).toBe(false);
  });

  it('60 + 20 suma 80: hay que revisar', () => {
    const c = calidadDeGrupo('municipal', [titular({ porcentaje: '60.0000' }), titular({ porcentaje: '20.0000' })]);
    expect(c.suma_porcentaje).toBe('80.0000');
    expect(c.suma_valida).toBe(false);
    expect(debeRevisar(c)).toBe(true);
  });

  it('un porcentaje marcado como inválido obliga a revisar aunque la suma dé 100', () => {
    const c = calidadDeGrupo('municipal', [titular({ porcentaje: '100.0000', porcentaje_valido: false })]);
    expect(c.suma_valida).toBe(true);
    expect(c.porcentajes_validos).toBe(false);
    expect(debeRevisar(c)).toBe(true);
  });

  it('33.3333 + 33.3333 + 33.3334 suma 100 (sin errores de coma flotante)', () => {
    const c = calidadDeGrupo('vecino', [
      titular({ porcentaje: '33.3333' }),
      titular({ porcentaje: '33.3333' }),
      titular({ porcentaje: '33.3334' }),
    ]);
    expect(c.suma_valida).toBe(true);
  });

  it('cuenta los titulares del grupo y conserva la fuente', () => {
    const c = calidadDeGrupo('otro', [titular(), titular()]);
    expect(c.cantidad_titulares).toBe(2);
    expect(c.fuente).toBe('otro');
  });
});

describe('parsePorcentaje', () => {
  it('acepta coma o punto como separador decimal', () => {
    expect(parsePorcentaje('33,33')).toEqual({ ok: true, valor: 33.33 });
    expect(parsePorcentaje('33.33')).toEqual({ ok: true, valor: 33.33 });
  });

  it('acepta los extremos 0 y 100', () => {
    expect(parsePorcentaje('0')).toEqual({ ok: true, valor: 0 });
    expect(parsePorcentaje('100')).toEqual({ ok: true, valor: 100 });
  });

  it('rechaza más de 4 decimales', () => {
    expect(parsePorcentaje('10.12345').ok).toBe(false);
  });

  it('rechaza valores fuera de 0–100', () => {
    expect(parsePorcentaje('100.01').ok).toBe(false);
    expect(parsePorcentaje('-5').ok).toBe(false);
  });

  it('rechaza vacío y texto no numérico', () => {
    expect(parsePorcentaje('   ').ok).toBe(false);
    expect(parsePorcentaje('abc').ok).toBe(false);
  });
});

describe('documentos', () => {
  it('soloDigitos saca puntos y guiones', () => {
    expect(soloDigitos('20-12345678-9')).toBe('20123456789');
    expect(soloDigitos('12.345.678')).toBe('12345678');
  });

  it('un CUIT vacío es válido, uno de 11 dígitos también, otro largo no', () => {
    expect(validarCuit('')).toBeNull();
    expect(validarCuit('20-12345678-9')).toBeNull();
    expect(validarCuit('2012345678')).not.toBeNull();
  });

  it('descripcionDocumento muestra el que exista, o "Sin documento"', () => {
    expect(descripcionDocumento('123', null)).toBe('DNI 123');
    expect(descripcionDocumento(null, '456')).toBe('CUIT 456');
    expect(descripcionDocumento('123', '456')).toBe('DNI 123 · CUIT 456');
    expect(descripcionDocumento(null, null)).toBe('Sin documento');
  });

  it('normalizarNombre ignora acentos, mayúsculas y espacios de más', () => {
    expect(normalizarNombre('  Pérez   Juan ')).toBe('PEREZ JUAN');
  });
});

describe('pastillaSupervivencia', () => {
  it('fallecido y desconocido tienen pastilla; en vida no', () => {
    expect(pastillaSupervivencia('fallecido')).toBe('Fallecido · sucesión');
    expect(pastillaSupervivencia('desconocido')).toBe('Supervivencia desconocida');
    expect(pastillaSupervivencia('en_vida')).toBeNull();
  });
});

describe('personasDeFicha', () => {
  it('una persona en dos fuentes aparece una sola vez', () => {
    const personas = personasDeFicha([
      titular({ vinculo_id: 1, titular_id: 7, nombre: 'A' }),
      titular({ vinculo_id: 2, titular_id: 7, nombre: 'A', fuente: 'municipal' }),
      titular({ vinculo_id: 3, titular_id: 8, nombre: 'B' }),
    ]);
    expect(personas).toEqual([{ titular_id: 7, nombre: 'A' }, { titular_id: 8, nombre: 'B' }]);
  });
});

describe('diffVinculo', () => {
  const base = { porcentaje: '50.0000', rol: 'titular', fuente: 'provincial_scit' };

  it('sin cambios devuelve un dto vacío', () => {
    expect(diffVinculo(base, { porcentaje: '50', rol: 'titular', fuente: 'provincial_scit' })).toEqual({ dto: {}, error: null });
  });

  it('manda solo el campo que cambió', () => {
    const { dto } = diffVinculo(base, { porcentaje: '50', rol: 'condomino', fuente: 'provincial_scit' });
    expect(dto).toEqual({ rol: 'condomino' });
  });

  it('el porcentaje se manda como número', () => {
    const { dto } = diffVinculo(base, { porcentaje: '33,33', rol: 'titular', fuente: 'provincial_scit' });
    expect(dto).toEqual({ porcentaje: 33.33 });
  });

  it('un porcentaje vacío o inválido es un error y no arma dto', () => {
    expect(diffVinculo(base, { porcentaje: '', rol: 'titular', fuente: 'municipal' }).error).not.toBeNull();
    expect(diffVinculo(base, { porcentaje: '150', rol: 'titular', fuente: 'municipal' }).error).not.toBeNull();
  });
});

describe('diffPersona', () => {
  const base = {
    nombre: 'PÉREZ JUAN', tipo: 'fisica' as const, dni: '12345678', cuit: '20123456789',
    domicilio_fiscal: 'Calle 1', estado_supervivencia: 'en_vida' as const,
  };
  const form = {
    nombre: 'PÉREZ JUAN', tipo: 'fisica' as const, dni: '12345678', cuit: '20123456789',
    domicilio_fiscal: 'Calle 1', estado_supervivencia: 'en_vida' as const,
  };

  it('sin cambios no arma dto', () => {
    expect(diffPersona(base, form)).toEqual({ dto: {}, vaciados: [] });
  });

  it('un DNI con puntos que es el mismo no cuenta como cambio', () => {
    expect(diffPersona(base, { ...form, dni: '12.345.678' }).dto).toEqual({});
  });

  it('manda solo lo que cambió, con documentos solo con dígitos', () => {
    const { dto } = diffPersona(base, { ...form, cuit: '20-99999999-1', estado_supervivencia: 'fallecido' });
    expect(dto).toEqual({ cuit: '20999999991', estado_supervivencia: 'fallecido' });
  });

  it('vaciar un dato que ya estaba cargado no va al dto: queda en `vaciados`', () => {
    const r = diffPersona(base, { ...form, dni: '', domicilio_fiscal: '  ' });
    expect(r.dto).toEqual({});
    expect(r.vaciados).toEqual(['dni', 'domicilio fiscal']);
  });

  it('dejar vacío un dato que ya estaba vacío no es un problema', () => {
    const r = diffPersona({ ...base, cuit: null }, { ...form, cuit: '' });
    expect(r).toEqual({ dto: {}, vaciados: [] });
  });

  it('el nombre nunca puede quedar vacío', () => {
    expect(diffPersona(base, { ...form, nombre: '  ' }).vaciados).toEqual(['nombre']);
  });
});

describe('formatearPorcentajeVinculo', () => {
  it('un vínculo sin porcentaje (null) se muestra "Sin %", no "0%"', () => {
    expect(formatearPorcentajeVinculo(null)).toBe('Sin %');
  });

  it('undefined y string vacío también son "Sin %"', () => {
    expect(formatearPorcentajeVinculo(undefined)).toBe('Sin %');
    expect(formatearPorcentajeVinculo('')).toBe('Sin %');
  });

  it('un 0 real se muestra "0%": no es lo mismo que no tener porcentaje', () => {
    expect(formatearPorcentajeVinculo('0.0000')).toBe('0%');
  });

  it('un porcentaje cargado se formatea normal', () => {
    expect(formatearPorcentajeVinculo('50.0000')).toBe('50%');
  });
});

describe('vínculo sin porcentaje', () => {
  const base = { porcentaje: null, rol: 'titular', fuente: 'municipal' };

  it('la suma del grupo lo cuenta como 0 y pide revisar', () => {
    const c = calidadDeGrupo('municipal', [titular({ porcentaje: '60.0000' }), titular({ porcentaje: null, porcentaje_valido: false })]);
    expect(c.suma_porcentaje).toBe('60.0000');
    expect(debeRevisar(c)).toBe(true);
  });

  it('editar solo el rol, dejando el porcentaje vacío, no es un error', () => {
    expect(diffVinculo(base, { porcentaje: '', rol: 'condomino', fuente: 'municipal' })).toEqual({ dto: { rol: 'condomino' }, error: null });
  });

  it('cargar por primera vez un porcentaje (incluso 0) es un cambio', () => {
    expect(diffVinculo(base, { porcentaje: '0', rol: 'titular', fuente: 'municipal' }).dto).toEqual({ porcentaje: 0 });
    expect(diffVinculo(base, { porcentaje: '40', rol: 'titular', fuente: 'municipal' }).dto).toEqual({ porcentaje: 40 });
  });

  it('vaciar un porcentaje que ya estaba cargado sigue siendo un error', () => {
    expect(diffVinculo({ ...base, porcentaje: '50.0000' }, { porcentaje: '', rol: 'titular', fuente: 'municipal' }).error).not.toBeNull();
  });
});

describe('titularidad por padrón y partida', () => {
  it('separa los grupos de una misma fuente por padrón y deja el "sin asignar" al final', () => {
    const grupos = agruparTitularidad([
      titular({ vinculo_id: 1, padron: null }),
      titular({ vinculo_id: 2, padron: '20' }),
      titular({ vinculo_id: 3, padron: '3' }),
      titular({ vinculo_id: 4, padron: '20' }),
    ]);
    expect(grupos.map((g) => g.padron)).toEqual(['3', '20', null]);
    expect(grupos[1].titulares.map((t) => t.vinculo_id)).toEqual([2, 4]);
  });

  it('la fuente sigue mandando sobre el padrón', () => {
    const grupos = agruparTitularidad([
      titular({ vinculo_id: 1, fuente: 'municipal', padron: '1' }),
      titular({ vinculo_id: 2, fuente: 'provincial_scit', padron: '9' }),
    ]);
    expect(grupos.map((g) => g.fuente)).toEqual(['provincial_scit', 'municipal']);
  });

  it('etiquetaUnidad nombra solo lo asignado', () => {
    expect(etiquetaUnidad({ padron: '123', partida: null })).toBe('Padrón 123');
    expect(etiquetaUnidad({ padron: '123', partida: '10-11' })).toBe('Padrón 123 · Partida 10-11');
    expect(etiquetaUnidad({ padron: null, partida: null })).toBe('Sin padrón ni partida asignados');
  });

  it('encuentra el diagnóstico del backend que corresponde al grupo', () => {
    const [g] = agruparTitularidad([titular({ padron: '7' })]);
    const base = { cantidad_titulares: 1, suma_porcentaje: '50.0000', suma_valida: false, porcentajes_validos: true, requiere_asignacion: false };
    const calidad = [
      { ...base, fuente: 'provincial_scit', padron: null, partida: null },
      { ...base, fuente: 'provincial_scit', padron: '7', partida: null, suma_porcentaje: '100.0000' },
    ];
    expect(calidadDelGrupo(calidad, g)?.suma_porcentaje).toBe('100.0000');
  });

  it('pide asignar solo si la carie tiene más de un padrón o partida', () => {
    expect(requiereAsignacion({ padron: null, partida: null }, { padrones: 2, partidas: 1 })).toBe(true);
    expect(requiereAsignacion({ padron: null, partida: null }, { padrones: 1, partidas: 1 })).toBe(false);
    expect(requiereAsignacion({ padron: '1', partida: null }, { padrones: 2, partidas: 2 })).toBe(false);
    expect(debeRevisar({ suma_valida: true, porcentajes_validos: true, requiere_asignacion: true })).toBe(true);
  });

  it('como el backend, un único titular sin porcentaje cuenta como 100%', () => {
    const c = calidadDeGrupo('municipal', [titular({ porcentaje: null })]);
    expect(c.suma_valida).toBe(true);
  });

  it('diffVinculo manda el padrón elegido y null al quitarlo', () => {
    const base = { porcentaje: '50.0000', rol: 'titular', fuente: 'municipal', padron: '1', partida: null };
    const form = { porcentaje: '50', rol: 'titular' as const, fuente: 'municipal' as const };
    expect(diffVinculo(base, { ...form, padron: '2', partida: '' }).dto).toEqual({ padron: '2' });
    expect(diffVinculo(base, { ...form, padron: '' }).dto).toEqual({ padron: null });
    // Sin selector (la carie no tiene padrones) no se toca.
    expect(diffVinculo(base, form).dto).toEqual({});
  });

  it('unidadInicial elige el único código y ninguno si hay varios', () => {
    expect(unidadInicial(['5'])).toBe('5');
    expect(unidadInicial(['5', '6'])).toBe('');
    expect(unidadInicial([])).toBe('');
  });
});
