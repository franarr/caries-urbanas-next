'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  crearTituloEjecutivo,
  editarTituloEjecutivo,
  fetchDeudasCarie,
  formatearFechaDate,
  formatearMonto,
  guardarDeudaMunicipal,
  guardarDeudaProvincial,
  mensajeDeError,
  type DeudaMunicipal,
  type DeudaProvincial,
  type DeudasCarie,
  type TituloEjecutivo,
} from '@/lib/api-admin';
import { DeudaMunicipalForm, DeudaProvincialForm, TituloEjecutivoForm } from './AdminDeudasForms';
import { AdminRowMenu } from './AdminRowMenu';

const exento = <span className="pill">Exento</span>;

const keyDeudas = (id: number) => ['admin-ficha-deudas', id] as const;

type Modal =
  | { tipo: 'ninguno' }
  | { tipo: 'municipal'; deuda?: DeudaMunicipal }
  | { tipo: 'provincial'; deuda?: DeudaProvincial }
  | { tipo: 'titulo'; titulo?: TituloEjecutivo };

interface AdminDeudasPanelProps {
  relevamientoId: number;
  /** Códigos vinculados a la carie: el padrón (o la partida) de una deuda tiene que ser uno de estos, si no el backend responde 400. */
  padrones: string[];
  partidas: string[];
}

/**
 * Deudas municipales, títulos ejecutivos y deuda provincial (§8.16). Solo se muestra a admin/tecnico.
 * Auditado: se monta solo al abrir la pestaña, y no se persiste fuera de memoria. Solo alta y edición:
 * el backend no borra deudas ni títulos, un dato mal cargado se corrige editándolo.
 */
