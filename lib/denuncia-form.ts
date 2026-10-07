import { dentroDeSantaFe, type CrearDenunciaDto, type EstadoDenuncia, type TipoDenuncia } from './api-admin';

export const DESCRIPCION_MIN = 10;
export const DESCRIPCION_MAX = 1000;
export const CONTACTO_MAX = 200;

export interface DenunciaFormValues {
  tipo: TipoDenuncia;
  descripcion: string;
  direccion: string;
  pin: { lat: number; lng: number } | null;
  contacto: string;
  /** Número de caso (`nro_relevamiento`) tal como lo escribe la persona; vacío = sin asociar. */
  nroCaso: string;
  estado: EstadoDenuncia;
}

/** Lo mínimo de un caso que hace falta para resolver su número a id. */
export interface CasoRef {
  id: number;
  nro_relevamiento: number;
}

/**
 * Valida el formulario de alta de denuncia (§8.9) y arma el DTO. Las reglas son las del backend, para
 * decirlas antes que un 400: descripción de 10 a 1000, ubicación obligatoria (pin dentro de la caja de
 * Santa Fe o dirección), contacto de hasta 200. `origen` no se manda nunca: lo fija el servidor.
 * El caso asociado se escribe por su número, que es el que la gente conoce, y acá se traduce al id.
 */
export function armarDenuncia(v: DenunciaFormValues, casos: readonly CasoRef[]): { dto: CrearDenunciaDto } | { error: string } {
  const descripcion = v.descripcion.trim();
  if (descripcion.length < DESCRIPCION_MIN) return { error: `La descripción necesita al menos ${DESCRIPCION_MIN} caracteres.` };
  if (descripcion.length > DESCRIPCION_MAX) return { error: `La descripción no puede superar los ${DESCRIPCION_MAX} caracteres.` };

  const direccion = v.direccion.trim();
  if (!v.pin && !direccion) return { error: 'Indicá la ubicación: la dirección o un punto en el mapa.' };
  if (v.pin && !dentroDeSantaFe(v.pin.lat, v.pin.lng)) return { error: 'El punto cae fuera de la ciudad de Santa Fe.' };

  const contacto = v.contacto.trim();
  if (contacto.length > CONTACTO_MAX) return { error: `El contacto no puede superar los ${CONTACTO_MAX} caracteres.` };

  const dto: CrearDenunciaDto = { tipo: v.tipo, descripcion, estado: v.estado };
  if (direccion) dto.direccion = direccion;
  if (v.pin) {
    dto.lat = v.pin.lat;
    dto.lng = v.pin.lng;
  }
  if (contacto) dto.contacto = contacto;

  const nro = v.nroCaso.trim();
  if (nro) {
    if (!/^\d+$/.test(nro)) return { error: 'El número de caso tiene que ser un número entero.' };
    const caso = casos.find((c) => c.nro_relevamiento === Number(nro));
    if (!caso) return { error: `No existe el caso N° ${nro}.` };
    dto.relevamiento_id = caso.id;
  }

  return { dto };
}
