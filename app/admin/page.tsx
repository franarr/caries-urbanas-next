'use client';

import React, { Suspense, useState, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  borrarContacto,
  cambiarEstado,
  corregirGeo,
  crearContacto,
  crearProyecto,
  crearRelevamiento,
  descargarExport,
  desvincularProyecto,
  editarContacto,
  editarPersona,
  editarProyecto,
  editarRelevamiento,
  editarVinculo,
  fetchCatalogos,
  fetchFichaCompleta,
  fetchProyectos,
  fetchTodosRelevamientos,
  fichaAResumen,
  marcarDatoPendiente,
  mensajeDeError,
  puedeEscribir,
  quitarVinculo,
  refrescarAgregados,
  vincularProyecto,
  vincularTitular,
  type CambiarEstadoDto,
  type CampoPendiente,
  type CrearContactoDto,
  type CrearEditarProyectoDto,
  type EditarContactoDto,
  type EditarPersonaDto,
  type EditarVinculoDto,
  type FichaCompleta,
  type FormatoExport,
  type MarcarDatoPendienteDto,
  type ProyectoCatalogo,
  type RelevamientoResumen,
  type VincularTitularDto,
  useUsuarioSesion,
} from '@/lib/api-admin';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminFooter } from '@/components/admin/AdminFooter';
import { AdminFigmaDashboard } from '@/components/admin/AdminFigmaDashboard';
import { AdminFigmaFicha } from '@/components/admin/AdminFigmaFicha';
import { AdminCrudModal, type CampoFoco, type CrudResultado } from '@/components/admin/AdminCrudModal';
import { AdminEstadoModal } from '@/components/admin/AdminEstadoModal';
import { keyFicha, parseCasoParam, parseTabParam, parseVistaParam, urlAdmin, type TabFicha, type VistaListado } from '@/lib/admin-nav';
import { FILTROS_INICIALES, aplicarFiltros, nrosParaExport, resumenListado, textoResumen, type FiltrosListado } from '@/lib/filtros-listado';

type Modal =
  | { tipo: 'ninguno' }
  /** `geo`: el punto elegido en el mapa grande ("Agregar relevamiento acá"). */
  | { tipo: 'alta'; geo?: { lat: number; lng: number } }
  | { tipo: 'editar'; ficha: FichaCompleta; foco?: CampoFoco }
  | { tipo: 'estado'; ficha: FichaCompleta };

type Toast = { texto: string; error?: boolean; onDeshacer?: () => void };

const KEY_LISTADO = ['admin-relevamientos'] as const;
const KEY_PROYECTOS = ['admin-proyectos'] as const;

/**
 * La ficha completa es una lectura auditada. Se guarda en memoria unos minutos
 * (nunca en disco) para que "atrás" y "adelante" no la pidan de nuevo; abrir un
 * caso con un clic sí la vuelve a pedir (ver `handleSelectCase`).
 */
const GC_FICHA_MS = 1000 * 60 * 5;

// useSearchParams necesita un Suspense por encima (guía de Next: use-search-params).
export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <AdminPanel />
    </Suspense>
  );
}

