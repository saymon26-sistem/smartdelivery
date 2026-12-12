import type { Punto } from './tipos';

/** Metros por unidad del motor (el motor guarda posiciones en unidades de 15 m). */
export const M_POR_U = 15;

/** Centro de la proyección local: Bogotá. */
export const CENTRO = { lat: 4.65, lon: -74.09 };

const R_TIERRA = 6371008.8;
const RAD = Math.PI / 180;
const COS_LAT0 = Math.cos(CENTRO.lat * RAD);

/** Proyección equirectangular local: lat/lon → metros (x al este, y al norte) desde el centro. Sirve para ~30 km. */
export function aMetros(lat: number, lon: number): Punto {
  return {
    x: R_TIERRA * (lon - CENTRO.lon) * RAD * COS_LAT0,
    y: R_TIERRA * (lat - CENTRO.lat) * RAD,
  };
}

/** Inversa de `aMetros`. */
export function aLatLon(p: Punto): { lat: number; lon: number } {
  return {
    lat: CENTRO.lat + p.y / R_TIERRA / RAD,
    lon: CENTRO.lon + p.x / (R_TIERRA * COS_LAT0) / RAD,
  };
}

/** lat/lon → unidades del motor. */
export function aUnidades(lat: number, lon: number): Punto {
  const m = aMetros(lat, lon);
  return { x: m.x / M_POR_U, y: m.y / M_POR_U };
}

/** Unidades del motor → [lon, lat] (orden de MapLibre y GeoJSON). */
export function aLonLat(p: Punto): [number, number] {
  const { lat, lon } = aLatLon({ x: p.x * M_POR_U, y: p.y * M_POR_U });
  return [lon, lat];
}
