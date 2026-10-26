'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Play } from 'lucide-react';
import { CLAVE_BIENVENIDA, EVENTO_ABRIR_BIENVENIDA, EVENTO_MAPA_LISTO, VIDEO_BIENVENIDA, debeMostrarBienvenida, marcarBienvenidaVista, urlEmbed, urlMiniatura } from '../lib/bienvenida';

const FOCUSABLES = 'button, [href], iframe, [tabindex]:not([tabindex="-1"])';

export default function BienvenidaModal() {
    const [abierto, setAbierto] = useState(false);
    const [reproduciendo, setReproduciendo] = useState(false);
    const [miniatura, setMiniatura] = useState<'maxresdefault' | 'hqdefault'>('maxresdefault');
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
        const alCargarMapa = () => {
            if (!debeMostrarBienvenida(() => localStorage.getItem(CLAVE_BIENVENIDA))) return;
            // Se marca al abrirse: si recargan con el modal abierto no se repite.
            marcarBienvenidaVista((v) => localStorage.setItem(CLAVE_BIENVENIDA, v));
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

    return (
        <div className="modal bienvenida" onKeyDown={alTeclear}>
            <div className="modal-overlay" onClick={cerrar}></div>
            <div ref={card} className="bienvenida-card" role="dialog" aria-modal="true" aria-labelledby="bienvenida-titulo">
                <button ref={cerrarBtn} className="modal-close" onClick={cerrar} aria-label="Cerrar">✕</button>

                <div className="bienvenida-cuerpo">
                    {/* El logo ya dice "Caries Urbanas": el título queda solo para lectores de pantalla */}
                    <h2 id="bienvenida-titulo" className="sr-only">Caries Urbanas</h2>
                    <Image src="/brand/logo-login.png" alt="" width={240} height={149} unoptimized className="bienvenida-logo" />

                    <div className="bienvenida-texto">
                        <p className="bienvenida-bajada">Heridas en la ciudad que, por abandono o desuso, afectan la vida de los vecinos.</p>
                        <p className="bienvenida-invitacion">Las identificamos para transformarlas. ¿Conocés una? Sumate a mapearlas.</p>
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
                                <button className="bienvenida-play" onClick={() => setReproduciendo(true)} aria-label="Reproducir el video">
                                    {/* Miniatura de YouTube (dominio externo): no pasa por el optimizador de imágenes */}
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={urlMiniatura(VIDEO_BIENVENIDA, miniatura)}
                                        alt=""
                                        // Si no hay versión en alta, YouTube responde un gris de 120px de ancho
                                        onLoad={(e) => { if (e.currentTarget.naturalWidth <= 120) setMiniatura('hqdefault'); }}
                                        onError={() => setMiniatura('hqdefault')}
                                    />
                                    <span className="bienvenida-play-icono"><Play aria-hidden="true" /></span>
                                </button>
                            )}
                        </div>
                    )}

                    <p className="bienvenida-lema">Entre todos, le decimos <strong>SÍ</strong> a una Ciudad sin Caries Urbanas</p>
                </div>

                <div className="bienvenida-pie">
                    <button className="btn-primary" onClick={cerrar}>Explorar el mapa</button>
                </div>
            </div>
        </div>
    );
}
