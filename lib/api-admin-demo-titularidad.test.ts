import { describe, expect, it, vi } from 'vitest';
import {
  borrarContactoDemo,
  buscarTitularesDemo,
  crearContactoDemo,
  editarContactoDemo,
  editarPersonaDemo,
  editarVinculoDemo,
  fichaDemo,
  loginDemo,
  quitarVinculoDemo,
  vincularTitularDemo,
} from './api-admin-demo';

// Titulares y contactos (§8.14, §8.15). Los stores de personas, vínculos y
// contactos son de módulo y no se resetean entre tests: cada test usa su
// propio id de caso y, si crea personas, un DNI propio. Todo es ficticio.

describe('fichaDemo: titularidad', () => {
  it('trae un grupo SCIT que suma 100% y uno municipal que suma 80% (revisar)', () => {
    const ficha = fichaDemo(7101);
    const calidad = (f: string) => ficha.titularidad_calidad?.find((c) => c.fuente === f);
    expect(calidad('provincial_scit')?.suma_valida).toBe(true);
    expect(calidad('municipal')?.suma_valida).toBe(false);
    expect(calidad('municipal')?.suma_porcentaje).toBe('80.0000');
  });

  it('incluye un titular fallecido y uno con supervivencia desconocida', () => {
    const estados = fichaDemo(7102).titulares?.map((t) => t.estado_supervivencia);
    expect(estados).toContain('fallecido');
    expect(estados).toContain('desconocido');
  });

  it('los titulares salen ordenados por precedencia de fuente', () => {
    const fuentes = fichaDemo(7103).titulares?.map((t) => t.fuente) ?? [];
    expect(fuentes[0]).toBe('provincial_scit');
    expect(fuentes[fuentes.length - 1]).toBe('municipal');
  });

  it('el rol `lectura` no recibe las claves (ausentes, no null)', () => {
    const memoria: Record<string, string> = {};
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (k: string) => memoria[k] ?? null,
        setItem: (k: string, v: string) => { memoria[k] = v; },
        removeItem: (k: string) => { delete memoria[k]; },
      },
    });
    try {
      loginDemo('lectura');
      const ficha = fichaDemo(7104);
      expect('titulares' in ficha).toBe(false);
      expect('contactos' in ficha).toBe(false);
      expect('titularidad_calidad' in ficha).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('buscarTitularesDemo', () => {
  it('rechaza términos de menos de 3 caracteres', async () => {
    await expect(buscarTitularesDemo('ab')).rejects.toMatchObject({ status: 400 });
  });

  it('encuentra por nombre sin importar acentos ni mayúsculas', async () => {
    const r = await buscarTitularesDemo('garcia maria');
    expect(r.map((p) => p.id)).toContain(101);
  });

  it('encuentra por el comienzo de un DNI', async () => {
    const r = await buscarTitularesDemo('1000000');
    expect(r.length).toBeGreaterThan(1);
  });
});

describe('vincularTitularDemo', () => {
  it('vincular una persona existente la suma al grupo de su fuente', async () => {
    const ficha = await vincularTitularDemo(7201, { titular_id: 105, porcentaje: 10, fuente: 'vecino' });
    const t = ficha.titulares?.find((x) => x.titular_id === 105);
    expect(t?.fuente).toBe('vecino');
    expect(t?.rol).toBe('titular'); // default del contrato
    expect(t?.porcentaje).toBe('10.0000');
  });

  it('el mismo titular con el mismo rol y fuente es un 409 sin titularId', async () => {
    await vincularTitularDemo(7202, { titular_id: 105, fuente: 'otro' });
    const error = await vincularTitularDemo(7202, { titular_id: 105, fuente: 'otro' }).catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 409 });
    expect((error as { titularId?: number }).titularId).toBeUndefined();
  });

  it('crear una persona con un DNI que ya existe es un 409 con el titularId de la existente', async () => {
    await expect(
      vincularTitularDemo(7203, { titular: { nombre: 'OTRO NOMBRE', tipo: 'fisica', dni: '10.000.005' }, fuente: 'municipal' }),
    ).rejects.toMatchObject({ status: 409, titularId: 105 });
  });

  it('crear una persona nueva y vincularla', async () => {
    const ficha = await vincularTitularDemo(7204, {
      titular: { nombre: 'NUEVA PERSONA (DEMO)', tipo: 'fisica', dni: '20200204' },
      porcentaje: 5,
      rol: 'condomino',
      fuente: 'relevamiento_propio',
    });
    const t = ficha.titulares?.find((x) => x.nombre === 'NUEVA PERSONA (DEMO)');
    expect(t?.dni).toBe('20200204');
    expect(t?.fuente).toBe('relevamiento_propio');
  });

  it('mandar titular_id y titular a la vez es un 400', async () => {
    await expect(
      vincularTitularDemo(7205, { titular_id: 105, titular: { nombre: 'X', tipo: 'fisica' }, fuente: 'otro' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('un CUIT que no tiene 11 dígitos es un 400', async () => {
    await expect(
      vincularTitularDemo(7206, { titular: { nombre: 'CUIT CORTO (DEMO)', tipo: 'fisica', cuit: '2012345' }, fuente: 'otro' }),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('editarVinculoDemo y quitarVinculoDemo', () => {
  it('corregir el porcentaje recalcula la suma del grupo', async () => {
    const vinculo = fichaDemo(7301).titulares!.find((t) => t.fuente === 'municipal' && t.titular_id === 104)!;
    const ficha = await editarVinculoDemo(7301, vinculo.vinculo_id, { porcentaje: 40 });
    expect(ficha.titularidad_calidad?.find((c) => c.fuente === 'municipal')?.suma_valida).toBe(true);
  });

  it('un PATCH sin campos es un 400', async () => {
    const id = fichaDemo(7302).titulares![0].vinculo_id;
    await expect(editarVinculoDemo(7302, id, {})).rejects.toMatchObject({ status: 400 });
  });

  it('cambiar rol a una combinación ya usada por la misma persona es un 409', async () => {
    await vincularTitularDemo(7303, { titular_id: 105, rol: 'titular', fuente: 'otro' });
    const ficha = await vincularTitularDemo(7303, { titular_id: 105, rol: 'condomino', fuente: 'otro' });
    const id = ficha.titulares!.find((t) => t.titular_id === 105 && t.rol === 'condomino')!.vinculo_id;
    await expect(editarVinculoDemo(7303, id, { rol: 'titular' })).rejects.toMatchObject({ status: 409 });
  });

  it('quitar el vínculo no borra a la persona ni sus contactos', async () => {
    const vinculo = fichaDemo(7304).titulares!.find((t) => t.titular_id === 101)!;
    const ficha = await quitarVinculoDemo(7304, vinculo.vinculo_id);
    expect(ficha.titulares?.some((t) => t.titular_id === 101)).toBe(false);
    expect(ficha.contactos?.some((c) => c.titular_id === 101)).toBe(true);
    expect((await buscarTitularesDemo('garcia maria')).map((p) => p.id)).toContain(101);
  });

  it('quitar un vínculo inexistente es un 404', async () => {
    await expect(quitarVinculoDemo(7305, 999999)).rejects.toMatchObject({ status: 404 });
  });
});

describe('editarPersonaDemo', () => {
  it('cambia la persona en todas las caries donde figura', async () => {
    await vincularTitularDemo(7401, { titular_id: 103, fuente: 'otro', rol: 'otro' });
    await editarPersonaDemo(103, { domicilio_fiscal: 'Domicilio nuevo (demostración)' });
    expect(fichaDemo(7401).titulares?.find((t) => t.titular_id === 103)?.domicilio_fiscal).toBe('Domicilio nuevo (demostración)');
    expect(fichaDemo(7402).titulares?.find((t) => t.titular_id === 103)?.domicilio_fiscal).toBe('Domicilio nuevo (demostración)');
  });

  it('un DNI que ya es de otra persona es un 409 con el titularId de esa persona', async () => {
    await expect(editarPersonaDemo(104, { dni: '10000001' })).rejects.toMatchObject({ status: 409, titularId: 101 });
  });

  it('un PATCH sin campos es un 400', async () => {
    await expect(editarPersonaDemo(104, {})).rejects.toMatchObject({ status: 400 });
  });
});

describe('contactos demo', () => {
  it('alta con un titular de esta carie', async () => {
    const ficha = await crearContactoDemo(7501, { titular_id: 101, vinculo: 'familiar', tipo: 'email', valor: 'ficticio@example.com' });
    const c = ficha.contactos?.find((x) => x.valor === 'ficticio@example.com');
    expect(c?.nombre).toBe('GARCÍA MARÍA (DEMO)');
    expect(c?.tipo).toBe('email');
  });

  it('alta con un titular que no está vinculado a esta carie es un 400', async () => {
    await expect(crearContactoDemo(7502, { titular_id: 105, tipo: 'telefono', valor: '342-000' })).rejects.toMatchObject({ status: 400 });
  });

  it('alta sin titular ni nombre es un 400', async () => {
    await expect(crearContactoDemo(7503, { tipo: 'telefono', valor: '342-000' })).rejects.toMatchObject({ status: 400 });
  });

  it('el vínculo por defecto es `otro`', async () => {
    const ficha = await crearContactoDemo(7504, { nombre: 'Vecino ficticio', tipo: 'telefono', valor: '342-111' });
    expect(ficha.contactos?.find((c) => c.valor === '342-111')?.vinculo).toBe('otro');
  });

  it('editar con nota: null borra la nota', async () => {
    const original = fichaDemo(7505).contactos!.find((c) => c.nota)!;
    const ficha = await editarContactoDemo(7505, original.id, { nota: null });
    expect(ficha.contactos?.find((c) => c.id === original.id)?.nota).toBeNull();
  });

  it('vaciar el nombre de un contacto sin titular es un 400', async () => {
    const sinTitular = fichaDemo(7506).contactos!.find((c) => c.titular_id == null)!;
    await expect(editarContactoDemo(7506, sinTitular.id, { nombre: '  ' })).rejects.toMatchObject({ status: 400 });
  });

  it('borrar lo saca de la ficha; borrar uno inexistente es un 404', async () => {
    const contacto = fichaDemo(7507).contactos![0];
    const ficha = await borrarContactoDemo(7507, contacto.id);
    expect(ficha.contactos?.some((c) => c.id === contacto.id)).toBe(false);
    await expect(borrarContactoDemo(7507, contacto.id)).rejects.toMatchObject({ status: 404 });
  });
});
