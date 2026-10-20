'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ErrorApi,
  FUENTES,
  ROLES_TITULAR,
  SUPERVIVENCIAS,
  TIPOS_TITULAR,
  buscarTitulares,
  labelDe,
  mensajeDeError,
  type EstadoSupervivencia,
  type FuenteTitular,
  type PersonaTitular,
  type RolTitular,
  type TipoTitular,
  type VincularTitularDto,
} from '@/lib/api-admin';
import { descripcionDocumento, parsePorcentaje, pastillaSupervivencia, soloDigitos, unidadInicial, validarCuit } from '@/lib/titularidad';
import { AdminModalShell } from './AdminModalShell';
import { AdminUnidadVinculo } from './AdminUnidadVinculo';

interface AdminTitularModalProps {
  /** Padrones y partidas de la carie, para elegir a cuál corresponde el vínculo. */
  padrones: string[];
  partidas: string[];
  onVincular: (dto: VincularTitularDto) => Promise<unknown>;
  onClose: () => void;
}

type Paso = 'buscar' | 'vincular' | 'nueva';

/**
 * Búsqueda de personas (§8.14). AUDITADA: cada resultado deja una fila en
 * acceso_log. Solo corre cuando `termino` no es null, o sea, al enviar la
 * búsqueda; sin reintentos, sin recarga al volver a la pestaña y sin cache.
 */
function useBusquedaTitulares(termino: string | null) {
  return useQuery({
    queryKey: ['admin-titulares', termino],
    queryFn: () => buscarTitulares(termino!),
    enabled: termino != null,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    staleTime: Infinity,
    gcTime: 0,
  });
}

