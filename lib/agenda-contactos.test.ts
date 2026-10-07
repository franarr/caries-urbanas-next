import { describe, expect, it } from 'vitest';
import { FILTROS_AGENDA_VACIOS, armarParametrosAgenda } from './agenda-contactos';

describe('armarParametrosAgenda', () => {
  it('sin filtros no manda nada', () => {
    expect(armarParametrosAgenda(FILTROS_AGENDA_VACIOS)).toEqual({ params: {} });
  });

  it('recorta la búsqueda y manda los filtros elegidos', () => {
    const r = armarParametrosAgenda({ q: '  Vecina  ', nroRelevamiento: '435', vinculo: 'vecino', tipo: 'telefono' });
    expect(r).toEqual({ params: { q: 'Vecina', nro_relevamiento: 435, vinculo: 'vecino', tipo: 'telefono' } });
  });

  it('un solo carácter de búsqueda es error (el backend pide mínimo 2)', () => {
    expect(armarParametrosAgenda({ ...FILTROS_AGENDA_VACIOS, q: 'a' })).toHaveProperty('error');
    expect(armarParametrosAgenda({ ...FILTROS_AGENDA_VACIOS, q: ' a ' })).toHaveProperty('error');
    expect(armarParametrosAgenda({ ...FILTROS_AGENDA_VACIOS, q: 'ab' })).toEqual({ params: { q: 'ab' } });
  });

  it('el número de carie acepta el # y rechaza lo que no es un entero positivo', () => {
    expect(armarParametrosAgenda({ ...FILTROS_AGENDA_VACIOS, nroRelevamiento: '#12' })).toEqual({ params: { nro_relevamiento: 12 } });
    for (const malo of ['0', '-3', '1.5', 'abc', '12a']) {
      expect(armarParametrosAgenda({ ...FILTROS_AGENDA_VACIOS, nroRelevamiento: malo })).toHaveProperty('error');
    }
  });
});
