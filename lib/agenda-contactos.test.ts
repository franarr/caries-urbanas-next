import { describe, expect, it } from 'vitest';
import { FILTROS_AGENDA_VACIOS, armarParametrosAgenda, contarFiltrosAgendaActivos, enlaceContacto, enlaceMapaDomicilio, lineaCarie, nroCarieCorto } from './agenda-contactos';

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

describe('nroCarieCorto', () => {
  it('rellena con ceros hasta 4 dígitos y no corta números más largos', () => {
    expect(nroCarieCorto(1)).toBe('#0001');
    expect(nroCarieCorto(435)).toBe('#0435');
    expect(nroCarieCorto(12345)).toBe('#12345');
  });
});

describe('enlaceContacto', () => {
  it('teléfono: tel: solo con dígitos y +', () => {
    expect(enlaceContacto('telefono', '342 555-1234')).toBe('tel:3425551234');
    expect(enlaceContacto('telefono', '+54 342 555 1234')).toBe('tel:+543425551234');
  });

  it('teléfono que no es un número no tiene enlace', () => {
    expect(enlaceContacto('telefono', 'llamar a la tarde')).toBeNull();
    expect(enlaceContacto('telefono', '12')).toBeNull();
  });

  it('email: mailto: si parece un email, sin parámetros extra', () => {
    expect(enlaceContacto('email', ' ana@ejemplo.com ')).toBe('mailto:ana@ejemplo.com');
    expect(enlaceContacto('email', 'ana@ejemplo.com?cc=x@y.com')).toBeNull();
    expect(enlaceContacto('email', 'no es un mail')).toBeNull();
  });

  it('domicilio y tipos desconocidos no tienen enlace', () => {
    expect(enlaceContacto('domicilio', 'Mitre 3561')).toBeNull();
    expect(enlaceContacto('otro', '3425551234')).toBeNull();
  });
});

describe('lineaCarie', () => {
  it('une el número y la dirección', () => {
    expect(lineaCarie(1, 'Mitre 3561')).toBe('#0001 · Mitre 3561');
  });

  it('sin dirección o en blanco dice "Sin dirección"', () => {
    expect(lineaCarie(435, null)).toBe('#0435 · Sin dirección');
    expect(lineaCarie(435, '   ')).toBe('#0435 · Sin dirección');
  });
});

describe('contarFiltrosAgendaActivos', () => {
  it('cuenta solo carie, vínculo y tipo; la búsqueda por texto no suma', () => {
    expect(contarFiltrosAgendaActivos({})).toBe(0);
    expect(contarFiltrosAgendaActivos({ nro_relevamiento: 12 })).toBe(1);
    expect(contarFiltrosAgendaActivos({ nro_relevamiento: 12, vinculo: 'vecino', tipo: 'email' })).toBe(3);
  });
});

describe('enlaceMapaDomicilio', () => {
  it('arma la búsqueda en el mapa con la ciudad y escapa el texto', () => {
    expect(enlaceMapaDomicilio('Mitre 3561 & 25 de Mayo')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Mitre%203561%20%26%2025%20de%20Mayo%2C%20Santa%20Fe%2C%20Argentina',
    );
  });

  it('vacío no tiene enlace', () => {
    expect(enlaceMapaDomicilio('   ')).toBeNull();
  });
});
