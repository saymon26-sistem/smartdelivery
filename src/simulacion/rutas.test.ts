import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearRuta, cortarRuta, distanciaMasCercana, empalmar, puntoEn, RutasOsrm, rutaRecta, type FetchFn } from './rutas';
import { aLonLat, aUnidades } from './proyeccion';

const L = crearRuta([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 20 }]); // 10 al este y 20 al norte = 30

describe('polilínea', () => {
  it('puntoEn avanza por los tramos y se queda en los extremos', () => {
    expect(L.total).toBe(30);
    expect(puntoEn(L, 5)).toEqual({ x: 5, y: 0 });
    expect(puntoEn(L, 10)).toEqual({ x: 10, y: 0 });
    expect(puntoEn(L, 25)).toEqual({ x: 10, y: 15 });
    expect(puntoEn(L, -3)).toEqual({ x: 0, y: 0 });
    expect(puntoEn(L, 99)).toEqual({ x: 10, y: 20 });
  });

  it('cortarRuta devuelve solo el tramo pedido, con las esquinas intermedias', () => {
    const c = cortarRuta(L, 5, 15);
    expect(c).toEqual([{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
  });

  it('empalmar sigue la ruta desde la posición actual sin saltos', () => {
    const e = empalmar(L, { x: 4, y: 1 });
    expect(e.puntos[0]).toEqual({ x: 4, y: 1 });
    expect(e.puntos[e.puntos.length - 1]).toEqual({ x: 10, y: 20 });
    expect(distanciaMasCercana(L, { x: 10, y: 7 })).toBeCloseTo(17, 6);
  });
});

/** Respuesta falsa de OSRM: de A a B pasando por una esquina (ruta en L). */
function respuestaOsrm(url: string) {
  const m = url.match(/driving\/([-\d.]+),([-\d.]+);([-\d.]+),([-\d.]+)/)!;
  const [lonA, latA, lonB, latB] = m.slice(1).map(Number);
  return { code: 'Ok', routes: [{ geometry: { coordinates: [[lonA, latA], [lonB, latA], [lonB, latB]] } }] };
}

const A = aUnidades(4.65, -74.09);
const B = aUnidades(4.66, -74.08);
const C = aUnidades(4.67, -74.07);
const D = aUnidades(4.68, -74.06);

describe('RutasOsrm', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('pide la ruta con lon,lat y devuelve la polilínea con los extremos exactos', async () => {
    const urls: string[] = [];
    const fetchFn: FetchFn = async (url) => {
      urls.push(url);
      return { ok: true, json: async () => respuestaOsrm(url) };
    };
    const o = new RutasOsrm({ fetchFn });
    const p = o.pedir(A, B);
    await vi.advanceTimersByTimeAsync(0);
    const ruta = (await p)!;
    expect(urls[0]).toContain('router.project-osrm.org/route/v1/driving/');
    expect(urls[0]).toContain('overview=full&geometries=geojson');
    expect(ruta).toHaveLength(3);
    expect(ruta[0]).toEqual(A);
    expect(ruta[2]).toEqual(B);
    expect(aLonLat(ruta[1])[0]).toBeCloseTo(-74.08, 3);
  });

  it('cola: como máximo una petición por segundo y de una en una', async () => {
    const t0 = Date.now();
    const inicios: number[] = [];
    const fetchFn: FetchFn = async (url) => {
      inicios.push(Date.now() - t0);
      return { ok: true, json: async () => respuestaOsrm(url) };
    };
    const o = new RutasOsrm({ fetchFn });
    const ps = [o.pedir(A, B), o.pedir(B, C), o.pedir(C, D)];
    await vi.advanceTimersByTimeAsync(5000);
    await Promise.all(ps);
    expect(inicios).toHaveLength(3);
    expect(inicios[1] - inicios[0]).toBeGreaterThanOrEqual(1000);
    expect(inicios[2] - inicios[1]).toBeGreaterThanOrEqual(1000);
  });

  it('caché: el mismo par (redondeado) no vuelve a pedirse', async () => {
    const fetchFn = vi.fn<FetchFn>(async (url) => ({ ok: true, json: async () => respuestaOsrm(url) }));
    const o = new RutasOsrm({ fetchFn });
    const p1 = o.pedir(A, B);
    await vi.advanceTimersByTimeAsync(10);
    await p1;
    const casiA = { x: A.x + 0.1, y: A.y }; // 1,5 m de diferencia: misma clave
    const p2 = await o.pedir(casiA, B);
    const p3 = o.pedir(A, B);
    await vi.advanceTimersByTimeAsync(10);
    await p3;
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(p2![0]).toEqual(casiA);
  });

  it('dos peticiones iguales a la vez comparten una sola llamada', async () => {
    const fetchFn = vi.fn<FetchFn>(async (url) => ({ ok: true, json: async () => respuestaOsrm(url) }));
    const o = new RutasOsrm({ fetchFn });
    const ps = [o.pedir(A, B), o.pedir(A, B)];
    await vi.advanceTimersByTimeAsync(2000);
    const [r1, r2] = await Promise.all(ps);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(r1).toEqual(r2);
  });

  it('timeout de 4 s: si el servidor no contesta devuelve null y no queda colgado', async () => {
    const fetchFn: FetchFn = () => new Promise(() => undefined);
    const o = new RutasOsrm({ fetchFn });
    let resultado: unknown = 'pendiente';
    void o.pedir(A, B).then((r) => (resultado = r));
    await vi.advanceTimersByTimeAsync(3900);
    expect(resultado).toBe('pendiente');
    await vi.advanceTimersByTimeAsync(200);
    expect(resultado).toBeNull();
  });

  it('error de red o HTTP: devuelve null y recuerda el fallo un rato para no insistir', async () => {
    const fetchFn = vi.fn<FetchFn>(async () => {
      throw new Error('sin red');
    });
    const o = new RutasOsrm({ fetchFn, falloMs: 60_000 });
    const p = o.pedir(A, B);
    await vi.advanceTimersByTimeAsync(10);
    expect(await p).toBeNull();
    expect(await o.pedir(A, B)).toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(61_000);
    const otra = o.pedir(A, B);
    await vi.advanceTimersByTimeAsync(10);
    await otra;
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('la prioridad 0 (pedido del cliente) se atiende antes que lo que ya esperaba', async () => {
    const orden: string[] = [];
    const fetchFn: FetchFn = async (url) => {
      orden.push(url.includes(`${aLonLat(D)[0].toFixed(5)}`) ? 'cliente' : 'otro');
      return { ok: true, json: async () => respuestaOsrm(url) };
    };
    const o = new RutasOsrm({ fetchFn });
    const a = o.pedir(A, B, undefined, 2);
    await vi.advanceTimersByTimeAsync(0); // la primera ya salió
    const b = o.pedir(B, C, undefined, 2);
    const c = o.pedir(C, D, undefined, 0); // llega después pero va primero
    await vi.advanceTimersByTimeAsync(5000);
    await Promise.all([a, b, c]);
    expect(orden).toEqual(['otro', 'cliente', 'otro']);
  });

  it('descarta toda la respuesta si una coordenada no es un número finito', async () => {
    const fetchFn: FetchFn = async () => ({ ok: true, json: async () => ({ code: 'Ok', routes: [{ geometry: { coordinates: [[-74.09, 4.65], [null, 4.66], [-74.08, 4.67]] } }] }) });
    const o = new RutasOsrm({ fetchFn });
    const p = o.pedir(A, B);
    await vi.advanceTimersByTimeAsync(10);
    expect(await p).toBeNull();
  });

  it('ante un 429 pausa toda la cola 45 s, no solo ese par', async () => {
    const t0 = Date.now();
    const inicios: number[] = [];
    const fetchFn: FetchFn = async (url) => {
      inicios.push(Date.now() - t0);
      if (inicios.length === 1) return { ok: false, status: 429, json: async () => ({}) };
      return { ok: true, json: async () => respuestaOsrm(url) };
    };
    const o = new RutasOsrm({ fetchFn, pausaMs: 45_000 });
    const ps = [o.pedir(A, B), o.pedir(B, C)];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await ps[0]).toBeNull();
    expect(await ps[1]).not.toBeNull();
    expect(inicios[1] - inicios[0]).toBeGreaterThanOrEqual(45_000);
  });

  it('las entradas no vigentes salen de la cola antes de ocupar cupo', async () => {
    const fetchFn = vi.fn<FetchFn>(async (url) => ({ ok: true, json: async () => respuestaOsrm(url) }));
    const o = new RutasOsrm({ fetchFn, maxCola: 2 });
    let vivo = true;
    void o.pedir(A, B, () => vivo);
    void o.pedir(B, C, () => vivo);
    expect(o.enCola).toBe(2);
    vivo = false;
    const nueva = o.pedir(C, D); // limpia las dos vencidas y entra sin echar a nadie
    expect(o.enCola).toBe(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await nueva).not.toBeNull();
  });

  it('reutiliza la ruta inversa y comparte rutas entre orígenes de la misma celda de 150 m', async () => {
    const fetchFn = vi.fn<FetchFn>(async (url) => ({ ok: true, json: async () => respuestaOsrm(url) }));
    const o = new RutasOsrm({ fetchFn });
    const ida = o.pedir(A, B);
    await vi.advanceTimersByTimeAsync(10);
    await ida;
    const vuelta = (await o.pedir(B, A))!; // comercio → destino ya pedido: destino → comercio sale de la caché, al revés
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(vuelta[0]).toEqual(B);
    expect(vuelta[vuelta.length - 1]).toEqual(A);
    const c1 = o.pedir(C, D, undefined, 1, { rejillaOrigen: true });
    await vi.advanceTimersByTimeAsync(2000);
    await c1;
    const cerca = { x: C.x + 3, y: C.y + 2 }; // ~50 m: misma celda
    const c2 = await o.pedir(cerca, D, undefined, 1, { rejillaOrigen: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(c2![0]).toEqual(cerca);
  });

  it('las peticiones que ya no son vigentes se saltan sin llamar a la red', async () => {
    const fetchFn = vi.fn<FetchFn>(async (url) => ({ ok: true, json: async () => respuestaOsrm(url) }));
    const o = new RutasOsrm({ fetchFn });
    const primera = o.pedir(A, B);
    const vencida = o.pedir(B, C, () => false);
    await vi.advanceTimersByTimeAsync(3000);
    await primera;
    expect(await vencida).toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('línea recta', () => {
  it('rutaRecta mide la distancia entre los dos puntos', () => {
    expect(rutaRecta({ x: 0, y: 0 }, { x: 3, y: 4 }).total).toBe(5);
  });
});
