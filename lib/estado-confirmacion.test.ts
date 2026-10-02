import { describe, expect, it } from 'vitest';
import type { DatoPendiente } from './api-admin';
import { pendientesAlConfirmar } from './estado-confirmacion';

const datos: DatoPendiente[] = [
  { campo: 'partida', estado: 'pendiente', nota: null },
  { campo: 'padron', estado: 'no_aplica', nota: 'Blanco parcelario.' },
  { campo: 'titulares', estado: 'pendiente', nota: null },
  { campo: 'direccion', estado: 'inexistente', nota: null },
];

describe('pendientesAlConfirmar', () => {
  it('al confirmar lista solo los pendientes, en el orden de la ficha', () => {
    expect(pendientesAlConfirmar(datos, 'confirmada')).toEqual(['partida', 'titulares']);
  });

  it('las marcas no_aplica e inexistente no disparan la advertencia', () => {
    const marcados: DatoPendiente[] = datos.map((d) => ({ ...d, estado: d.estado === 'pendiente' ? 'no_aplica' : d.estado }));
    expect(pendientesAlConfirmar(marcados, 'confirmada')).toEqual([]);
  });

  it('otros estados no advierten, aunque falten datos', () => {
    for (const e of ['carga', 'en_revision', 'eliminada']) expect(pendientesAlConfirmar(datos, e)).toEqual([]);
  });

  it('sin datos pendientes en la ficha no hay nada que advertir', () => {
    expect(pendientesAlConfirmar([], 'confirmada')).toEqual([]);
  });
});
