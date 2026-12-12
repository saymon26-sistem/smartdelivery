import { RESTAURANTES, ZONAS } from '../simulacion/datos';
import { aLonLat } from '../simulacion/proyeccion';
import { cortarRuta } from '../simulacion/rutas';
import type { Simulacion } from '../simulacion/motor';
import type { Pedido, Punto } from '../simulacion/tipos';

export type LonLat = [number, number];

/**
 * Un color por localidad: 6 tonos fríos o neutros (azul pizarra, violeta, gris azulado, rosa, índigo, cian), alejados del naranja,
 * el rojo, el gris cálido y el verde de comercio, que son los estados de los marcadores. Borde a 3:1 o más contra el mapa.
 * Mismos valores que `--zona-0..5` de estilos.css (el mapa los necesita como literales).
 */
export const COLORES_ZONA = {
  claro: ['#3E6C9C', '#7E22CE', '#64748B', '#D13F9A', '#4338CA', '#0E7490'],
  oscuro: ['#7FA6D6', '#C084FC', '#94A3B8', '#F472B6', '#818CF8', '#22D3EE'],
};

/** Límite real de la localidad como anillo [lon, lat] cerrado. */
export function anilloZona(i: number): LonLat[] {
  const anillo = ZONAS[i].poligono.map(([lat, lon]): LonLat => [lon, lat]);
  anillo.push(anillo[0]);
  return anillo;
}

/** Distancia (en grados escalados) de un punto al borde del anillo. */
function distanciaAlBorde(a: LonLat[], x: number, y: number): number {
  let mejor = Infinity;
  for (let i = 0; i < a.length - 1; i++) {
    const [ax, ay] = a[i];
    const dx = a[i + 1][0] - ax;
    const dy = a[i + 1][1] - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    mejor = Math.min(mejor, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return mejor;
}

function dentroAnillo(a: LonLat[], x: number, y: number): boolean {
  let dentro = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    const [xi, yi] = a[i];
    const [xj, yj] = a[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

/** Distancia (grados escalados) al marcador fijo más cercano de la zona: comercios y destinos, donde se concentran los repartidores. */
function distanciaATrafico(i: number, x: number, y: number): number {
  const pts: LonLat[] = [];
  RESTAURANTES.forEach((r) => pts.push([r.lon, r.lat]));
  ZONAS[i].destinos.forEach((d) => pts.push([d.lon, d.lat]));
  return Math.min(...pts.map(([px, py]) => Math.hypot(px - x, py - y)));
}

/** Dónde poner el nombre: el punto interior más alejado del borde y del tráfico (comercios y destinos), para que los marcadores no lo tapen. */
export function rotuloZona(i: number): LonLat {
  const a = anilloZona(i);
  const xs = a.map((p) => p[0]);
  const ys = a.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let mejor: LonLat = [(x0 + x1) / 2, (y0 + y1) / 2];
  let d = -1;
  const N = 40;
  for (let u = 1; u < N; u++) {
    for (let v = 1; v < N; v++) {
      const x = x0 + ((x1 - x0) * u) / N;
      const y = y0 + ((y1 - y0) * v) / N;
      if (!dentroAnillo(a, x, y)) continue;
      const k = Math.min(distanciaAlBorde(a, x, y), distanciaATrafico(i, x, y));
      if (k > d) {
        d = k;
        mejor = [x, y];
      }
    }
  }
  return mejor;
}

export const zonasGeoJson = () => ({
  type: 'FeatureCollection' as const,
  features: ZONAS.map((z, i) => ({
    type: 'Feature' as const,
    properties: { nombre: z.nombre, claro: COLORES_ZONA.claro[i], oscuro: COLORES_ZONA.oscuro[i] },
    geometry: { type: 'Polygon' as const, coordinates: [anilloZona(i)] },
  })),
});

export interface RutasDibujo {
  hecha: LonLat[][];
  falta: LonLat[][];
  entrega: LonLat[][];
}

const conv = (pts: Punto[]): LonLat[] => pts.map(aLonLat);

/** Tramos a dibujar de un pedido: lo recorrido (tenue), lo que falta (sólido) y el tramo futuro al cliente (punteado). */
export function rutasDelPedido(sim: Simulacion, p: Pedido | null | undefined): RutasDibujo {
  const vacio: RutasDibujo = { hecha: [], falta: [], entrega: [] };
  if (!p) return vacio;
  const r = p.repartidorId ? sim.repartidor(p.repartidorId) : undefined;
  const entrega = p.ruta ? conv(p.ruta.puntos) : [];
  if (p.fase === 'entregado') return { ...vacio, hecha: entrega.length ? [entrega] : [] };
  if (p.fase === 'buscando' || !r?.tramo) return { ...vacio, entrega: entrega.length ? [entrega] : [] };
  const t = r.tramo;
  const hecha = conv([...(t.previo ?? []), ...cortarRuta(t.ruta, 0, t.recorrido)]);
  const falta = conv(cortarRuta(t.ruta, t.recorrido, t.ruta.total));
  return {
    hecha: hecha.length > 1 ? [hecha] : [],
    falta: falta.length > 1 ? [falta] : [],
    entrega: p.fase === 'en_camino' || !entrega.length ? [] : [entrega],
  };
}

export const lineas = (l: LonLat[][]) => ({
  type: 'FeatureCollection' as const,
  features: l.map((c) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } })),
});
