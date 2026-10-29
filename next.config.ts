import type { NextConfig } from "next";

// Las fotos públicas del backend (/api/public/media/:id, que redirige a una URL firmada) pasan por el optimizador
// de imágenes: el mosaico de la bienvenida las muestra chicas y los originales pesan hasta varios MB.
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://cariesbackend-production.up.railway.app/api';

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ['192.168.0.203', 'localhost'],
  images: {
    remotePatterns: [new URL('/api/public/media/**', API_URL)],
  },
};

export default nextConfig;
