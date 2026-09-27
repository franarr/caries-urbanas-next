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
  onMarcar: (campo: CampoPendiente, dto: MarcarDatoPendienteDto) => Promise<unknown>;
}

const ESTADO_DATO_LABEL: Record<string, string> = {
  no_aplica: 'No aplica',
  inexistente: 'No existe',
};

const rowStyle = (alerta: boolean): React.CSSProperties => ({
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  padding: '10px 12px',
  background: alerta ? '#fff8f6' : '#f9fafb',
  borderRadius: '6px',
  border: `1px solid ${alerta ? 'rgba(181,69,27,0.2)' : '#f0f0f2'}`,
});

const btnStyle: React.CSSProperties = { fontSize: '12px', height: '30px', padding: '0 12px' };

export function AdminDatoPendienteRow({ campo, label, dato, puedeEscribir, accionAbierta = null, onAbrir, onCerrar, onMarcar }: AdminDatoPendienteRowProps) {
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
      <div style={rowStyle(false)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', minWidth: 0 }}>
            <span style={{ fontWeight: 600, fontSize: '12.5px' }}>{label}</span>
            <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{ESTADO_DATO_LABEL[dato.estado] ?? dato.estado}</span>
          </div>
          {puedeEscribir && (
            <button type="button" className="btn-outline" style={btnStyle} disabled={enviando} onClick={() => confirmar('pendiente')}>
              Deshacer
            </button>
          )}
        </div>
        {dato.nota && <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{dato.nota}</div>}
        {error && <div style={{ fontSize: '11.5px', color: '#b91c1c' }}>{error}</div>}
      </div>
    );
  }

  const abierta = accionAbierta !== null;

  return (
    <div style={rowStyle(abierta)}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, fontSize: '12.5px', minWidth: 0 }}>{label}</span>
        {puedeEscribir && !abierta && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-outline" style={btnStyle} onClick={() => onAbrir?.('no_aplica')}>
              No aplica
            </button>
            <button type="button" className="btn-outline" style={btnStyle} onClick={() => onAbrir?.('inexistente')}>
              No existe
            </button>
          </div>
        )}
      </div>

      {abierta && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Nota (opcional)"
            rows={2}
            style={{ width: '100%', boxSizing: 'border-box', fontSize: '12.5px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #e5e7eb', resize: 'vertical' }}
          />
          {error && <div style={{ fontSize: '11.5px', color: '#b91c1c' }}>{error}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-black" style={btnStyle} disabled={enviando} onClick={() => confirmar(accionAbierta)}>
              {enviando ? 'Guardando…' : `Confirmar ${accionAbierta === 'no_aplica' ? 'No aplica' : 'No existe'}`}
            </button>
            <button type="button" className="btn-outline" style={btnStyle} disabled={enviando} onClick={onCerrar}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
