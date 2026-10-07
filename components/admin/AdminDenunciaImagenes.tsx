'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchMediaDenuncia, formatearFechaDate, mensajeDeError, subirArchivoDenuncia } from '@/lib/api-admin';
import { ACCEPT_MEDIA, fechaIso, normalizarFecha, validarArchivo } from '@/lib/media-form';
import { reducirImagen } from '@/lib/media-imagen';
import { AdminModalShell } from './AdminModalShell';

const textoCantidad = (n: number) => (n === 0 ? 'Imágenes' : n === 1 ? 'Ver 1 imagen' : `Ver ${n} imágenes`);

/**
 * Imágenes de una denuncia (§8.18): las que subió el vecino desde el mapa y las que agrega el equipo.
 * Es contenido de un vecino, solo admin/técnico. El resultado vive en memoria mientras el modal está abierto:
 * `gcTime: 0` lo descarta al cerrar y las URLs prefirmadas (5 min) no se guardan en ningún otro lado.
 */
export function AdminDenunciaImagenes({ denunciaId, cantidad }: { denunciaId: number; cantidad: number }) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button type="button" className="action-btn-link" onClick={() => setAbierto(true)}>
        {textoCantidad(cantidad)}
      </button>
      {abierto && <ModalImagenes denunciaId={denunciaId} onClose={() => setAbierto(false)} />}
    </>
  );
}

const PASO_LABEL = { preparando: 'Preparando…', subiendo: 'Subiendo…', registrando: 'Registrando…' } as const;

function ModalImagenes({ denunciaId, onClose }: { denunciaId: number; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching, error: errorCarga, refetch } = useQuery({
    queryKey: ['admin-denuncia-media', denunciaId] as const,
    queryFn: () => fetchMediaDenuncia(denunciaId),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const [archivo, setArchivo] = useState<File | null>(null);
  const [fecha, setFecha] = useState(() => fechaIso(new Date()));
  const [error, setError] = useState<string | null>(null);
  const [paso, setPaso] = useState<keyof typeof PASO_LABEL | null>(null);
  const subiendo = paso !== null;

  const elegir = (f: File | null) => {
    setError(null);
    if (!f) { setArchivo(null); return; }
    const problema = validarArchivo(f);
    if (problema) { setArchivo(null); setError(problema); return; }
    setArchivo(f);
  };

  const agregar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subiendo) return;
    if (!archivo) { setError('Elegí un archivo.'); return; }
    const f = normalizarFecha(fecha);
    if ('error' in f) { setError(f.error); return; }
    setError(null);
    setPaso('preparando');
    try {
      const listo = await reducirImagen(archivo);
      const problema = validarArchivo(listo);
      if (problema) throw new Error(problema);
      await subirArchivoDenuncia(denunciaId, listo, f.valor, setPaso);
      setArchivo(null);
      setFecha(fechaIso(new Date()));
      await refetch();
      // El contador del listado y de la ficha cuenta las imágenes registradas.
      queryClient.invalidateQueries({ queryKey: ['admin-denuncias'] });
      queryClient.invalidateQueries({ queryKey: ['admin-ficha-denuncias'] });
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setPaso(null);
    }
  };

  return (
    <AdminModalShell
      titulo={`Imágenes de la denuncia #${denunciaId}`}
      hint="Contenido de un vecino: solo lo ve el equipo y nunca se publica."
      ancho
      bloqueado={subiendo}
      onClose={onClose}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={() => refetch()} disabled={subiendo || isFetching}>
            {isFetching ? 'Cargando…' : 'Volver a cargar'}
          </button>
          <button type="button" className="btn-main" onClick={cerrar} disabled={subiendo}>Cerrar</button>
        </>
      )}
    >
      <div className="crud-form">
        {isLoading ? (
          <div className="exp-empty">Cargando imágenes…</div>
        ) : errorCarga ? (
          <div className="exp-empty">
            <span className="texto-error">No se pudieron cargar las imágenes: {mensajeDeError(errorCarga)}</span>
          </div>
        ) : !data || data.length === 0 ? (
          <div className="exp-empty">Esta denuncia no tiene imágenes.</div>
        ) : (
          <div className="fotos-grid">
            {data.map((m) => (
              <a key={m.id} className="foto-card foto-thumb" href={m.url} target="_blank" rel="noopener noreferrer" title="Abrir en una pestaña nueva">
                {m.tipo === 'foto' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.url} alt={`Imagen de la denuncia, ${formatearFechaDate(m.fecha ?? m.creado_en)}`} loading="lazy" />
                ) : (
                  <span className="foto-doc">
                    <strong>PDF</strong>
                    <span>Abrir documento</span>
                  </span>
                )}
              </a>
            ))}
          </div>
        )}
        <p className="nota-campo">Si una imagen no carga, probablemente venció su enlace (dura 5 minutos): usá “Volver a cargar”.</p>

        <form className="denuncia-img-form" onSubmit={agregar}>
          <div className="seccion-titulo">Agregar imagen</div>
          <div className="form-field">
            <label className="form-label" htmlFor={`den-img-archivo-${denunciaId}`}>Archivo</label>
            <input
              id={`den-img-archivo-${denunciaId}`}
              type="file"
              className="form-input"
              accept={ACCEPT_MEDIA}
              disabled={subiendo}
              onChange={(e) => elegir(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor={`den-img-fecha-${denunciaId}`}>Fecha (opcional)</label>
            <input
              id={`den-img-fecha-${denunciaId}`}
              type="date"
              className="form-input"
              max={fechaIso(new Date())}
              value={fecha}
              disabled={subiendo}
              onChange={(e) => setFecha(e.target.value)}
            />
          </div>
          {error && <div className="crud-error" role="alert">{error}</div>}
          <div>
            <button type="submit" className="btn-outline" disabled={subiendo || !archivo}>
              {paso ? PASO_LABEL[paso] : 'Agregar imagen'}
            </button>
          </div>
        </form>
      </div>
    </AdminModalShell>
  );
}
