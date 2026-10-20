'use client';

import { useState } from 'react';
import {
  FUENTES,
  ROLES_TITULAR,
  TIPOS_CONTACTO,
  TIPOS_TITULAR,
  VINCULOS_CONTACTO,
  formatearPorcentaje,
  labelDe,
  type Contacto,
  type CrearContactoDto,
  type EditarContactoDto,
  type EditarPersonaDto,
  type EditarVinculoDto,
  type Titular,
  type TitularidadCalidad,
  type VincularTitularDto,
} from '@/lib/api-admin';
import {
  agruparTitularidad,
  calidadDeGrupo,
  calidadDelGrupo,
  debeRevisar,
  descripcionDocumento,
  etiquetaUnidad,
  formatearPorcentajeVinculo,
  pastillaSupervivencia,
  personasDeFicha,
  requiereAsignacion,
} from '@/lib/titularidad';
import { AdminConfirmarModal } from './AdminConfirmarModal';
import { AdminContactoModal } from './AdminContactoModal';
import { AdminRowMenu } from './AdminRowMenu';
import { AdminTitularModal } from './AdminTitularModal';
import { AdminVinculoModal } from './AdminVinculoModal';

/** Todas devuelven una promesa: los modales muestran el error inline y se cierran al resolver. */
export interface AccionesTitularidad {
  onVincular: (dto: VincularTitularDto) => Promise<unknown>;
  onEditarVinculo: (vinculoId: number, dto: EditarVinculoDto) => Promise<unknown>;
  onEditarPersona: (titularId: number, dto: EditarPersonaDto) => Promise<unknown>;
  onQuitar: (vinculoId: number) => Promise<unknown>;
  onCrearContacto: (dto: CrearContactoDto) => Promise<unknown>;
  onEditarContacto: (id: number, dto: EditarContactoDto) => Promise<unknown>;
  onBorrarContacto: (id: number) => Promise<unknown>;
}

interface AdminTitularidadPanelProps {
  /** Abre "Agregar titular" apenas se monta (viene del "+" de Datos pendientes). Solo se lee al montar. */
  abrirAgregarAlMontar?: boolean;
  titulares: Titular[];
  contactos: Contacto[];
  calidad: TitularidadCalidad[] | undefined;
  /** Padrones y partidas de la carie: cada vínculo se asigna a uno (el 100% se valida por cada uno, §8.14). */
  padrones: string[];
  partidas: string[];
  acciones: AccionesTitularidad;
}

// Los modales guardan el id (no el objeto): si la ficha cambia mientras están abiertos, se muestra el dato vigente.
type ModalState =
  | { tipo: 'ninguno' }
  | { tipo: 'agregar' }
  | { tipo: 'vinculo'; vinculoId: number }
  | { tipo: 'quitar'; vinculoId: number }
  | { tipo: 'contacto'; contactoId: number | null }
  | { tipo: 'borrarContacto'; contactoId: number };