export function AdminDeudasPanel({ relevamientoId, padrones, partidas }: AdminDeudasPanelProps) {
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<Modal>({ tipo: 'ninguno' });
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: keyDeudas(relevamientoId),
    queryFn: () => fetchDeudasCarie(relevamientoId),
    staleTime: Infinity,
    gcTime: 1000 * 60 * 5,
    retry: false,
  });

  const abrir = (m: Modal) => { setErrorForm(null); setModal(m); };
  const cerrar = () => { setModal({ tipo: 'ninguno' }); setErrorForm(null); };

  // Cada escritura devuelve el mismo objeto del GET, ya actualizado: se pisa el cache y no se vuelve a pedir (es una lectura auditada).
  const mutGuardar = useMutation({
    mutationFn: (accion: () => Promise<DeudasCarie>) => accion(),
    onSuccess: (deudas) => {
      queryClient.setQueryData(keyDeudas(relevamientoId), deudas);
      cerrar();
    },
    onError: (err) => setErrorForm(mensajeDeError(err)),
  });

  if (isLoading) return <div className="case-card case-card-estado">Cargando deudas…</div>;
  if (error || !data) {
    return (
      <div className="case-card case-card-error">
        <span className="texto-error">No se pudieron cargar las deudas: {mensajeDeError(error)}</span>
        <div><button type="button" className="btn-outline" onClick={() => refetch()}>Reintentar</button></div>
      </div>
    );
  }

  const sinDatos = data.municipal.length === 0 && data.titulos_ejecutivos.length === 0 && data.provincial.length === 0;
  const sinPadrones = padrones.length === 0;
  const sinPartidas = partidas.length === 0;

  return (
    <>
      {sinDatos && (
        <div className="case-card">
          <div className="exp-empty">Sin deudas cargadas. El histórico fiscal puede estar incompleto para esta carie.</div>
        </div>
      )}

      <div className="case-card">
        <div className="seccion-head">
          <span className="seccion-titulo">Deuda municipal</span>
          <div className="panel-actions">
            <button type="button" className="btn-outline" disabled={sinPadrones} title={sinPadrones ? 'La carie no tiene padrones: cargalos desde Editar.' : undefined} onClick={() => abrir({ tipo: 'municipal' })}>
              Cargar deuda
            </button>
          </div>
        </div>
        {data.municipal.length === 0 ? (
          <div className="exp-empty">Sin datos municipales.</div>
        ) : (
          <table className="admin-table exp-table">
            <thead>
              <tr>
                <th>Padrón</th><th>Fecha</th><th>TGI mensual</th><th>Total TGI</th><th>Sobretasa baldío</th><th>Multa 31 bis</th><th>Vallas</th>
                <th className="exp-col-actions" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {data.municipal.map((m, i) => (
                <tr key={`${m.padron}-${m.fecha}-${i}`}>
                  <td className="data-mono" data-label="Padrón">{m.padron}</td>
                  <td data-label="Fecha">{formatearFechaDate(m.fecha)}</td>
                  {m.exento ? (
                    <td colSpan={5} data-label="Situación">{exento}</td>
                  ) : (
                    <>
                      <td data-label="TGI mensual">{formatearMonto(m.tgi_mensual)}</td>
                      <td data-label="Total TGI">{formatearMonto(m.total_tgi)}</td>
                      <td data-label="Sobretasa baldío">{m.sobretasa_baldio ? 'Sí' : 'No'}</td>
                      <td data-label="Multa 31 bis">{formatearMonto(m.multa_31bis)}</td>
                      <td data-label="Vallas">{formatearMonto(m.deuda_vallas)}</td>
                    </>
                  )}
                  <td className="exp-col-actions">
                    <AdminRowMenu items={[{ label: 'Editar', onClick: () => abrir({ tipo: 'municipal', deuda: m }) }]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="case-card">
        <div className="seccion-head">
          <span className="seccion-titulo">Títulos ejecutivos</span>
          <div className="panel-actions">
            <button type="button" className="btn-outline" disabled={sinPadrones} title={sinPadrones ? 'La carie no tiene padrones: cargalos desde Editar.' : undefined} onClick={() => abrir({ tipo: 'titulo' })}>
              Agregar título
            </button>
          </div>
        </div>
        {data.titulos_ejecutivos.length === 0 ? (
          <div className="exp-empty">Sin títulos ejecutivos.</div>
        ) : (
          <table className="admin-table exp-table">
            <thead>
              <tr>
                <th>Padrón</th><th>Número</th><th>Año</th><th>Referencia</th>
                <th className="exp-col-actions" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {data.titulos_ejecutivos.map((t) => (
                <tr key={t.id}>
                  <td className="data-mono" data-label="Padrón">{t.padron}</td>
                  <td data-label="Número">{t.numero}</td>
                  <td data-label="Año">{t.anio ?? '—'}</td>
                  <td data-label="Referencia">{t.referencia ?? '—'}</td>
                  <td className="exp-col-actions">
                    <AdminRowMenu items={[{ label: 'Editar', onClick: () => abrir({ tipo: 'titulo', titulo: t }) }]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="case-card">
        <div className="seccion-head">
          <span className="seccion-titulo">Deuda provincial</span>
          <div className="panel-actions">
            <button type="button" className="btn-outline" disabled={sinPartidas} title={sinPartidas ? 'La carie no tiene partidas: cargalas desde Editar.' : undefined} onClick={() => abrir({ tipo: 'provincial' })}>
              Cargar deuda
            </button>
          </div>
        </div>
        {data.provincial.length === 0 ? (
          <div className="exp-empty">Sin datos provinciales.</div>
        ) : (
          <table className="admin-table exp-table">
            <thead>
              <tr>
                <th>Partida</th><th>Fecha</th><th>Deuda API</th><th>Valuación</th>
                <th className="exp-col-actions" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {data.provincial.map((p, i) => (
                <tr key={`${p.partida}-${p.fecha}-${i}`}>
                  <td className="data-mono" data-label="Partida">{p.partida}</td>
                  <td data-label="Fecha">{formatearFechaDate(p.fecha)}</td>
                  {p.exento ? (
                    <td colSpan={2} data-label="Situación">{exento}</td>
                  ) : (
                    <>
                      <td data-label="Deuda API">{formatearMonto(p.deuda_api)}</td>
                      <td data-label="Valuación">{formatearMonto(p.valuacion)}</td>
                    </>
                  )}
                  <td className="exp-col-actions">
                    <AdminRowMenu items={[{ label: 'Editar', onClick: () => abrir({ tipo: 'provincial', deuda: p }) }]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal.tipo === 'municipal' && (
        <DeudaMunicipalForm
          key={modal.deuda ? `${modal.deuda.padron}-${modal.deuda.fecha}` : 'nueva'}
          padrones={padrones}
          inicial={modal.deuda}
          guardando={mutGuardar.isPending}
          error={errorForm}
          onClose={cerrar}
          onSave={(dto) => { setErrorForm(null); mutGuardar.mutate(() => guardarDeudaMunicipal(relevamientoId, dto)); }}
        />
      )}

      {modal.tipo === 'provincial' && (
        <DeudaProvincialForm
          key={modal.deuda ? `${modal.deuda.partida}-${modal.deuda.fecha}` : 'nueva'}
          partidas={partidas}
          inicial={modal.deuda}
          guardando={mutGuardar.isPending}
          error={errorForm}
          onClose={cerrar}
          onSave={(dto) => { setErrorForm(null); mutGuardar.mutate(() => guardarDeudaProvincial(relevamientoId, dto)); }}
        />
      )}

      {modal.tipo === 'titulo' && (
        <TituloEjecutivoForm
          key={modal.titulo?.id ?? 'nuevo'}
          padrones={padrones}
          inicial={modal.titulo}
          guardando={mutGuardar.isPending}
          error={errorForm}
          onClose={cerrar}
          onSaveNuevo={(dto) => { setErrorForm(null); mutGuardar.mutate(() => crearTituloEjecutivo(relevamientoId, dto)); }}
          onSaveEdicion={(dto) => {
            if (!modal.titulo) return;
            const tituloId = modal.titulo.id;
            setErrorForm(null);
            mutGuardar.mutate(() => editarTituloEjecutivo(relevamientoId, tituloId, dto));
          }}
        />
      )}
    </>
  );
}
