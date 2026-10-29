'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image, { getImageProps } from 'next/image';
import { Play } from 'lucide-react';
import { EVENTO_ABRIR_BIENVENIDA, EVENTO_MAPA_LISTO, VIDEO_BIENVENIDA, urlEmbed, urlMiniatura, type DatosBienvenida } from '../lib/bienvenida';

const FOCUSABLES = 'button, [href], iframe, [tabindex]:not([tabindex="-1"])';

/**
 * src y srcSet optimizados de una foto del mosaico. Recuadros: en mobile 3 columnas de ~120px; en escritorio
 * 6 columnas de 230px de alto, donde una foto apaisada recortada con `cover` ocupa ~360px de ancho.
 */
function propsDeMiniatura(src: string) {
    const { props } = getImageProps({ src, alt: '', width: 384, height: 288, sizes: '(max-width: 640px) 120px, 360px' });
    return { src: props.src, srcSet: props.srcSet, sizes: props.sizes };
}

export default function BienvenidaModal() {
    const [abierto, setAbierto] = useState(false);
    const [reproduciendo, setReproduciendo] = useState(false);
    const [miniatura, setMiniatura] = useState<'maxresdefault' | 'hqdefault'>('maxresdefault');
    // Total real y fotos del mapa: llegan con EVENTO_MAPA_LISTO. Si se abre antes (o el mapa no trajo datos), no se muestran.
    const [datos, setDatos] = useState<DatosBienvenida>({ total: 0, fotos: [] });
    const [fotosCargadas, setFotosCargadas] = useState<ReadonlySet<string>>(new Set());
    const [fotosFallidas, setFotosFallidas] = useState<ReadonlySet<string>>(new Set());
    const card = useRef<HTMLDivElement>(null);
    const cerrarBtn = useRef<HTMLButtonElement>(null);
    const focoPrevio = useRef<HTMLElement | null>(null);

    const abrir = useCallback(() => {
        focoPrevio.current = document.activeElement as HTMLElement | null;
        setAbierto(true);
    }, []);

    // Al cerrar se desmonta el iframe: el video no sigue sonando y la próxima vez vuelve la miniatura.
    const cerrar = useCallback(() => {
        setAbierto(false);
        setReproduciendo(false);
        focoPrevio.current?.focus?.();
    }, []);

    useEffect(() => {
        const alCargarMapa = (e: Event) => {
            const detalle = (e as CustomEvent<DatosBienvenida | undefined>).detail;
            if (detalle) setDatos(detalle);
            // Se abre en cada visita, no solo la primera.
            abrir();
        };
        window.addEventListener(EVENTO_MAPA_LISTO, alCargarMapa);
        window.addEventListener(EVENTO_ABRIR_BIENVENIDA, abrir);
        return () => {
            window.removeEventListener(EVENTO_MAPA_LISTO, alCargarMapa);
            window.removeEventListener(EVENTO_ABRIR_BIENVENIDA, abrir);
        };
    }, [abrir]);

    useEffect(() => {
        if (!abierto) return;
        document.body.classList.add('bienvenida-abierta');
        cerrarBtn.current?.focus();
        const alEscape = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
        document.addEventListener('keydown', alEscape);
        return () => {
            document.body.classList.remove('bienvenida-abierta');
            document.removeEventListener('keydown', alEscape);
        };
    }, [abierto, cerrar]);

    // Tab y Shift+Tab no salen del modal.
    function alTeclear(e: React.KeyboardEvent) {
        if (e.key !== 'Tab' || !card.current) return;
        const elementos = Array.from(card.current.querySelectorAll<HTMLElement>(FOCUSABLES));
        if (!elementos.length) return;
        const primero = elementos[0];
        const ultimo = elementos[elementos.length - 1];
        if (e.shiftKey && document.activeElement === primero) {
            e.preventDefault();
            ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
            e.preventDefault();
            primero.focus();
        }
    }

    if (!abierto) return null;

    const fotos = datos.fotos.filter((src) => !fotosFallidas.has(src));

    return (
        <div className="modal bienvenida" onKeyDown={alTeclear}>
            <div className="modal-overlay" onClick={cerrar}></div>
            <div ref={card} className="bienvenida-card" role="dialog" aria-modal="true" aria-labelledby="bienvenida-titulo">
                <button ref={cerrarBtn} className="modal-close bienvenida-cerrar" onClick={cerrar} aria-label="Cerrar">✕</button>

                <div className="bienvenida-cuerpo">
                    {/* Portada: fotos reales de relevamientos (al azar en cada visita) con el sello encima */}
                    <div className={fotos.length ? 'bienvenida-portada' : 'bienvenida-portada bienvenida-portada--sin-fotos'}>
                        {fotos.length > 0 && (
                            <div className="bienvenida-mosaico" aria-hidden="true">
                                {fotos.map((src) => (
                                    // Los originales pesan hasta 2,5 MB: el optimizador los baja al tamaño del recuadro (ver next.config.ts)
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        key={src}
                                        {...propsDeMiniatura(src)}
                                        alt=""
                                        decoding="async"
                                        fetchPriority="low"
                                        className={fotosCargadas.has(src) ? 'cargada' : undefined}
                                        onLoad={() => setFotosCargadas((s) => new Set(s).add(src))}
                                        onError={() => setFotosFallidas((s) => new Set(s).add(src))}
                                    />
                                ))}
                            </div>
                        )}
                        {/* El sello ya dice "Caries Urbanas": el título queda solo para lectores de pantalla */}
                        <h2 id="bienvenida-titulo" className="sr-only">Caries Urbanas</h2>
                        <Image src="/brand/logo-login.png" alt="" width={240} height={149} unoptimized priority className="bienvenida-sello" />
                    </div>

                    {datos.total > 0 && (
                        <p className="bienvenida-cifra">
                            <strong>{datos.total.toLocaleString('es-AR')}</strong> inmuebles relevados en la ciudad de Santa Fe
                        </p>
                    )}

                    <div className="bienvenida-columnas">
                        <div className="bienvenida-texto">
                            <p className="bienvenida-bajada">Heridas en la ciudad que, por abandono o&nbsp;desuso, afectan la vida de los vecinos.</p>
                            <p className="bienvenida-invitacion">Las identificamos para transformarlas.</p>
                            <p className="bienvenida-invitacion"><strong>¿Conocés&nbsp;una? Sumate a mapearlas.</strong></p>
                            {/* El corte va después del "SÍ", en todos los anchos */}
                            <p className="bienvenida-lema">Entre todos, le decimos <strong>SÍ</strong><br />a una Ciudad sin Caries Urbanas.</p>
                        </div>

                        {VIDEO_BIENVENIDA && (
                            <div className="bienvenida-video">
                                {reproduciendo ? (
                                    <iframe
                                        src={urlEmbed(VIDEO_BIENVENIDA)}
                                        title="Video de bienvenida de Caries Urbanas"
                                        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                                        allowFullScreen
                                    />
                                ) : (
                                    <button className="bienvenida-play" onClick={() => setReproduciendo(true)} aria-label="Reproducir el video del concejal Lucas Simoniello">
                                        {/* Miniatura de YouTube (dominio externo): no pasa por el optimizador de imágenes */}
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={urlMiniatura(VIDEO_BIENVENIDA, miniatura)}
                                            alt=""
                                            // Si no hay versión en alta, YouTube responde un gris de 120px de ancho
                                            onLoad={(e) => { if (e.currentTarget.naturalWidth <= 120) setMiniatura('hqdefault'); }}
                                            onError={() => setMiniatura('hqdefault')}
                                        />
                                        <span className="bienvenida-play-pie">
                                            <span className="bienvenida-play-icono"><Play aria-hidden="true" /></span>
                                            <span className="bienvenida-play-texto">
                                                <span className="bienvenida-play-titulo">Mirá el video</span>
                                                <span className="bienvenida-play-autor">Concejal Lucas Simoniello</span>
                                            </span>
                                        </span>
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div className="bienvenida-pie">
                    <button className="btn-primary" onClick={cerrar}>Explorar el mapa</button>
                </div>
            </div>
        </div>
    );
}