/** Solo se monta para admin/tecnico, con las claves de titularidad presentes en la ficha (§8.3). */
export function AdminTitularidadPanel({ abrirAgregarAlMontar = false, titulares, contactos, calidad, padrones, partidas, acciones }: AdminTitularidadPanelProps) {
  const [modal, setModal] = useState<ModalState>(abrirAgregarAlMontar ? { tipo: 'agregar' } : { tipo: 'ninguno' });
  const cerrar = () => setModal({ tipo: 'ninguno' });

  const grupos = agruparTitularidad(titulares);
  const cantidades = { padrones: padrones.length, partidas: partidas.length };
  // Con un solo padrón y una sola partida no hace falta decir a cuál corresponde cada grupo.
  const variasUnidades = padrones.length > 1 || partidas.length > 1;
  const sinAsignar = grupos.filter((g) => requiereAsignacion(g, cantidades)).reduce((n, g) => n + g.titulares.length, 0);
  const titularModal = 'vinculoId' in modal ? titulares.find((t) => t.vinculo_id === modal.vinculoId) : undefined;
  const contactoModal = 'contactoId' in modal && modal.contactoId != null ? contactos.find((c) => c.id === modal.contactoId) : undefined;

  return (
    <div className="case-card">
      <div className="seccion-head">
        <span className="seccion-titulo">Titularidad</span>
        <button type="button" className="btn-outline" onClick={() => setModal({ tipo: 'agregar' })}>
          Agregar titular
        </button>
      </div>
      <span className="tit-audit">Acceso auditado · Ley 25.326</span>

      {grupos.length === 0 && <div className="tit-empty">Sin titulares registrados para este inmueble.</div>}

      {sinAsignar > 0 && (
        <div className="tit-notice">
          {sinAsignar === 1 ? '1 titular no tiene' : `${sinAsignar} titulares no tienen`} padrón ni partida asignados. Este inmueble tiene
          varios: editá cada vínculo y elegí a cuál corresponde, así el 100% se controla por padrón y por partida.
        </div>
      )}

      {grupos.map((g) => {
        const pideAsignar = requiereAsignacion(g, cantidades);
        const diagnostico = calidadDelGrupo(calidad, g) ?? calidadDeGrupo(g.fuente, g.titulares, { padron: g.padron, partida: g.partida, requiere_asignacion: pideAsignar });
        const revisar = debeRevisar(diagnostico);
        const mostrarUnidad = variasUnidades || g.padron != null || g.partida != null;
        return (
          <div key={`${g.fuente}|${g.padron ?? ''}|${g.partida ?? ''}`} className="tit-grupo">
            <div className="tit-grupo-head">
              <span>
                {labelDe(FUENTES, g.fuente)}
                {mostrarUnidad && <span className={`tit-grupo-unidad${pideAsignar ? ' revisar' : ''}`}> · {etiquetaUnidad(g)}</span>}
              </span>
              <span className={`tit-grupo-suma${revisar ? ' revisar' : ''}`}>
                {revisar ? '⚠ Revisar · ' : ''}
                {diagnostico.suma_porcentaje == null ? 'sin porcentajes' : `suma ${formatearPorcentaje(diagnostico.suma_porcentaje)}`}
              </span>
            </div>
            {g.titulares.map((t) => {
              const pastilla = pastillaSupervivencia(t.estado_supervivencia);
              // Sin porcentaje es un dato que falta (gris); uno inválido pide revisión (ámbar). El fallecido es información, no una alerta.
              const sinPorcentaje = t.porcentaje == null;
              const alerta = !sinPorcentaje && !t.porcentaje_valido;
              return (
                <div key={t.vinculo_id} className={`tit-row${alerta ? ' alerta' : ''}`}>
                  <div className="tit-row-main">
                    <div className="tit-nombre">
                      {t.nombre}
                      {pastilla && (
                        <span className="tit-pill tit-pill-neutro">{pastilla}</span>
                      )}
                    </div>
                    <div className="tit-meta">
                      {labelDe(TIPOS_TITULAR, t.tipo)} · {descripcionDocumento(t.dni, t.cuit)} · {labelDe(ROLES_TITULAR, t.rol)}
                    </div>
                    {t.domicilio_fiscal && <div className="tit-meta">Dom. fiscal: {t.domicilio_fiscal}</div>}
                  </div>
                  <div className="tit-row-side">
                    <span className={`tit-porcentaje${sinPorcentaje ? ' sin' : t.porcentaje_valido ? '' : ' invalido'}`}>{formatearPorcentajeVinculo(t.porcentaje)}</span>
                    <AdminRowMenu
                      items={[
                        { label: 'Editar vínculo', onClick: () => setModal({ tipo: 'vinculo', vinculoId: t.vinculo_id }) },
                        { label: 'Quitar', onClick: () => setModal({ tipo: 'quitar', vinculoId: t.vinculo_id }), danger: true },
                      ]}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      <div className="tit-contactos">
        <div className="seccion-head">
          <span className="seccion-titulo">Contactos ({contactos.length})</span>
          <button type="button" className="btn-outline" onClick={() => setModal({ tipo: 'contacto', contactoId: null })}>
            Agregar contacto
          </button>
        </div>
        {contactos.length === 0 && <div className="tit-empty">Sin contactos registrados.</div>}
        {contactos.map((c) => (
          <div key={c.id} className="tit-contacto">
            <div>
              <div className="tit-contacto-nombre">{c.nombre}</div>
              <div className="tit-contacto-meta">
                {labelDe(VINCULOS_CONTACTO, c.vinculo)}{c.nota ? ` · ${c.nota}` : ''}
              </div>
            </div>
            <div className="tit-row-side">
              <div className="tit-contacto-valor">
                <div className="tit-contacto-tipo">{labelDe(TIPOS_CONTACTO, c.tipo)}</div>
                {c.valor}
              </div>
              <AdminRowMenu
                items={[
                  { label: 'Editar', onClick: () => setModal({ tipo: 'contacto', contactoId: c.id }) },
                  { label: 'Borrar', onClick: () => setModal({ tipo: 'borrarContacto', contactoId: c.id }), danger: true },
                ]}
              />
            </div>
          </div>
        ))}
      </div>

      {modal.tipo === 'agregar' && <AdminTitularModal padrones={padrones} partidas={partidas} onVincular={acciones.onVincular} onClose={cerrar} />}

      {modal.tipo === 'vinculo' && titularModal && (
        <AdminVinculoModal
          titular={titularModal}
          padrones={padrones}
          partidas={partidas}
          onGuardarVinculo={(dto) => acciones.onEditarVinculo(titularModal.vinculo_id, dto)}
          onGuardarPersona={(dto) => acciones.onEditarPersona(titularModal.titular_id, dto)}
          onClose={cerrar}
        />
      )}

      {modal.tipo === 'quitar' && titularModal && (
        <AdminConfirmarModal
          titulo="Quitar titular"
          texto={`¿Quitar a ${titularModal.nombre} de este inmueble? Queda registrado en la auditoría.`}
          confirmarLabel="Quitar"
          enCursoLabel="Quitando…"
          onConfirmar={() => acciones.onQuitar(titularModal.vinculo_id)}
          onClose={cerrar}
        />
      )}

      {modal.tipo === 'contacto' && (modal.contactoId == null || contactoModal) && (
        <AdminContactoModal
          personas={personasDeFicha(titulares)}
          contacto={contactoModal}
          onCrear={acciones.onCrearContacto}
          onEditar={acciones.onEditarContacto}
          onClose={cerrar}
        />
      )}

      {modal.tipo === 'borrarContacto' && contactoModal && (
        <AdminConfirmarModal
          titulo="Borrar contacto"
          texto={`¿Borrar el contacto de ${contactoModal.nombre}? Queda registrado en la auditoría.`}
          confirmarLabel="Borrar"
          enCursoLabel="Borrando…"
          onConfirmar={() => acciones.onBorrarContacto(contactoModal.id)}
          onClose={cerrar}
        />
      )}
    </div>
  );
}
