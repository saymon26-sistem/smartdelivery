import { describe, expect, it } from 'vitest';
import { Simulacion } from '../simulacion/motor';
import { ZONAS, dentroDe } from '../simulacion/datos';
import { COLORES_ZONA, anilloZona, lineas, rotuloZona, rutasDelPedido, zonasGeoJson } from './mapaGeo';

const enL = { pedir: async (a: { x: number; y: number }, b: { x: number; y: number }) => [a, { x: b.x, y: a.y }, b] };

describe('localidades reales', () => {
  it('los 6 polígonos son válidos: cerrados, sin NaN y dentro de la caja de Bogotá', () => {
    expect(ZONAS).toHaveLength(6);
    for (let i = 0; i < 6; i++) {
      const a = anilloZona(i);
      expect(a[0]).toEqual(a[a.length - 1]);
      expect(a.length).toBeGreaterThan(30);
      for (const [lon, lat] of a) {
        expect(Number.isFinite(lon) && Number.isFinite(lat)).toBe(true);
        expect(lon).toBeGreaterThan(-74.25);
        expect(lon).toBeLessThan(-73.95);
        expect(lat).toBeGreaterThan(4.55);
        expect(lat).toBeLessThan(4.9);
      }
    }
  });

  it('el rótulo de cada localidad cae dentro de su polígono y hay un color por zona', () => {
    for (let i = 0; i < 6; i++) {
      const [lon, lat] = rotuloZona(i);
      expect(dentroDe(ZONAS[i].poligono, lat, lon), ZONAS[i].nombre).toBe(true);
    }
    expect(new Set(COLORES_ZONA.claro).size).toBe(6);
    expect(new Set(COLORES_ZONA.oscuro).size).toBe(6);
    expect(zonasGeoJson().features[3].properties.nombre).toBe('Engativá');
  });
});

/** Orientación de tres puntos (signo del producto cruzado). */
const orient = (a: [number, number], b: [number, number], c: [number, number]) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
/** Dos segmentos se cruzan de verdad (en un punto interior de ambos). */
const seCruzan = (p1: [number, number], p2: [number, number], p3: [number, number], p4: [number, number]) =>
  orient(p1, p2, p3) * orient(p1, p2, p4) < 0 && orient(p3, p4, p1) * orient(p3, p4, p2) < 0;

function autointersecciones(anillo: [number, number][]): number {
  const n = anillo.length - 1; // el anillo cerrado repite el primer punto
  let cruces = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // aristas contiguas por el cierre
      if (seCruzan(anillo[i], anillo[i + 1], anillo[j], anillo[j + 1])) cruces++;
    }
  }
  return cruces;
}

describe('geometría de las localidades', () => {
  it('el detector de autointersecciones encuentra un "moño" y deja pasar un cuadrado', () => {
    expect(autointersecciones([[0, 0], [2, 2], [2, 0], [0, 2], [0, 0]])).toBe(1);
    expect(autointersecciones([[0, 0], [0, 2], [2, 2], [2, 0], [0, 0]])).toBe(0);
  });

  it('ninguna localidad se cruza consigo misma', () => {
    for (let i = 0; i < 6; i++) expect(autointersecciones(anilloZona(i)), ZONAS[i].nombre).toBe(0);
  });

  it('la conversión [lat, lon] a GeoJSON [lon, lat] es explícita: un punto conocido de cada zona cae en su polígono GeoJSON', () => {
    const fc = zonasGeoJson();
    ZONAS.forEach((z, i) => {
      const { lat, lon } = z.destinos[0]; // dirección real dentro de la localidad
      const anillo = fc.features[i].geometry.coordinates[0] as [number, number][]; // cada vértice es [lon, lat]
      let dentro = false;
      for (let a = 0, b = anillo.length - 1; a < anillo.length; b = a++) {
        const [xa, ya] = anillo[a];
        const [xb, yb] = anillo[b];
        if (ya > lat !== yb > lat && lon < ((xb - xa) * (lat - ya)) / (yb - ya) + xa) dentro = !dentro;
      }
      expect(dentro, z.nombre).toBe(true);
      // con las coordenadas invertidas ([lat, lon] leído como [lon, lat]) el punto caería lejos de Bogotá
      expect(anillo[0][0]).toBeLessThan(-70);
      expect(anillo[0][1]).toBeGreaterThan(4);
    });
  });
});

describe('rutasDelPedido', () => {
  it('sin pedido no dibuja nada y lineas() arma un FeatureCollection', () => {
    expect(rutasDelPedido(new Simulacion(), null)).toEqual({ hecha: [], falta: [], entrega: [] });
    const fc = lineas([[[-74, 4.6], [-74.1, 4.7]]]);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features[0].geometry.coordinates).toHaveLength(2);
  });

  it('hacia el comercio: lo recorrido tenue, lo que falta sólido y el tramo al cliente punteado', () => {
    const sim = new Simulacion();
    sim.avanzar(20);
    const r = rutasDelPedido(sim, sim.pedidos.get('P0001'));
    expect(r.hecha).toHaveLength(1);
    expect(r.falta).toHaveLength(1);
    expect(r.entrega).toHaveLength(1);
  });

  it('en camino no hay tramo punteado; entregado solo queda la ruta recorrida', () => {
    const sim = new Simulacion();
    const p = sim.pedidos.get('P0001')!;
    sim.setControlManual(p.repartidorId!, true);
    sim.marcarRecogido(p.repartidorId!);
    sim.avanzar(30);
    const camino = rutasDelPedido(sim, p);
    expect(camino.entrega).toHaveLength(0);
    expect(camino.hecha).toHaveLength(1);
    expect(camino.falta).toHaveLength(1);
    sim.marcarEntregado(p.repartidorId!);
    const fin = rutasDelPedido(sim, p);
    expect(fin.hecha).toHaveLength(1);
    expect(fin.falta).toHaveLength(0);
    expect(fin.entrega).toHaveLength(0);
  });

  it('al llegar la ruta por calles a mitad de viaje, lo ya recorrido no desaparece', async () => {
    const sim = new Simulacion(enL);
    sim.avanzar(30); // se mueve en línea recta mientras la ruta "llega"
    const antes = rutasDelPedido(sim, sim.pedidos.get('P0001'));
    await Promise.resolve();
    await Promise.resolve();
    const p = sim.pedidos.get('P0001')!;
    const despues = rutasDelPedido(sim, p);
    expect(antes.hecha[0].length).toBeGreaterThan(1);
    expect(despues.hecha).toHaveLength(1);
    expect(despues.hecha[0].length).toBeGreaterThan(1);
    expect(sim.repartidor(p.repartidorId!)!.tramo!.real).toBe(true);
  });
});
