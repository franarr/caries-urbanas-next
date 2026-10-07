import type {
  CrearTituloEjecutivoDto,
  DeudaMunicipal,
  DeudaMunicipalDto,
  DeudaProvincial,
  DeudaProvincialDto,
  EditarTituloEjecutivoDto,
  TituloEjecutivo,
} from './api-admin';

/**
 * Armado y validación de los formularios de deudas (§8.16). Las reglas son las del backend, para
 * decirlas antes que un 400: fecha `AAAA-MM-DD` estricta, montos ≥ 0 con hasta 2 decimales.
 *
 * En el upsert un campo **ausente no se toca** y `null` **borra** ese monto: por eso un monto vacío se
 * omite si no había nada cargado, y se manda `null` si había algo (es la forma de borrarlo).
 */

type Resultado<T> = { dto: T } | { error: string };

/**
 * `15230.5`, `15230,5` y `1.500,50` (formato es-AR) son válidos. Vacío es `null`. Negativos, más de
 * 2 decimales o texto son error.
 */
export function parsearMonto(texto: string, etiqueta: string): { valor: number | null } | { error: string } {
  const t = texto.trim().replace(/\s/g, '');
  if (t === '') return { valor: null };
  // Con coma, el punto es separador de miles y la coma el decimal; sin coma, el punto es el decimal.
  const normal = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return { error: `${etiqueta}: ingresá un monto de 0 en adelante, con hasta 2 decimales.` };
  return { valor: Number(normal) };
}

/** `AAAA-MM-DD` y que el día exista (`2026-02-31` no). */
export function fechaValida(fecha: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!m) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  return f.getUTCFullYear() === anio && f.getUTCMonth() === mes - 1 && f.getUTCDate() === dia;
}

/** Monto del formulario → valor para el upsert: `undefined` = no tocar, `null` = borrar, número = guardar. */
function monto(texto: string, etiqueta: string, inicial: number | null | undefined): { valor: number | null | undefined } | { error: string } {
  const r = parsearMonto(texto, etiqueta);
  if ('error' in r) return r;
  if (r.valor === null) return { valor: inicial != null ? null : undefined };
  return { valor: r.valor };
}

export interface DeudaMunicipalForm {
  padron: string;
  fecha: string;
  tgiMensual: string;
  totalTgi: string;
  sobretasaBaldio: boolean;
  multa31bis: string;
  deudaVallas: string;
  exento: boolean;
}

export function deudaMunicipalInicial(d?: DeudaMunicipal | null): DeudaMunicipalForm {
  const aTexto = (n: number | null | undefined) => (n == null ? '' : String(n));
  return {
    padron: d?.padron ?? '',
    fecha: d?.fecha?.slice(0, 10) ?? '',
    tgiMensual: aTexto(d?.tgi_mensual),
    totalTgi: aTexto(d?.total_tgi),
    sobretasaBaldio: d?.sobretasa_baldio ?? false,
    multa31bis: aTexto(d?.multa_31bis),
    deudaVallas: aTexto(d?.deuda_vallas),
    exento: d?.exento ?? false,
  };
}

export function armarDeudaMunicipal(f: DeudaMunicipalForm, anterior?: DeudaMunicipal | null): Resultado<DeudaMunicipalDto> {
  if (!f.padron) return { error: 'Elegí el padrón.' };
  if (!fechaValida(f.fecha)) return { error: 'Ingresá una fecha válida.' };

  const campos = [
    ['tgi_mensual', monto(f.tgiMensual, 'TGI mensual', anterior?.tgi_mensual)],
    ['total_tgi', monto(f.totalTgi, 'Total TGI', anterior?.total_tgi)],
    ['multa_31bis', monto(f.multa31bis, 'Multa 31 bis', anterior?.multa_31bis)],
    ['deuda_vallas', monto(f.deudaVallas, 'Vallas', anterior?.deuda_vallas)],
  ] as const;

  const dto: DeudaMunicipalDto = { padron: f.padron, fecha: f.fecha, sobretasa_baldio: f.sobretasaBaldio, exento: f.exento };
  for (const [clave, r] of campos) {
    if ('error' in r) return { error: r.error };
    if (r.valor !== undefined) dto[clave] = r.valor;
  }
  return { dto };
}

