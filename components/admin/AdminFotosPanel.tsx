'use client';

import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  borrarMedia,
  editarMedia,
  fetchMediaCarie,
  fetchVisitasCarie,
  formatearFechaDate,
  mensajeDeError,
  subirArchivoCarie,
  tipoVisitaLabel,
  type MediaCarie,
} from '@/lib/api-admin';
import {
  ACCEPT_MEDIA,
  armarCambiosMedia,
  fechaIso,
  formatearTamano,
  normalizarFecha,
  puedePublicarse,
  validarArchivo,
} from '@/lib/media-form';
import { reducirImagen } from '@/lib/media-imagen';
import { AdminConfirmarModal } from './AdminConfirmarModal';
import { AdminModalShell } from './AdminModalShell';
import { AdminRowMenu } from './AdminRowMenu';

const keyMedia = (id: number) => ['admin-ficha-media', id] as const;
const keyVisitas = (id: number) => ['admin-ficha-visitas', id] as const;

/** Las URLs prefirmadas viven 5 min: se vuelve a pedir la galería antes de que venzan. */
const STALE_MEDIA_MS = 1000 * 60 * 3;
/** Mínimo entre dos recargas provocadas por una imagen que no cargó (URL vencida). */
const ESPERA_RECARGA_MS = 1000 * 30;

type Modal =
  | { tipo: 'ninguno' }
  | { tipo: 'subir' }
  | { tipo: 'editar'; media: MediaCarie }
  | { tipo: 'borrar'; media: MediaCarie }
  | { tipo: 'publicar'; media: MediaCarie };

interface AdminFotosPanelProps {
  relevamientoId: number;
  puedeEscribir: boolean;
  /** Solo los casos `confirmada` muestran sus fotos públicas en el mapa. */
  estadoRegistro: string;
}

