"""Genera la capa de parcelas del panel a partir del GeoJSON catastral (pedido del testeo del 09/10/2026).

La capa es SOLO gráfica: una referencia para ubicar el pin en la propiedad correcta. Por eso se descartan
todas las propiedades (nomenclatura, partida…) y queda solo la geometría.

El original pesa ~68 MB: no se puede mandar entero al navegador. Se reparte en celdas de una grilla fija
(CELDA grados) y el mapa pide solo las celdas que ve, y solo con zoom cercano (ver lib/parcelas.ts). Cada
parcela va a la celda de su primer vértice; las que cruzan el borde se dibujan igual completas.

Formato compacto de cada celda (lo decodifica `decodificarCeldaParcelas`):
    {"p": [parcela, …]}   parcela = [polígono, …]   polígono = [anillo, …]
    anillo = [dx, dy, dx, dy, …] en millonésimas de grado, cada punto relativo al anterior; el primero,
    relativo a la esquina suroeste de la celda. Sin el vértice de cierre (se repite al decodificar).

Uso (desde la raíz del front):
    python -I scripts/generar-parcelas.py ../datos_geo/parcelas.geojson public/data/parcelas
"""
import json
import math
import os
import shutil
import sys

# Mismos valores que CELDA_PARCELAS y ESCALA_PARCELAS en lib/parcelas.ts.
CELDA = 0.005
ESCALA = 1_000_000  # millonésimas de grado ≈ 10 cm: de sobra para una referencia gráfica


def a_enteros(anillo):
    puntos = []
    for x, y, *_ in anillo:
        p = (round(x * ESCALA), round(y * ESCALA))
        if not puntos or puntos[-1] != p:
            puntos.append(p)
    if len(puntos) > 1 and puntos[0] == puntos[-1]:
        puntos.pop()
    return puntos


def main(origen, destino):
    with open(origen, encoding='utf-8') as f:
        datos = json.load(f)

    celdas = {}
    for feat in datos['features']:
        geom = feat.get('geometry')
        if not geom or geom['type'] not in ('Polygon', 'MultiPolygon'):
            continue
        poligonos = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
        poligonos = [[a_enteros(a) for a in p] for p in poligonos]
        poligonos = [[a for a in p if len(a) >= 3] for p in poligonos]
        poligonos = [p for p in poligonos if p]
        if not poligonos:
            continue
        x0, y0 = poligonos[0][0][0]
        cx, cy = math.floor(x0 / ESCALA / CELDA), math.floor(y0 / ESCALA / CELDA)
        celdas.setdefault((cx, cy), []).append(poligonos)

    if os.path.isdir(destino):
        shutil.rmtree(destino)
    os.makedirs(destino)

    total = 0
    for (cx, cy), parcelas in celdas.items():
        ox, oy = round(cx * CELDA * ESCALA), round(cy * CELDA * ESCALA)
        codificadas = []
        for poligonos in parcelas:
            parcela = []
            for anillos in poligonos:
                poligono = []
                for anillo in anillos:
                    plano, px, py = [], ox, oy
                    for x, y in anillo:
                        plano += [x - px, y - py]
                        px, py = x, y
                    poligono.append(plano)
                parcela.append(poligono)
            codificadas.append(parcela)
        ruta = os.path.join(destino, f'{cx}_{cy}.json')
        with open(ruta, 'w', encoding='utf-8') as f:
            json.dump({'p': codificadas}, f, separators=(',', ':'))
        total += os.path.getsize(ruta)

    # Celdas con parcelas: el mapa no pide las vacías (río, afueras), así no hay 404.
    with open(os.path.join(destino, 'indice.json'), 'w', encoding='utf-8') as f:
        json.dump({'celda': CELDA, 'celdas': sorted(f'{cx}_{cy}' for cx, cy in celdas)}, f, separators=(',', ':'))

    n = sum(len(v) for v in celdas.values())
    print(f'{n} parcelas en {len(celdas)} celdas, {total / 1e6:.1f} MB en total, '
          f'max. {max(len(v) for v in celdas.values())} por celda')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
