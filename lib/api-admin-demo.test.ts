import { describe, expect, it } from 'vitest';
import { editarRelevamientoDemo, marcarDatoPendienteDemo } from './api-admin-demo';

// `datosPendientesOverrides` (en api-admin-demo.ts) es un Map a nivel de
// módulo sin reset entre tests: cada `it()` usa un id numérico propio para
// no pisar el estado de otro test de este archivo.

describe('editarRelevamientoDemo', () => {
  it('fusiona el DTO sobre la ficha demo base, dejando lo no enviado sin tocar', async () => {
    const ficha = await editarRelevamientoDemo(9001, { nombre: 'Nuevo nombre' });
    expect(ficha.nombre).toBe('Nuevo nombre');
    expect(ficha.direccion).toBe('San Martín 1234'); // valor base de fichaDemo, no vino en el dto
  });

  it('superficie numérica en el dto se guarda como string con .toFixed(2)', async () => {
    const ficha = await editarRelevamientoDemo(9002, { superficie_terreno_m2: 500, sup_construida_m2: 312.5 });
    expect(ficha.superficie_terreno_m2).toBe('500.00');
    expect(ficha.sup_construida_m2).toBe('312.50');
  });

  it('superficie_terreno_m2: null explícito se preserva como null', async () => {
    const ficha = await editarRelevamientoDemo(9003, { superficie_terreno_m2: null });
    expect(ficha.superficie_terreno_m2).toBeNull();
  });

  it('clave de superficie ausente del dto no toca el valor base', async () => {
    const ficha = await editarRelevamientoDemo(9004, { nombre: 'Otro nombre' });
    expect(ficha.superficie_terreno_m2).toBe('480.00'); // valor base de fichaDemo
  });
});

describe('marcarDatoPendienteDemo', () => {
  it('marca un campo con nota y deja los demás campos pendientes intactos', async () => {
    const ficha = await marcarDatoPendienteDemo(9101, 'padron', { estado: 'no_aplica', nota: 'No corresponde.' });
    const padron = ficha.datos_pendientes.find((d) => d.campo === 'padron');
    const partida = ficha.datos_pendientes.find((d) => d.campo === 'partida');
    expect(padron).toEqual({ campo: 'padron', estado: 'no_aplica', nota: 'No corresponde.' });
    expect(partida?.estado).toBe('pendiente'); // sin tocar
  });

  it('deshacer (estado: "pendiente") limpia la nota aunque llegue una nota en el dto', async () => {
    await marcarDatoPendienteDemo(9102, 'padron', { estado: 'inexistente', nota: 'Se buscó y no hay.' });
    const ficha = await marcarDatoPendienteDemo(9102, 'padron', { estado: 'pendiente', nota: 'esto se ignora' });
    const padron = ficha.datos_pendientes.find((d) => d.campo === 'padron');
    expect(padron).toEqual({ campo: 'padron', estado: 'pendiente', nota: null });
  });

  it('nota vacía o solo espacios se guarda como null', async () => {
    const ficha = await marcarDatoPendienteDemo(9103, 'direccion', { estado: 'no_aplica', nota: '   ' });
    const direccion = ficha.datos_pendientes.find((d) => d.campo === 'direccion');
    expect(direccion?.nota).toBeNull();
  });

  it('marcar y después deshacer en secuencia refleja el último estado', async () => {
    await marcarDatoPendienteDemo(9104, 'titulares', { estado: 'no_aplica', nota: 'Blanco parcelario.' });
    const marcada = await marcarDatoPendienteDemo(9104, 'titulares', { estado: 'inexistente', nota: 'Se buscó y no hay.' });
    const titularesMarcado = marcada.datos_pendientes.find((d) => d.campo === 'titulares');
    expect(titularesMarcado?.estado).toBe('inexistente');

    const deshecha = await marcarDatoPendienteDemo(9104, 'titulares', { estado: 'pendiente' });
    const titularesDeshecho = deshecha.datos_pendientes.find((d) => d.campo === 'titulares');
    expect(titularesDeshecho).toEqual({ campo: 'titulares', estado: 'pendiente', nota: null });
  });
});