export function AdminTitularModal({ padrones, partidas, onVincular, onClose }: AdminTitularModalProps) {
  const [paso, setPaso] = useState<Paso>('buscar');
  const [busqueda, setBusqueda] = useState('');
  const [terminoEnviado, setTerminoEnviado] = useState<string | null>(null);
  const [elegida, setElegida] = useState<PersonaTitular | null>(null);

  // Datos del vínculo (comunes a "existente" y "nueva").
  const [porcentaje, setPorcentaje] = useState('');
  const [rol, setRol] = useState<RolTitular>('titular');
  const [fuente, setFuente] = useState<FuenteTitular | ''>('');
  const [padron, setPadron] = useState(() => unidadInicial(padrones));
  const [partida, setPartida] = useState(() => unidadInicial(partidas));

  // Persona nueva.
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoTitular>('fisica');
  const [supervivencia, setSupervivencia] = useState<EstadoSupervivencia>('en_vida');
  const [dni, setDni] = useState('');
  const [cuit, setCuit] = useState('');
  const [domicilio, setDomicilio] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // 409 por persona duplicada: id de la existente, y la búsqueda (por clic) para mostrarla.
  const [conflicto, setConflicto] = useState<number | null>(null);
  const [terminoExistente, setTerminoExistente] = useState<string | null>(null);

  const resultados = useBusquedaTitulares(terminoEnviado);
  const existenteQuery = useBusquedaTitulares(terminoExistente);
  const existente = conflicto != null ? existenteQuery.data?.find((p) => p.id === conflicto) : undefined;

  function buscar() {
    const termino = busqueda.trim();
    if (termino.length < 3) { setError('Escribí al menos 3 caracteres para buscar.'); return; }
    if (termino.length > 100) { setError('La búsqueda admite hasta 100 caracteres.'); return; }
    // Reenviar el mismo término es una acción explícita: se vuelve a consultar.
    if (termino === terminoEnviado) void resultados.refetch();
    else setTerminoEnviado(termino);
  }

  function elegir(p: PersonaTitular) {
    setElegida(p);
    setPaso('vincular');
    setError(null);
  }

  function irANueva() {
    const digitos = soloDigitos(busqueda);
    if (!nombre && !dni && !cuit && busqueda.trim()) {
      if (digitos && digitos === busqueda.trim().replace(/[.\-\s]/g, '')) {
        if (digitos.length === 11) setCuit(digitos);
        else setDni(digitos);
      } else {
        setNombre(busqueda.trim());
      }
    }
    setPaso('nueva');
    setError(null);
  }

  function armarVinculo(): Pick<VincularTitularDto, 'porcentaje' | 'rol' | 'fuente' | 'padron' | 'partida'> | null {
    if (!fuente) { setError('Elegí la fuente: es obligatoria.'); return null; }
    let pct: number | undefined;
    if (porcentaje.trim()) {
      const r = parsePorcentaje(porcentaje);
      if (!r.ok) { setError(r.error); return null; }
      pct = r.valor;
    }
    // Lo elegido se manda siempre (`null` = sin asignar); sin padrones en la carie no hay nada que asignar.
    return {
      ...(pct !== undefined && { porcentaje: pct }),
      rol,
      fuente,
      ...(padrones.length > 0 && { padron: padron || null }),
      ...(partidas.length > 0 && { partida: partida || null }),
    };
  }

  async function enviar(dto: VincularTitularDto) {
    setGuardando(true);
    try {
      await onVincular(dto);
      onClose();
    } catch (err) {
      if (err instanceof ErrorApi && err.status === 409 && err.titularId !== undefined && dto.titular) setConflicto(err.titularId);
      setError(mensajeDeError(err));
      setGuardando(false);
    }
  }

  function verExistente() {
    const termino = soloDigitos(cuit) || soloDigitos(dni) || nombre.trim();
    if (termino.length < 3) { setError('No hay datos suficientes para buscar a la persona existente.'); return; }
    setTerminoExistente(termino);
  }

  function vincularExistente() {
    if (!existente) return;
    setError(null);
    const vinculo = armarVinculo();
    if (vinculo) void enviar({ titular_id: existente.id, ...vinculo });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    setError(null);
    setConflicto(null);

    if (paso === 'buscar') { buscar(); return; }

    if (paso === 'vincular') {
      const vinculo = armarVinculo();
      if (vinculo && elegida) void enviar({ titular_id: elegida.id, ...vinculo });
      return;
    }

    const nombreLimpio = nombre.trim();
    if (!nombreLimpio) { setError('El nombre o razón social es obligatorio.'); return; }
    const errorCuit = validarCuit(cuit);
    if (errorCuit) { setError(errorCuit); return; }
    const vinculo = armarVinculo();
    if (!vinculo) return;
    const dniLimpio = soloDigitos(dni);
    const cuitLimpio = soloDigitos(cuit);
    const domicilioLimpio = domicilio.trim();
    void enviar({
      titular: {
        nombre: nombreLimpio,
        tipo,
        estado_supervivencia: supervivencia,
        ...(dniLimpio && { dni: dniLimpio }),
        ...(cuitLimpio && { cuit: cuitLimpio }),
        ...(domicilioLimpio && { domicilio_fiscal: domicilioLimpio }),
      },
      ...vinculo,
    });
  }

  const camposVinculo = (
    <>
      <div className="crud-row-2">
        <div className="form-field">
          <label className="form-label" htmlFor="tit-porcentaje">Porcentaje</label>
          <input
            id="tit-porcentaje"
            type="text"
            inputMode="decimal"
            className="form-input"
            placeholder="Ej: 50 (opcional)"
            value={porcentaje}
            onChange={(e) => setPorcentaje(e.target.value)}
          />
        </div>
        <div className="form-field">
          <label className="form-label" htmlFor="tit-rol">Rol</label>
          <select id="tit-rol" className="form-select" value={rol} onChange={(e) => setRol(e.target.value as RolTitular)}>
            {ROLES_TITULAR.map((r) => <option key={r.valor} value={r.valor}>{r.label}</option>)}
          </select>
        </div>
      </div>
      <div className="form-field">
        <label className="form-label" htmlFor="tit-fuente">Fuente</label>
        <select id="tit-fuente" className="form-select" value={fuente} onChange={(e) => setFuente(e.target.value as FuenteTitular | '')}>
          <option value="">Elegí una fuente…</option>
          {FUENTES.map((f) => <option key={f.valor} value={f.valor}>{f.label}</option>)}
        </select>
      </div>
      <AdminUnidadVinculo
        idPrefijo="tit"
        padrones={padrones}
        partidas={partidas}
        padron={padron}
        partida={partida}
        onPadron={setPadron}
        onPartida={setPartida}
      />
      {(padrones.length > 1 || partidas.length > 1) && (
        <p className="nota-campo">Este inmueble tiene varios padrones o partidas: elegí a cuál corresponde este titular.</p>
      )}
    </>
  );

  const hint =
    paso === 'buscar'
      ? 'Buscá primero para vincular a la persona existente y no crear un duplicado. La búsqueda se envía con Enter o con el botón, y cada resultado queda registrado en la auditoría.'
      : paso === 'vincular'
        ? 'Elegí el porcentaje, el rol, la fuente y el padrón o la partida de este vínculo.'
        : 'La fuente es obligatoria: la titularidad se valida por fuente y por padrón o partida.';

  const etiquetaPrincipal = paso === 'buscar' ? 'Buscar' : paso === 'vincular' ? 'Vincular' : 'Crear y vincular';

  return (
    <AdminModalShell
      titulo="Agregar titular"
      hint={hint}
      ancho
      bloqueado={guardando}
      onClose={onClose}
      onSubmit={handleSubmit}
      acciones={(cerrar) => (
        <>
          <button type="button" className="btn-outline" onClick={cerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="btn-main" disabled={guardando || (paso === 'buscar' && resultados.isFetching)}>
            {guardando ? 'Guardando…' : etiquetaPrincipal}
          </button>
        </>
      )}
    >
      <div className="crud-form">
        {paso === 'buscar' && (
          <>
            <div className="form-field">
              <label className="form-label" htmlFor="tit-buscar">Buscar persona</label>
              <input
                id="tit-buscar"
                type="text"
                className="form-input"
                placeholder="Nombre, DNI o CUIT (mínimo 3 caracteres)"
                autoFocus
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>

            {terminoEnviado != null && resultados.isFetching && <div className="tit-empty">Buscando…</div>}
            {terminoEnviado != null && !resultados.isFetching && !!resultados.error && (
              <div className="crud-error">{mensajeDeError(resultados.error)}</div>
            )}
            {terminoEnviado != null && !resultados.isFetching && resultados.data && (
              resultados.data.length === 0 ? (
                <div className="tit-empty">No hay personas cargadas que coincidan con esa búsqueda.</div>
              ) : (
                <div className="tit-result-list">
                  {resultados.data.map((p) => (
                    <button key={p.id} type="button" className="tit-result-item" onClick={() => elegir(p)}>
                      <span className="tit-result-nombre">{p.nombre}</span>
                      <span className="tit-result-meta">
                        {labelDe(TIPOS_TITULAR, p.tipo)} · {descripcionDocumento(p.dni, p.cuit)}
                        {' · '}{p.relevamientos.length === 0 ? 'Sin casos vinculados' : p.relevamientos.length === 1 ? 'Figura en 1 caso' : `Figura en ${p.relevamientos.length} casos`}
                        {pastillaSupervivencia(p.estado_supervivencia) ? ` · ${pastillaSupervivencia(p.estado_supervivencia)}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )
            )}

            {terminoEnviado != null && !resultados.isFetching && (
              <div>
                <button type="button" className="tit-link" onClick={irANueva}>
                  La persona no aparece: crear una nueva
                </button>
              </div>
            )}

            {error && <div className="crud-error">{error}</div>}
          </>
        )}

        {paso === 'vincular' && elegida && (
          <>
            <div className="tit-elegida">
              <div>
                <div className="tit-result-nombre">{elegida.nombre}</div>
                <div className="tit-result-meta">
                  {labelDe(TIPOS_TITULAR, elegida.tipo)} · {descripcionDocumento(elegida.dni, elegida.cuit)}
                  {pastillaSupervivencia(elegida.estado_supervivencia) ? ` · ${pastillaSupervivencia(elegida.estado_supervivencia)}` : ''}
                </div>
              </div>
              <button type="button" className="tit-link" onClick={() => { setElegida(null); setPaso('buscar'); setError(null); }}>
                Cambiar
              </button>
            </div>
            {camposVinculo}
            {error && <div className="crud-error">{error}</div>}
          </>
        )}

        {paso === 'nueva' && (
          <>
            <div>
              <button type="button" className="tit-link" onClick={() => { setPaso('buscar'); setError(null); setConflicto(null); }}>
                ← Volver a buscar
              </button>
            </div>

            <div className="tit-section">
              <span className="tit-section-title">Persona nueva</span>
              <div className="form-field">
                <label className="form-label" htmlFor="tit-nombre">Nombre o razón social</label>
                <input id="tit-nombre" type="text" className="form-input" value={nombre} onChange={(e) => setNombre(e.target.value)} />
              </div>
              <div className="crud-row-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="tit-tipo">Tipo de persona</label>
                  <select id="tit-tipo" className="form-select" value={tipo} onChange={(e) => setTipo(e.target.value as TipoTitular)}>
                    {TIPOS_TITULAR.map((t) => <option key={t.valor} value={t.valor}>{t.label}</option>)}
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="tit-superv">Supervivencia</label>
                  <select id="tit-superv" className="form-select" value={supervivencia} onChange={(e) => setSupervivencia(e.target.value as EstadoSupervivencia)}>
                    {SUPERVIVENCIAS.map((s) => <option key={s.valor} value={s.valor}>{s.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="crud-row-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="tit-dni">DNI</label>
                  <input id="tit-dni" type="text" inputMode="numeric" className="form-input" value={dni} onChange={(e) => setDni(e.target.value)} />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="tit-cuit">CUIT</label>
                  <input id="tit-cuit" type="text" inputMode="numeric" className="form-input" placeholder="11 dígitos" value={cuit} onChange={(e) => setCuit(e.target.value)} />
                </div>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="tit-domicilio">Domicilio fiscal</label>
                <input id="tit-domicilio" type="text" className="form-input" value={domicilio} onChange={(e) => setDomicilio(e.target.value)} />
              </div>
            </div>

            <div className="tit-section">
              <span className="tit-section-title">Vínculo con este inmueble</span>
              {camposVinculo}
            </div>

            {error && (
              <div className="crud-error">
                {error}
                {conflicto != null && (
                  <div className="crud-error-action">
                    {terminoExistente == null && (
                      <button type="button" className="btn-outline" onClick={verExistente}>Ver persona existente</button>
                    )}
                    {terminoExistente != null && existenteQuery.isFetching && <span>Buscando…</span>}
                    {terminoExistente != null && !existenteQuery.isFetching && !existente && (
                      <span>No se pudo mostrar la persona existente. Volvé a buscarla por su documento.</span>
                    )}
                    {existente && (
                      <div className="tit-elegida">
                        <div>
                          <div className="tit-result-nombre">{existente.nombre}</div>
                          <div className="tit-result-meta">
                            {labelDe(TIPOS_TITULAR, existente.tipo)} · {descripcionDocumento(existente.dni, existente.cuit)}
                          </div>
                        </div>
                        <button type="button" className="btn-outline" disabled={guardando} onClick={vincularExistente}>
                          Vincular esta
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AdminModalShell>
  );
}