function AdminPanel() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  // La vista sale de la URL: sin ?caso= es el listado, con ?caso=<id> es la ficha.
  const casoId = parseCasoParam(searchParams.get('caso'));
  const tab = parseTabParam(searchParams.get('tab'));
  const vista = parseVistaParam(searchParams.get('vista'));
  // Último caso abierto: sigue resaltado en el mapa al volver al listado.
  const [ultimoCasoId, setUltimoCasoId] = useState<number | null>(casoId);
  // ¿Se abrió la ficha desde el listado, dentro de la app? Decide si "volver" hace back() o replace().
  const abiertoDesdeListado = useRef(false);
  const [filtros, setFiltros] = useState<FiltrosListado>(FILTROS_INICIALES);
  const usuario = useUsuarioSesion();
  const [modal, setModal] = useState<Modal>({ tipo: 'ninguno' });
  const [toast, setToast] = useState<Toast | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  // "+" de titulares en Datos pendientes: al llegar a Titularidad se abre "Agregar titular". Cualquier cambio manual de pestaña lo apaga.
  const [agregarTitularAlAbrir, setAgregarTitularAlAbrir] = useState(false);

  // Toast auto-cierre
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.onDeshacer || toast.error ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const escribe = puedeEscribir(usuario?.rol);

  // Catálogos oficiales: cambian por migración, no por uso.
  const { data: catalogos } = useQuery({
    queryKey: ['admin-catalogos'],
    queryFn: fetchCatalogos,
    staleTime: 1000 * 60 * 10,
  });

  // Listado completo: alimenta tabla y mapa (trae lat/lng, §8.1).
  const { data: items = [], isLoading: cargandoListado, error: errorListado } = useQuery({
    queryKey: KEY_LISTADO,
    queryFn: fetchTodosRelevamientos,
    staleTime: 1000 * 60 * 2,
  });

  // Catálogo de proyectos de ordenanza ("expedientes", §8.13). No es auditado ni dato personal.
  const { data: proyectosCatalogo } = useQuery({
    queryKey: KEY_PROYECTOS,
    queryFn: fetchProyectos,
    staleTime: 1000 * 60 * 2,
  });

  // Ficha completa: auditada. Se pide solo cuando una persona abre el caso, sin
  // reintentos ni revalidación (§2.3). Queda unos minutos en memoria para que
  // atrás/adelante y el cambio de pestaña no generen otro acceso en la auditoría.
  const fichaQuery = useQuery({
    queryKey: keyFicha(casoId ?? 0),
    queryFn: () => fetchFichaCompleta(casoId!),
    enabled: casoId != null,
    staleTime: Infinity,
    gcTime: GC_FICHA_MS,
    retry: false,
  });

  // ─── Mutaciones ───────────────────────────────────────
  // Todas devuelven la ficha completa: se pisa la ficha en cache y se
  // actualiza la fila del listado sin volver a pedir las 4 páginas.
  const aplicarFicha = (ficha: FichaCompleta) => {
    queryClient.setQueryData(keyFicha(ficha.id), ficha);
    queryClient.setQueryData<RelevamientoResumen[]>(KEY_LISTADO, (prev) => {
      const resumen = fichaAResumen(ficha);
      if (!prev) return [resumen];
      const existe = prev.some((i) => i.id === ficha.id);
      return existe ? prev.map((i) => (i.id === ficha.id ? resumen : i)) : [resumen, ...prev];
    });
  };

  const alError = (err: unknown) => setToast({ texto: mensajeDeError(err), error: true });

  const mutCrear = useMutation({
    mutationFn: (r: CrudResultado) =>
      crearRelevamiento({ tipo: r.tipo, lat: r.geo!.lat, lng: r.geo!.lng, ...limpiarNulos(r.campos) }),
    onSuccess: (ficha) => {
      aplicarFicha(ficha);
      setModal({ tipo: 'ninguno' });
      setToast({ texto: `Caso #${String(ficha.nro_relevamiento).padStart(4, '0')} creado en ${ficha.distrito ?? 'sin distrito'}.` });
      refrescarAgregados();
      navegarACaso(ficha.id);
    },
    onError: (err) => setModalError(mensajeDeError(err)),
  });

  const mutEditar = useMutation({
    mutationFn: async ({ id, r }: { id: number; r: CrudResultado }) => {
      let ficha: FichaCompleta | null = null;
      if (Object.keys(r.campos).length > 0) ficha = await editarRelevamiento(id, r.campos);
      if (r.geo) ficha = await corregirGeo(id, r.recalcularTerritorio ? { ...r.geo, recalcular_territorio: true } : r.geo);
      return { ficha: ficha!, movioPin: !!r.geo };
    },
    onSuccess: ({ ficha, movioPin }, { r }) => {
      aplicarFicha(ficha);
      setModal({ tipo: 'ninguno' });
      setToast({
        texto: r.recalcularTerritorio
          ? `Guardado. Territorio recalculado según el pin: distrito ${ficha.distrito ?? '—'}.`
          : movioPin ? `Guardado. Pin corregido: distrito ${ficha.distrito ?? '—'}.` : 'Cambios guardados.',
      });
      // El heatmap público agrupa por distrito: corregirlo a mano también lo desactualiza.
      if (movioPin || r.campos.distrito_id !== undefined) refrescarAgregados();
    },
    onError: (err) => setModalError(mensajeDeError(err)),
  });

  const mutEstado = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: CambiarEstadoDto }) => cambiarEstado(id, dto),
    onSuccess: (ficha, { dto }) => {
      aplicarFicha(ficha);
      setModal({ tipo: 'ninguno' });
      setToast({ texto: dto.estado === 'eliminada' ? 'Caso dado de baja.' : 'Estado actualizado.' });
      if (dto.estado === 'eliminada') refrescarAgregados();
    },
    onError: alError,
  });

  // La planilla sale de lo que se ve: los números del listado filtrado (§8.1a).
  const mutExportar = useMutation({
    mutationFn: async ({ formato, visibles }: { formato: FormatoExport; visibles: RelevamientoResumen[] }) => {
      const nros = nrosParaExport(visibles);
      await descargarExport(formato, nros ?? undefined);
      return { completo: nros == null, cantidad: visibles.length };
    },
    onSuccess: ({ completo, cantidad }) =>
      setToast({
        texto: completo
          ? 'Se exportaron todos los relevamientos: la selección supera los 500 casos.'
          : `Planilla descargada: ${cantidad} ${cantidad === 1 ? 'caso' : 'casos'}.`,
      }),
    onError: alError,
  });

  const mutDatoPendiente = useMutation({
    mutationFn: ({ id, campo, dto }: { id: number; campo: CampoPendiente; dto: MarcarDatoPendienteDto }) =>
      marcarDatoPendiente(id, campo, dto),
    onSuccess: (ficha) => aplicarFicha(ficha),
  });

  // ─── Expedientes (proyectos de ordenanza, §8.13) ───────
  const actualizarRelevamientosDelProyecto = (proyectoId: number, fichaId: number, agregar: boolean) => {
    queryClient.setQueryData<ProyectoCatalogo[]>(KEY_PROYECTOS, (prev) =>
      prev?.map((p) =>
        p.id !== proyectoId
          ? p
          : { ...p, relevamientos: agregar ? (p.relevamientos.includes(fichaId) ? p.relevamientos : [...p.relevamientos, fichaId]) : p.relevamientos.filter((r) => r !== fichaId) },
      ),
    );
  };

  // Sin onError: se usa desde modales que muestran el error inline, o desde el "Deshacer" del toast (que agrega su propio onError puntual).
  const mutVincularProyecto = useMutation({
    mutationFn: ({ proyectoId }: { proyectoId: number }) => vincularProyecto(casoId!, proyectoId),
    onSuccess: (ficha, { proyectoId }) => {
      aplicarFicha(ficha);
      actualizarRelevamientosDelProyecto(proyectoId, ficha.id, true);
      setToast({ texto: 'Expediente vinculado.' });
    },
  });

  const mutDesvincularProyecto = useMutation({
    mutationFn: ({ proyectoId }: { proyectoId: number }) => desvincularProyecto(casoId!, proyectoId),
    onSuccess: (ficha, { proyectoId }) => {
      aplicarFicha(ficha);
      actualizarRelevamientosDelProyecto(proyectoId, ficha.id, false);
      setToast({
        texto: 'Expediente desvinculado.',
        onDeshacer: () => mutVincularProyecto.mutate({ proyectoId }, { onError: alError }),
      });
    },
    onError: alError,
  });

  const mutCrearProyecto = useMutation({
    mutationFn: async (dto: CrearEditarProyectoDto) => {
      const proyecto = await crearProyecto(dto);
      const ficha = await vincularProyecto(casoId!, proyecto.id);
      return { proyecto, ficha };
    },
    onSuccess: ({ proyecto, ficha }) => {
      aplicarFicha(ficha);
      queryClient.setQueryData<ProyectoCatalogo[]>(KEY_PROYECTOS, (prev) => [...(prev ?? []), { ...proyecto, relevamientos: [ficha.id] }]);
      setToast({ texto: 'Expediente creado y vinculado.' });
    },
  });

  const mutEditarProyecto = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: CrearEditarProyectoDto }) => editarProyecto(id, dto),
    onSuccess: (proyecto, { id }) => {
      queryClient.setQueryData<ProyectoCatalogo[]>(KEY_PROYECTOS, (prev) => prev?.map((p) => (p.id === id ? proyecto : p)));
      if (casoId != null) {
        queryClient.setQueryData<FichaCompleta | undefined>(keyFicha(casoId), (prev) =>
          prev
            ? {
                ...prev,
                proyectos: prev.proyectos.map((p) =>
                  p.id !== id
                    ? p
                    : {
                        id: proyecto.id,
                        numero_expediente: proyecto.numero_expediente,
                        titulo: proyecto.titulo,
                        estado: proyecto.estado,
                        numero_resolucion: proyecto.numero_resolucion,
                        fecha_presentacion: proyecto.fecha_presentacion,
                        enlace_siem: proyecto.enlace_siem,
                        categoria: proyecto.categoria,
                      },
                ),
              }
            : prev,
        );
      }
      // El proyecto puede estar en otras caries: esas fichas en caché quedan obsoletas.
      queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'admin-ficha' && q.queryKey[1] !== casoId });
      setToast({ texto: 'Expediente actualizado.' });
    },
  });

  // ─── Titularidad y contactos (§8.14, §8.15) ────────────
  // Sin onError: los modales muestran el error inline (mutateAsync + catch). Las que
  // devuelven la ficha la pisan en cache: no se vuelve a pedir /completo (auditado).
  const mutVincularTitular = useMutation({
    mutationFn: (dto: VincularTitularDto) => vincularTitular(casoId!, dto),
    onSuccess: (ficha) => { aplicarFicha(ficha); setToast({ texto: 'Titular vinculado.' }); },
  });

  const mutEditarVinculo = useMutation({
    mutationFn: ({ vinculoId, dto }: { vinculoId: number; dto: EditarVinculoDto }) => editarVinculo(casoId!, vinculoId, dto),
    onSuccess: (ficha) => { aplicarFicha(ficha); setToast({ texto: 'Vínculo actualizado.' }); },
  });

  const mutQuitarVinculo = useMutation({
    mutationFn: (vinculoId: number) => quitarVinculo(casoId!, vinculoId),
    onSuccess: (ficha) => { aplicarFicha(ficha); setToast({ texto: 'Titular quitado del inmueble.' }); },
  });

  // Devuelve la persona, no la ficha: se parchea la ficha en cache en vez de volver a pedirla.
  const mutEditarPersona = useMutation({
    mutationFn: ({ titularId, dto }: { titularId: number; dto: EditarPersonaDto }) => editarPersona(titularId, dto),
    onSuccess: (persona) => {
      if (casoId != null) {
        queryClient.setQueryData<FichaCompleta | undefined>(keyFicha(casoId), (prev) =>
          prev
            ? {
                ...prev,
                titulares: prev.titulares?.map((t) =>
                  t.titular_id !== persona.id
                    ? t
                    : {
                        ...t,
                        nombre: persona.nombre,
                        tipo: persona.tipo,
                        dni: persona.dni,
                        cuit: persona.cuit,
                        domicilio_fiscal: persona.domicilio_fiscal,
                        estado_supervivencia: persona.estado_supervivencia,
                      },
                ),
                contactos: prev.contactos?.map((c) => (c.titular_id === persona.id ? { ...c, nombre: persona.nombre } : c)),
              }
            : prev,
        );
      }
      invalidarAgendaContactos();
      setToast({ texto: 'Datos de la persona actualizados.' });
    },
  });

  // La agenda global (§8.15) es una lectura auditada: solo se marca como vieja (no se vuelve a pedir
  // sola); se actualiza cuando se abre de nuevo.
  const invalidarAgendaContactos = () => queryClient.invalidateQueries({ queryKey: ['admin-agenda-contactos'], refetchType: 'none' });

  const mutCrearContacto = useMutation({
    mutationFn: (dto: CrearContactoDto) => crearContacto(casoId!, dto),
    onSuccess: (ficha) => { aplicarFicha(ficha); invalidarAgendaContactos(); setToast({ texto: 'Contacto agregado.' }); },
  });

  const mutEditarContacto = useMutation({
    mutationFn: ({ id, dto }: { id: number; dto: EditarContactoDto }) => editarContacto(casoId!, id, dto),
    onSuccess: (ficha) => { aplicarFicha(ficha); invalidarAgendaContactos(); setToast({ texto: 'Contacto actualizado.' }); },
  });

  const mutBorrarContacto = useMutation({
    mutationFn: (id: number) => borrarContacto(casoId!, id),
    onSuccess: (ficha) => { aplicarFicha(ficha); invalidarAgendaContactos(); setToast({ texto: 'Contacto borrado.' }); },
  });

  // ─── Handlers ─────────────────────────────────────────
  // `push`: abrir un caso queda en el historial, así "atrás" vuelve al listado.
  const navegarACaso = (id: number) => {
    abiertoDesdeListado.current = true;
    setUltimoCasoId(id);
    router.push(urlAdmin({ caso: id }));
  };

  // Abrir un caso con un clic es una apertura nueva y auditada: no se reutiliza
  // una ficha vieja del cache. Atrás, adelante y las pestañas sí la reutilizan.
  const handleSelectCase = (id: number) => {
    queryClient.removeQueries({ queryKey: keyFicha(id), exact: true });
    navegarACaso(id);
  };

  // Desde el listado, volver es "atrás" (y "adelante" reabre la ficha). Con la
  // ficha abierta por recarga o link directo no hay a dónde volver dentro de la
  // app: se reemplaza la URL por el listado.
  const handleVolver = () => {
    if (abiertoDesdeListado.current) router.back();
    else router.replace(urlAdmin());
  };

  // Va directo al historial del navegador: es instantáneo y Next actualiza `useSearchParams` igual.
  const handleVista = (nueva: VistaListado) => window.history.replaceState(null, '', urlAdmin({ vista: nueva }));

  // `replace`: cambiar de pestaña no llena el historial.
  const handleTab = (nueva: TabFicha) => {
    setAgregarTitularAlAbrir(false);
    router.replace(urlAdmin({ caso: casoId, tab: nueva }), { scroll: false });
  };

  // "+" de un dato pendiente: padrón y partida abren la edición en ese campo; dirección también; titulares va a su pestaña.
  const handleCompletarDato = (campo: CampoPendiente) => {
    if (campo === 'titulares') {
      setAgregarTitularAlAbrir(true);
      router.replace(urlAdmin({ caso: casoId, tab: 'titularidad' }), { scroll: false });
      return;
    }
    if (!fichaQuery.data) return;
    setModalError(null);
    setModal({ tipo: 'editar', ficha: fichaQuery.data, foco: campo === 'padron' ? 'padrones' : campo === 'partida' ? 'partidas' : 'direccion' });
  };

  const handleFiltros = (parche: Partial<FiltrosListado>) => setFiltros((prev) => aplicarFiltros(prev, parche));

  const handleCrudSave = (r: CrudResultado) => {
    setModalError(null);
    if (modal.tipo === 'alta') mutCrear.mutate(r);
    else if (modal.tipo === 'editar') mutEditar.mutate({ id: modal.ficha.id, r });
  };

  // Si "atrás" o "adelante" cambian el caso con un modal de la ficha abierto, el modal se cierra.
  if ((modal.tipo === 'editar' || modal.tipo === 'estado') && modal.ficha.id !== casoId) setModal({ tipo: 'ninguno' });

  const activeResumen = items.find((i) => i.id === casoId);
  const resumenTotales = textoResumen(resumenListado(items));

  return (
    <div className="admin-shell">
      {/* Cabecera Institucional Superior */}
      <AdminHeader
        activeSection="panel"
        centro={
          <span className="header-total" title="Sin contar los relevamientos dados de baja">
            {cargandoListado ? (
              '…'
            ) : (
              <>
                <strong>{resumenTotales.total}</strong>
                <span className="sep">·</span>
                <span>{resumenTotales.confirmados}</span>
              </>
            )}
          </span>
        }
      />

      {/* Contenedor Central Dinámico según la vista activa */}
      <main className="admin-main">
        {errorListado && (
          <div className="form-error banner-error">
            <span>No se pudo cargar el listado: {mensajeDeError(errorListado)}</span>
            <button type="button" className="btn-outline" onClick={() => queryClient.invalidateQueries({ queryKey: KEY_LISTADO })}>Reintentar</button>
          </div>
        )}

        {casoId == null && (
          <div className="admin-view-fade">
            <AdminFigmaDashboard
              items={items}
              catalogos={catalogos}
              isLoading={cargandoListado}
              selectedId={ultimoCasoId}
              vista={vista}
              onVista={handleVista}
              filtros={filtros}
              onFiltros={handleFiltros}
              onSelectCase={handleSelectCase}
              onAddCase={escribe ? (geo) => { setModalError(null); setModal({ tipo: 'alta', geo }); } : undefined}
              onExportar={(formato, visibles) => mutExportar.mutate({ formato, visibles })}
              exportando={mutExportar.isPending}
            />
          </div>
        )}

        {casoId != null && (
          <div className="admin-view-fade">
            <AdminFigmaFicha
              resumen={activeResumen}
              ficha={fichaQuery.data}
              isLoading={fichaQuery.isLoading}
              error={fichaQuery.error}
              puedeEscribir={escribe}
              tab={tab}
              onTabChange={handleTab}
              onBack={handleVolver}
              onEdit={() => { if (fichaQuery.data) { setModalError(null); setModal({ tipo: 'editar', ficha: fichaQuery.data }); } }}
              onCambiarEstado={() => fichaQuery.data && setModal({ tipo: 'estado', ficha: fichaQuery.data })}
              onReintentar={() => fichaQuery.refetch()}
              onMarcarDato={(id, campo, dto) => mutDatoPendiente.mutateAsync({ id, campo, dto })}
              onCompletarDato={handleCompletarDato}
              agregarTitularAlAbrir={agregarTitularAlAbrir}
              proyectosCatalogo={proyectosCatalogo}
              onVincularProyecto={(proyectoId) => mutVincularProyecto.mutateAsync({ proyectoId })}
              onDesvincularProyecto={(proyectoId) => mutDesvincularProyecto.mutate({ proyectoId })}
              onCrearProyecto={(dto) => mutCrearProyecto.mutateAsync(dto)}
              onEditarProyecto={(id, dto) => mutEditarProyecto.mutateAsync({ id, dto })}
              vinculandoProyecto={mutVincularProyecto.isPending}
              creandoProyecto={mutCrearProyecto.isPending}
              editandoProyecto={mutEditarProyecto.isPending}
              titularidad={{
                onVincular: (dto) => mutVincularTitular.mutateAsync(dto),
                onEditarVinculo: (vinculoId, dto) => mutEditarVinculo.mutateAsync({ vinculoId, dto }),
                onEditarPersona: (titularId, dto) => mutEditarPersona.mutateAsync({ titularId, dto }),
                onQuitar: (vinculoId) => mutQuitarVinculo.mutateAsync(vinculoId),
                onCrearContacto: (dto) => mutCrearContacto.mutateAsync(dto),
                onEditarContacto: (id, dto) => mutEditarContacto.mutateAsync({ id, dto }),
                onBorrarContacto: (id) => mutBorrarContacto.mutateAsync(id),
              }}
            />
          </div>
        )}
      </main>

      <AdminFooter />

      {(modal.tipo === 'alta' || modal.tipo === 'editar') && (
        <AdminCrudModal
          key={modal.tipo === 'editar' ? `edit-${modal.ficha.id}` : 'add'}
          mode={modal.tipo === 'alta' ? 'add' : 'edit'}
          initialData={modal.tipo === 'editar' ? modal.ficha : undefined}
          geoInicial={modal.tipo === 'alta' ? modal.geo : undefined}
          focoInicial={modal.tipo === 'editar' ? modal.foco : undefined}
          catalogos={catalogos}
          guardando={mutCrear.isPending || mutEditar.isPending}
          saveError={modalError}
          onClose={() => setModal({ tipo: 'ninguno' })}
          onSave={handleCrudSave}
        />
      )}

      {modal.tipo === 'estado' && (
        <AdminEstadoModal
          ficha={modal.ficha}
          guardando={mutEstado.isPending}
          onClose={() => setModal({ tipo: 'ninguno' })}
          onSave={(dto) => mutEstado.mutate({ id: modal.ficha.id, dto })}
        />
      )}

      {toast && (
        <div className={`toast-success${toast.error ? ' toast-error' : ''}`}>
          <span>{toast.texto}</span>
          {toast.onDeshacer && (
            <button
              type="button"
              className="toast-undo-btn"
              onClick={() => { const deshacer = toast.onDeshacer; setToast(null); deshacer?.(); }}
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** El alta no acepta null: se mandan solo los campos con valor. */
function limpiarNulos<T extends object>(obj: T): { [K in keyof T]?: NonNullable<T[K]> } {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v != null) out[k] = v;
  return out as { [K in keyof T]?: NonNullable<T[K]> };
}
