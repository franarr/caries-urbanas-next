'use client';

import { useEffect, useState } from 'react';
import { mensajeDeError, type CampoPendiente, type DatoPendiente, type MarcarDatoPendienteDto } from '@/lib/api-admin';

type Accion = 'no_aplica' | 'inexistente';

interface AdminDatoPendienteRowProps {
  campo: CampoPendiente;
  label: string;
  dato: DatoPendiente;
  puedeEscribir: boolean;
  /** Controlado por el padre: qué acción está expandida para esta fila (null = cerrada). Solo una fila puede estar abierta a la vez. */
  accionAbierta?: Accion | null;
  onAbrir?: (accion: Accion) => void;
  onCerrar?: () => void;
  /** "+": ir a cargar el dato (edición enfocada en el campo, o la pestaña de titulares). Sin esto no se muestra el botón. */
  onCompletar?: () => void;
  onMarcar: (campo: CampoPendiente, dto: MarcarDatoPendienteDto) => Promise<unknown>;
}

const ESTADO_DATO_LABEL: Record<string, string> = {
  no_aplica: 'No aplica',
  inexistente: 'No existe',
};

export function AdminDatoPendienteRow({ campo, label, dato, puedeEscribir, accionAbierta = null, onAbrir, onCerrar, onCompletar, onMarcar }: AdminDatoPendienteRowProps) {
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Si el padre cierra esta fila (porque se abrió otra), se descarta el borrador.
  useEffect(() => {
    setNota('');
    setError(null);
  }, [accionAbierta]);

  const confirmar = async (estado: Accion | 'pendiente') => {
    setEnviando(true);
    setError(null);
    try {
      await onMarcar(campo, { estado, nota: nota.trim() || undefined });
      onCerrar?.();
    } catch (err) {
      setError(mensajeDeError(err));
    } finally {
      setEnviando(false);
    }
  };

  if (dato.estado !== 'pendiente') {
    return (
      <div className="dato-row">
        <div className="dato-row-head">
          <div className="dato-row-titulo">
            <span className="dato-row-label">{label}</span>
            <span className="dato-row-estado">{ESTADO_DATO_LABEL[dato.estado] ?? dato.estado}</span>
          </div>
          {puedeEscribir && (
            <button type="button" className="btn-outline" disabled={enviando} onClick={() => confirmar('pendiente')}>
              Deshacer
            </button>
          )}
        </div>
        {dato.nota && <div className="dato-row-nota">{dato.nota}</div>}
        {error && <div className="texto-error">{error}</div>}
      </div>
    );
  }

  const abierta = accionAbierta !== null;

  return (
    <div className={`dato-row${abierta ? ' dato-row-abierta' : ''}`}>
      <div className="dato-row-head">
        <span className="dato-row-label">{label}</span>
        {puedeEscribir && !abierta && (
          <div className="fila-acciones">
            {onCompletar && (
              <button type="button" className="btn-outline btn-icono" onClick={onCompletar} aria-label={`Cargar ${label}`} title={`Cargar ${label}`}>
                +
              </button>
            )}
            <button type="button" className="btn-outline" onClick={() => onAbrir?.('no_aplica')}>
              No aplica
            </button>
            <button type="button" className="btn-outline" onClick={() => onAbrir?.('inexistente')}>
              No existe
            </button>
          </div>
        )}
      </div>

      {abierta && (
        <div className="dato-row-form">
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Nota (opcional)"
            rows={2}
            className="clean-textarea dato-textarea"
          />
          {error && <div className="texto-error">{error}</div>}
          <div className="fila-acciones">
            <button type="button" className="btn-main" disabled={enviando} onClick={() => confirmar(accionAbierta)}>
              {enviando ? 'Guardando…' : `Confirmar ${accionAbierta === 'no_aplica' ? 'No aplica' : 'No existe'}`}
            </button>
            <button type="button" className="btn-outline" disabled={enviando} onClick={onCerrar}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