export interface DeudaProvincialForm {
  partida: string;
  fecha: string;
  deudaApi: string;
  valuacion: string;
  exento: boolean;
}

export function deudaProvincialInicial(d?: DeudaProvincial | null): DeudaProvincialForm {
  const aTexto = (n: number | null | undefined) => (n == null ? '' : String(n));
  return {
    partida: d?.partida ?? '',
    fecha: d?.fecha?.slice(0, 10) ?? '',
    deudaApi: aTexto(d?.deuda_api),
    valuacion: aTexto(d?.valuacion),
    exento: d?.exento ?? false,
  };
}

export function armarDeudaProvincial(f: DeudaProvincialForm, anterior?: DeudaProvincial | null): Resultado<DeudaProvincialDto> {
  if (!f.partida) return { error: 'Elegí la partida.' };
  if (!fechaValida(f.fecha)) return { error: 'Ingresá una fecha válida.' };

  const campos = [
    ['deuda_api', monto(f.deudaApi, 'Deuda API', anterior?.deuda_api)],
    ['valuacion', monto(f.valuacion, 'Valuación', anterior?.valuacion)],
  ] as const;

  const dto: DeudaProvincialDto = { partida: f.partida, fecha: f.fecha, exento: f.exento };
  for (const [clave, r] of campos) {
    if ('error' in r) return { error: r.error };
    if (r.valor !== undefined) dto[clave] = r.valor;
  }
  return { dto };
}

export interface TituloForm {
  padron: string;
  numero: string;
  anio: string;
  referencia: string;
}

export function tituloInicial(t?: TituloEjecutivo | null): TituloForm {
  return { padron: t?.padron ?? '', numero: t?.numero ?? '', anio: t?.anio != null ? String(t.anio) : '', referencia: t?.referencia ?? '' };
}

const anioDe = (texto: string): { anio: number | null } | { error: string } => {
  const t = texto.trim();
  if (t === '') return { anio: null };
  if (!/^\d{4}$/.test(t)) return { error: 'El año tiene que tener 4 dígitos.' };
  return { anio: Number(t) };
};

/** Alta: solo el padrón es obligatorio; lo demás se manda si tiene valor. */
export function armarTituloNuevo(f: TituloForm): Resultado<CrearTituloEjecutivoDto> {
  if (!f.padron) return { error: 'Elegí el padrón.' };
  const anio = anioDe(f.anio);
  if ('error' in anio) return { error: anio.error };

  const dto: CrearTituloEjecutivoDto = { padron: f.padron };
  if (f.numero.trim()) dto.numero = f.numero.trim();
  if (anio.anio != null) dto.anio = anio.anio;
  if (f.referencia.trim()) dto.referencia = f.referencia.trim();
  return { dto };
}

/**
 * Edición: solo lo que cambió (el padrón no se edita). Un campo vaciado se manda como `null`. Sin
 * cambios es error: un body vacío es 400.
 */
export function armarTituloEdicion(f: TituloForm, anterior: TituloEjecutivo): Resultado<EditarTituloEjecutivoDto> {
  const anio = anioDe(f.anio);
  if ('error' in anio) return { error: anio.error };

  const dto: EditarTituloEjecutivoDto = {};
  const numero = f.numero.trim() || null;
  const referencia = f.referencia.trim() || null;
  if (numero !== (anterior.numero || null)) dto.numero = numero;
  if (anio.anio !== (anterior.anio ?? null)) dto.anio = anio.anio;
  if (referencia !== (anterior.referencia || null)) dto.referencia = referencia;
  if (Object.keys(dto).length === 0) return { error: 'No cambiaste ningún dato.' };
  return { dto };
}
