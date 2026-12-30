import {
  ORIGEN_DENUNCIA_LABEL,
  estadoInfo,
  formatearFechaDate,
  formatearFechaHora,
  tipoDenunciaLabel,
  tipoVisitaLabel,
  type Denuncia,
  type HistorialEstado,
  type Proyecto,
  type Visita,
} from './api-admin';

/**
 * Cronología de actuaciones de un caso: todo lo que pasó, ordenado por fecha. Sin React ni fetch.
 * Junta cuatro fuentes que el contrato ya entrega: cambios de estado y expedientes presentados (vienen
 * en la ficha), visitas (§8.17) y denuncias asociadas (§8.9 con `relevamiento_id`).
 */
export type TipoEventoCronologia = 'estado' | 'visita' | 'expediente' | 'denuncia';

export interface EventoCronologia {
  /** Estable entre renders: sirve de `key`. */
  clave: string;
  tipo: TipoEventoCronologia;
  /** Fecha tal como llegó (DATE o timestamp): con ella se ordena. */
  fecha: string;
  /** Fecha lista para mostrar. */
  fechaTexto: string;
  titulo: string;
  /** Una línea de resumen, o null si no hay nada más que decir. */
  detalle: string | null;
  usuario: string | null;
}

export interface EntradaCronologia {
  historial: readonly HistorialEstado[];
  visitas?: readonly Visita[];
  proyectos?: readonly Proyecto[];
  denuncias?: readonly Denuncia[];
}

const LARGO_RESUMEN = 140;

/** Una sola línea: espacios y saltos juntos, y cortada con "…" si es larga. */
export function resumirTexto(texto: string | null | undefined, largo = LARGO_RESUMEN): string | null {
  const limpio = (texto ?? '').replace(/\s+/g, ' ').trim();
  if (!limpio) return null;
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
}

/** Un DATE (`2026-09-30`) o un timestamp: lo que no se puede leer como fecha no entra en la línea de tiempo. */
const marcaDeTiempo = (iso: string): number => Date.parse(iso);

const ORDEN_TIPO: Record<TipoEventoCronologia, number> = { estado: 0, visita: 1, expediente: 2, denuncia: 3 };

export function armarCronologia({ historial, visitas = [], proyectos = [], denuncias = [] }: EntradaCronologia): EventoCronologia[] {
  const eventos: EventoCronologia[] = [];

  historial.forEach((h, i) => {
    eventos.push({
      clave: `estado-${i}`,
      tipo: 'estado',
      fecha: h.fecha,
      fechaTexto: formatearFechaDate(h.fecha),
      titulo: `Estado: ${estadoInfo(h.estado).label}`,
      detalle: resumirTexto(h.nota),
      usuario: h.usuario ?? null,
    });
  });

  for (const v of visitas) {
    // La fecha de la visita es opcional: sin ella, vale el momento en que se registró.
    const conFecha = Boolean(v.fecha);
    eventos.push({
      clave: `visita-${v.id}`,
      tipo: 'visita',
      fecha: v.fecha ?? v.creado_en,
      fechaTexto: conFecha ? formatearFechaDate(v.fecha) : formatearFechaHora(v.creado_en),
      titulo: `Visita ${tipoVisitaLabel(v.tipo).toLowerCase()}`,
      detalle: resumirTexto(v.notas),
      usuario: v.usuario,
    });
  }

  for (const p of proyectos) {
    if (!p.fecha_presentacion) continue; // sin fecha no hay lugar en la línea de tiempo
    const expediente = p.numero_expediente ? `Exp. ${p.numero_expediente} · ` : '';
    eventos.push({
      clave: `expediente-${p.id}`,
      tipo: 'expediente',
      fecha: p.fecha_presentacion,
      fechaTexto: formatearFechaDate(p.fecha_presentacion),
      titulo: 'Expediente presentado',
      detalle: resumirTexto(`${expediente}${p.titulo}`),
      usuario: null,
    });
  }

  // De la denuncia solo se cuenta que existe (tipo y origen): el texto y el contacto de la persona no
  // van a la cronología; el contacto sigue siendo solo a pedido, con un clic.
  for (const d of denuncias) {
    eventos.push({
      clave: `denuncia-${d.id}`,
      tipo: 'denuncia',
      fecha: d.creado_en,
      fechaTexto: formatearFechaHora(d.creado_en),
      titulo: 'Reporte de un vecino asociado',
      detalle: `${tipoDenunciaLabel(d.tipo)} · ${ORIGEN_DENUNCIA_LABEL[d.origen] ?? d.origen}`,
      usuario: null,
    });
  }

  return eventos
    .map((e, orden) => ({ e, orden, t: marcaDeTiempo(e.fecha) }))
    .filter(({ t }) => !Number.isNaN(t))
    .sort((a, b) => b.t - a.t || ORDEN_TIPO[a.e.tipo] - ORDEN_TIPO[b.e.tipo] || a.orden - b.orden)
    .map(({ e }) => e);
}
