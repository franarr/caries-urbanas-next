'use client';

interface AdminUnidadVinculoProps {
  /** Prefijo de los `id` de los campos (cada modal usa el suyo). */
  idPrefijo: string;
  padrones: string[];
  partidas: string[];
  padron: string;
  partida: string;
  onPadron: (v: string) => void;
  onPartida: (v: string) => void;
}

/**
 * Padrón y partida a los que corresponde un vínculo de titularidad (§8.14). El 100% se valida por cada
 * uno, como las deudas: en una carie con varios inmuebles, cada titular va con el suyo. Un selector solo
 * aparece si la carie tiene padrones (o partidas) cargados; `''` es "sin asignar".
 */
export function AdminUnidadVinculo({ idPrefijo, padrones, partidas, padron, partida, onPadron, onPartida }: AdminUnidadVinculoProps) {
  if (padrones.length === 0 && partidas.length === 0) return null;
  // Un código que ya no está en la carie (se quitó en otra pestaña) se sigue ofreciendo para no perderlo en silencio.
  const opcionesPadron = padron && !padrones.includes(padron) ? [...padrones, padron] : padrones;
  const opcionesPartida = partida && !partidas.includes(partida) ? [...partidas, partida] : partidas;
  return (
    <div className="crud-row-2">
      {padrones.length > 0 && (
        <div className="form-field">
          <label className="form-label" htmlFor={`${idPrefijo}-padron`}>Padrón</label>
          <select id={`${idPrefijo}-padron`} className="form-select" value={padron} onChange={(e) => onPadron(e.target.value)}>
            <option value="">Sin asignar</option>
            {opcionesPadron.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      )}
      {partidas.length > 0 && (
        <div className="form-field">
          <label className="form-label" htmlFor={`${idPrefijo}-partida`}>Partida</label>
          <select id={`${idPrefijo}-partida`} className="form-select" value={partida} onChange={(e) => onPartida(e.target.value)}>
            <option value="">Sin asignar</option>
            {opcionesPartida.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}
