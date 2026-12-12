import { describe, expect, it } from 'vitest';
import { aLatLon, aLonLat, aMetros, aUnidades, M_POR_U } from './proyeccion';
import { RESTAURANTES, ZONAS, dentroDe, zonaDePunto } from './datos';

describe('proyección local de Bogotá', () => {
  it('ida y vuelta lat/lon → metros → lat/lon queda a menos de 1 m', () => {
    const casos: [number, number][] = [[4.65, -74.09], [4.775, -74.168], [4.595, -74.02], [4.7142, -74.0683], [4.6, -74.15]];
    for (const [lat, lon] of casos) {
      const m = aMetros(lat, lon);
      const v = aLatLon(m);
      const errM = Math.hypot((v.lat - lat) * 111_195, (v.lon - lon) * 111_195 * Math.cos((lat * Math.PI) / 180));
      expect(errM).toBeLessThan(1);
    }
  });

  it('un grado de latitud mide ~111 km y el centro está en el origen', () => {
    expect(aMetros(4.65, -74.09)).toEqual({ x: 0, y: 0 });
    expect(aMetros(5.65, -74.09).y).toBeGreaterThan(111_000);
    expect(aMetros(5.65, -74.09).y).toBeLessThan(111_400);
  });

  it('las unidades del motor son metros / 15 y vuelven a [lon, lat]', () => {
    const p = aUnidades(4.7, -74.05);
    const m = aMetros(4.7, -74.05);
    expect(p.x * M_POR_U).toBeCloseTo(m.x, 6);
    const [lon, lat] = aLonLat(p);
    expect(lat).toBeCloseTo(4.7, 6);
    expect(lon).toBeCloseTo(-74.05, 6);
  });
});

describe('puntos reales', () => {
  it('cada destino y cada restaurante cae dentro del polígono de su zona', () => {
    ZONAS.forEach((z, i) => {
      expect(z.destinos.length).toBeGreaterThanOrEqual(6);
      expect(z.destinos.length).toBeLessThanOrEqual(8);
      for (const d of z.destinos) expect(dentroDe(z.poligono, d.lat, d.lon), `${z.nombre}: ${d.direccion}`).toBe(true);
      expect(zonaDePunto(z.destinos[0].punto)).toBe(i);
    });
    for (const r of RESTAURANTES) expect(dentroDe(ZONAS[r.zona].poligono, r.lat, r.lon), r.nombre).toBe(true);
  });
});