export function AdminFotosPanel({ relevamientoId, puedeEscribir, estadoRegistro }: AdminFotosPanelProps) {
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<Modal>({ tipo: 'ninguno' });
  const [error, setError] = useState<string | null>(null);
  const ultimaRecarga = useRef(0);

  const { data, isLoading, error: errorCarga, refetch } = useQuery({
    queryKey: keyMedia(relevamientoId),
    queryFn: () => fetchMediaCarie(relevamientoId),
    staleTime: STALE_MEDIA_MS,
    gcTime: 1000 * 60 * 5,
  });

  const cerrar = () => setModal({ tipo: 'ninguno' });
  const refrescar = () => queryClient.invalidateQueries({ queryKey: keyMedia(relevamientoId) });

  // Una imagen que no carga casi siempre es una URL vencida: se pide la galería de nuevo (con freno).
  const alFallarImagen = () => {
    if (Date.now() - ultimaRecarga.current < ESPERA_RECARGA_MS) return;
    ultimaRecarga.current = Date.now();
    refetch();
  };

  const mutPublicar = useMutation({
    mutationFn: (v: { id: number; publica: boolean }) => editarMedia(v.id, { publica: v.publica }),
    onSuccess: () => { refrescar(); cerrar(); },
    onError: (err) => { setError(mensajeDeError(err)); cerrar(); },
  });

  const noConfirmada = estadoRegistro !== 'confirmada';

  return (
    <div className="case-card">
      <div className="seccion-head">
        <span className="seccion-titulo">Fotos y documentos{data ? ` (${data.length})` : ''}</span>
        {puedeEscribir && (
          <div className="panel-actions">
            <button type="button" className="btn-outline" onClick={() => { setError(null); setModal({ tipo: 'subir' }); }}>
              Subir foto
            </button>
          </div>
        )}
      </div>

      {error && <div className="crud-error" role="alert">{error}</div>}

      {isLoading ? (
        <div className="exp-empty">Cargando fotos…</div>
      ) : errorCarga ? (
        <div className="exp-empty">
          <span className="texto-error">No se pudieron cargar las fotos: {mensajeDeError(errorCarga)}</span>{' '}
          <button type="button" className="btn-outline" onClick={() => refetch()}>Reintentar</button>
        </div>
      ) : !data || data.length === 0 ? (
        <div className="exp-empty">Sin fotos ni documentos cargados.</div>
      ) : (
        <div className="fotos-grid">
          {data.map((m) => (
            <article key={m.id} className="foto-card">
              <a className="foto-thumb" href={m.url} target="_blank" rel="noopener noreferrer" title="Abrir en una pestaña nueva">
                {m.tipo === 'foto' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url} alt={m.descripcion ?? 'Foto del inmueble'} loading="lazy" onError={alFallarImagen} />
                ) : (
                  <span className="foto-doc">
                    <strong>PDF</strong>
                    <span>Abrir documento</span>
                  </span>
                )}
              </a>
              <div className="foto-body">
                <div className="foto-head">
                  <span className={`pill${m.publica ? ' pill-warn' : ''}`}>{m.publica ? 'Pública' : 'Privada'}</span>
                  {puedeEscribir && (
                    <AdminRowMenu
                      items={[
                        { label: 'Editar', onClick: () => { setError(null); setModal({ tipo: 'editar', media: m }); } },
                        { label: 'Eliminar', onClick: () => { setError(null); setModal({ tipo: 'borrar', media: m }); }, danger: true },
                      ]}
                    />
                  )}
                </div>
                <p className="foto-desc">{m.descripcion || <span className="text-muted-inline">Sin epígrafe</span>}</p>
                <p className="foto-meta">
                  {m.fecha ? `Tomada el ${formatearFechaDate(m.fecha)}` : 'Sin fecha de toma'} · {formatearTamano(m.tamano_bytes)}
                  {m.subida_por ? ` · ${m.subida_por}` : ''}
                </p>
                {puedePublicarse(m) && puedeEscribir && (
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={m.publica}
                      disabled={mutPublicar.isPending}
                      onChange={(e) => {
                        setError(null);
                        if (e.target.checked) setModal({ tipo: 'publicar', media: m });
                        else mutPublicar.mutate({ id: m.id, publica: false });
                      }}
                    />
                    Mostrar en el mapa público
                  </label>
                )}
                {m.publica && noConfirmada && (
                  <p className="foto-aviso">No se ve en el mapa hasta que el caso esté confirmado.</p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {modal.tipo === 'subir' && (
        <SubirForm relevamientoId={relevamientoId} onClose={cerrar} onSubido={() => { refrescar(); cerrar(); }} />
      )}

      {modal.tipo === 'editar' && (
        <EditarForm
          key={modal.media.id}
          media={modal.media}
          relevamientoId={relevamientoId}
          onClose={cerrar}
          onGuardado={() => { refrescar(); cerrar(); }}
        />
      )}

      {modal.tipo === 'borrar' && (
        <AdminConfirmarModal
          titulo={modal.media.tipo === 'foto' ? 'Eliminar foto' : 'Eliminar documento'}
          texto={`¿Eliminar ${modal.media.tipo === 'foto' ? 'la foto' : 'el documento'}${modal.media.descripcion ? ` "${modal.media.descripcion}"` : ''}? Sale de la galería y, si era pública, del mapa. El archivo se conserva en el almacenamiento.`}
          confirmarLabel="Eliminar"
          enCursoLabel="Eliminando…"
          onConfirmar={async () => { await borrarMedia(modal.media.id); await refrescar(); }}
          onClose={cerrar}
        />
      )}

      {modal.tipo === 'publicar' && (
        <AdminModalShell
          titulo="Mostrar en el mapa público"
          chico
          bloqueado={mutPublicar.isPending}
          onClose={cerrar}
          acciones={(cerrarModal) => (
            <>
              <button type="button" className="btn-outline" onClick={cerrarModal} disabled={mutPublicar.isPending}>Cancelar</button>
              <button type="button" className="btn-main" disabled={mutPublicar.isPending} onClick={() => mutPublicar.mutate({ id: modal.media.id, publica: true })}>
                {mutPublicar.isPending ? 'Publicando…' : 'Publicar'}
              </button>
            </>
          )}
        >
          <div className="crud-form">
            <p>Cualquier persona va a poder ver esta foto en el mapa público.</p>
            <ul className="foto-advertencias">
              <li>Revisá que no se vean personas, patentes ni el interior de una vivienda.</li>
              <li>El epígrafe también es público: no debe tener datos personales.</li>
              {noConfirmada && <li>El caso no está confirmado: la foto no se va a ver hasta que lo esté.</li>}
            </ul>
          </div>
        </AdminModalShell>
      )}
    </div>
  );
}

function useVisitas(relevamientoId: number) {
  return useQuery({ queryKey: keyVisitas(relevamientoId), queryFn: () => fetchVisitasCarie(relevamientoId) });
}

function SelectorVisita({ id, relevamientoId, valor, onChange }: { id: string; relevamientoId: number; valor: string; onChange: (v: string) => void }) {
  const { data: visitas } = useVisitas(relevamientoId);
  return (
    <div className="form-field">
      <label className="form-label" htmlFor={id}>Visita (opcional)</label>
      <select id={id} className="form-select" value={valor} onChange={(e) => onChange(e.target.value)}>
        <option value="">Sin visita</option>
        {visitas?.map((v) => (
          <option key={v.id} value={v.id}>{formatearFechaDate(v.fecha)} · {tipoVisitaLabel(v.tipo)}</option>
        ))}
      </select>
    </div>
  );
}

const PASO_LABEL = { preparando: 'Preparando…', subiendo: 'Subiendo…', registrando: 'Registrando…' } as const;

function SubirForm({ relevamientoId, onClose, onSubido }: { relevamientoId: number; onClose: () => void; onSubido: () => void }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [fecha, setFecha] = useState(() => fechaIso(new Date()));
  const [descripcion, setDescripcion] = useState('');
  const [visita, setVisita] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [paso, setPaso] = useState<keyof typeof PASO_LABEL | null>(null);
  const guardando = paso !== null;

  const elegirArchivo = (f: File | null) => {
    setError(null);
    if (!f) { setArchivo(null); return; }
    const problema = validarArchivo(f);
    if (problema) { setArchivo(null); setError(problema); return; }
    setArchivo(f);
  };

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    if (!archivo) { setError('Elegí un archivo.'); return; }
    const f = normalizarFecha(fecha);
    if ('error' in f) { setError(f.error); return; }
    setError(null);
    setPaso('preparando');
    try {
      const listo = await reducirImagen(archivo);
      const problema = validarArchivo(listo);
      if (problema) throw new Error(problema);
      await subirArchivoCarie(
        relevamientoId,
        listo,
        { fecha: f.valor, descripcion: descripcion.trim() || null, visitaId: visita ? Number(visita) : null },
        setPaso,
      );
      onSubido();
    } catch (err) {
      setError(mensajeDeError(err));
      setPaso(null);
    }
  };

  return (
    <AdminModalShell
      titulo="Subir foto o documento"
      chico
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={enviar}
      hint="La foto queda privada. Para mostrarla en el mapa público la publicás después."
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={guardando || !archivo}>{paso ? PASO_LABEL[paso] : 'Subir'}</button>
        </>
      )}
    >
      <div className="crud-form">
        <div className="form-field">
          <label className="form-label" htmlFor="foto-archivo">Archivo</label>
          <input id="foto-archivo" type="file" className="form-input" accept={ACCEPT_MEDIA} disabled={guardando} onChange={(e) => elegirArchivo(e.target.files?.[0] ?? null)} />
          <span className="nota-campo">JPG, PNG o WebP (hasta 10 MB; las fotos grandes se reducen solas) o PDF.</span>
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="foto-fecha">Fecha de la toma</label>
          <input id="foto-fecha" type="date" className="form-input" max={fechaIso(new Date())} value={fecha} onChange={(e) => setFecha(e.target.value)} disabled={guardando} />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="foto-desc">Epígrafe</label>
          <input id="foto-desc" type="text" className="form-input" maxLength={300} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} disabled={guardando} placeholder="Ej: Frente, vereda con pasto alto" />
          <span className="nota-campo">Si la publicás, el epígrafe también es público: sin datos personales.</span>
        </div>
        <SelectorVisita id="foto-visita" relevamientoId={relevamientoId} valor={visita} onChange={setVisita} />
        {error && <div className="crud-error" role="alert">{error}</div>}
      </div>
    </AdminModalShell>
  );
}

function EditarForm({ media, relevamientoId, onClose, onGuardado }: { media: MediaCarie; relevamientoId: number; onClose: () => void; onGuardado: () => void }) {
  const [fecha, setFecha] = useState(media.fecha?.slice(0, 10) ?? '');
  const [descripcion, setDescripcion] = useState(media.descripcion ?? '');
  const [visita, setVisita] = useState(media.visita_id != null ? String(media.visita_id) : '');
  const [error, setError] = useState<string | null>(null);

  const mut = useMutation({
    mutationFn: (cambios: ReturnType<typeof armarCambiosMedia>) => editarMedia(media.id, cambios),
    onSuccess: onGuardado,
    onError: (err) => setError(mensajeDeError(err)),
  });

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const f = normalizarFecha(fecha);
    if ('error' in f) { setError(f.error); return; }
    const cambios = armarCambiosMedia(media, { fecha: f.valor, descripcion, visitaId: visita ? Number(visita) : null });
    if (Object.keys(cambios).length === 0) { onClose(); return; }
    setError(null);
    mut.mutate(cambios);
  };

  return (
    <AdminModalShell
      titulo={media.tipo === 'foto' ? 'Editar foto' : 'Editar documento'}
      chico
      bloqueado={mut.isPending}
      onClose={onClose}
      onSubmit={enviar}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={mut.isPending}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={mut.isPending}>{mut.isPending ? 'Guardando…' : 'Guardar'}</button>
        </>
      )}
    >
      <div className="crud-form">
        <div className="form-field">
          <label className="form-label" htmlFor="foto-ed-fecha">Fecha de la toma</label>
          <input id="foto-ed-fecha" type="date" className="form-input" max={fechaIso(new Date())} value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="foto-ed-desc">Epígrafe</label>
          <input id="foto-ed-desc" type="text" className="form-input" maxLength={300} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} />
          {media.publica && <span className="nota-campo">Esta foto es pública: el epígrafe también lo es.</span>}
        </div>
        <SelectorVisita id="foto-ed-visita" relevamientoId={relevamientoId} valor={visita} onChange={setVisita} />
        {error && <div className="crud-error" role="alert">{error}</div>}
      </div>
    </AdminModalShell>
  );
}
