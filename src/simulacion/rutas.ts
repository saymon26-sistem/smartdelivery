import { aLonLat, aUnidades } from './proyeccion';
import type { Punto } from './tipos';

/** Polilínea con largos acumulados (en unidades del motor). */
export interface Ruta {
  puntos: Punto[];
  /** acum[i] = distancia desde el inicio hasta puntos[i]. */
  acum: number[];
  total: number;
}

const dist = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);

export function crearRuta(puntos: Punto[]): Ruta {
  const acum = [0];
  for (let i = 1; i < puntos.length; i++) acum.push(acum[i - 1] + dist(puntos[i - 1], puntos[i]));
  return { puntos, acum, total: acum[acum.length - 1] };
}

export const rutaRecta = (a: Punto, b: Punto): Ruta => crearRuta([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);

/** Punto de la ruta a `d` unidades del inicio (se queda en los extremos si `d` se sale). */
export function puntoEn(ruta: Ruta, d: number): Punto {
  const { puntos, acum, total } = ruta;
  if (d <= 0 || puntos.length === 1) return { ...puntos[0] };
  if (d >= total) return { ...puntos[puntos.length - 1] };
  let i = 1;
  while (acum[i] < d) i++;
  const largo = acum[i] - acum[i - 1];
  const f = largo === 0 ? 0 : (d - acum[i - 1]) / largo;
  return { x: puntos[i - 1].x + (puntos[i].x - puntos[i - 1].x) * f, y: puntos[i - 1].y + (puntos[i].y - puntos[i - 1].y) * f };
}

/** Distancia desde el inicio de la ruta del punto de la ruta más cercano a `p`. */
export function distanciaMasCercana(ruta: Ruta, p: Punto): number {
  let mejor = Infinity;
  let mejorD = 0;
  for (let i = 1; i < ruta.puntos.length; i++) {
    const a = ruta.puntos[i - 1];
    const b = ruta.puntos[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const f = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    const d = Math.hypot(p.x - (a.x + dx * f), p.y - (a.y + dy * f));
    if (d < mejor) {
      mejor = d;
      mejorD = ruta.acum[i - 1] + Math.sqrt(l2) * f;
    }
  }
  return mejorD;
}

/**
 * Empalma una ruta recién llegada con la posición actual del repartidor: la nueva ruta empieza en `desde`
 * y sigue la ruta por calles desde el segmento más cercano, así el repartidor no pega un salto.
 */
export function empalmar(ruta: Ruta, desde: Punto): Ruta {
  const d = distanciaMasCercana(ruta, desde);
  let i = 1;
  while (i < ruta.puntos.length - 1 && ruta.acum[i] <= d) i++;
  return crearRuta([{ x: desde.x, y: desde.y }, ...ruta.puntos.slice(i)]);
}

/** Tramo de la ruta entre dos distancias (para dibujar lo recorrido y lo que falta). */
export function cortarRuta(ruta: Ruta, desde: number, hasta: number): Punto[] {
  const d0 = Math.max(0, Math.min(desde, ruta.total));
  const d1 = Math.max(d0, Math.min(hasta, ruta.total));
  const salida = [puntoEn(ruta, d0)];
  for (let i = 1; i < ruta.puntos.length - 1; i++) {
    if (ruta.acum[i] > d0 && ruta.acum[i] < d1) salida.push(ruta.puntos[i]);
  }
  salida.push(puntoEn(ruta, d1));
  return salida;
}

// ---- proveedores de rutas ----

/** Opciones de una petición de ruta. */
export interface OpcionesRuta {
  /** Redondea el origen a una rejilla de ~150 m para compartir rutas entre repartidores cercanos (tramo repartidor → comercio). */
  rejillaOrigen?: boolean;
}

/**
 * Calcula una ruta por calles entre dos puntos. Devuelve `null` si no pudo (el motor usa línea recta).
 * `vigente` permite descartar peticiones en cola que ya no hacen falta.
 */
export interface ProveedorRutas {
  /** `prioridad` menor = se atiende antes (0 = pedido del cliente, 1 = hacia el comercio, 2 = tramo al cliente). */
  pedir(a: Punto, b: Punto, vigente?: () => boolean, prioridad?: number, opciones?: OpcionesRuta): Promise<Punto[] | null>;
}

/** Sin red: la ruta es la línea recta (es el proveedor de las pruebas y el respaldo). */
export class RutasRectas implements ProveedorRutas {
  async pedir(a: Punto, b: Punto): Promise<Punto[] | null> {
    return [a, b];
  }
}

export type FetchFn = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status?: number; json(): Promise<unknown> }>;

export interface OpcionesOsrm {
  base?: string;
  fetchFn?: FetchFn;
  /** Mínimo entre el inicio de dos peticiones (el servidor de demostración pide ≤ 1 por segundo). */
  intervaloMs?: number;
  timeoutMs?: number;
  /** Cuánto se recuerda un fallo antes de volver a intentar el mismo par. */
  falloMs?: number;
  /** Pausa de toda la cola tras un 429, un 5xx o un timeout (el servidor está saturado o caído). */
  pausaMs?: number;
  ahora?: () => number;
  /** Reutiliza la ruta inversa y comparte rutas por rejilla de origen (por defecto sí; se apaga solo para medir la mejora). */
  compartirRutas?: boolean;
  /** Máximo de peticiones esperando en cola; si se llena se descarta la menos urgente. */
  maxCola?: number;
}

interface Pendiente {
  clave: string;
  claves: string[];
  a: Punto;
  b: Punto;
  vigente?: () => boolean;
  prioridad: number;
  resolver: (r: Punto[] | null) => void;
}

const REJILLA_U = 10; // 10 unidades × 15 m = 150 m

/**
 * Rutas con el servidor público de demostración de OSRM (perfil driving):
 * una petición a la vez y como máximo una por segundo, caché en memoria por par origen-destino
 * (redondeado a ~11 m; el origen del tramo hacia el comercio, a ~150 m), reutilización de la ruta inversa,
 * timeout de 4 s, pausa de toda la cola ante 429/5xx/timeout y respaldo `null` si falla.
 */
export class RutasOsrm implements ProveedorRutas {
  peticiones = 0;
  private base: string;
  private fetchFn: FetchFn;
  private intervaloMs: number;
  private timeoutMs: number;
  private falloMs: number;
  private pausaMs: number;
  private ahora: () => number;
  private maxCola: number;
  private compartir: boolean;
  private cache = new Map<string, Punto[] | { falloHasta: number }>();
  private enVuelo = new Map<string, Promise<Punto[] | null>>();
  private cola: Pendiente[] = [];
  private ultimoInicio = -Infinity;
  private pausaHasta = -Infinity;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private activa = false;

  constructor(o: OpcionesOsrm = {}) {
    this.base = o.base ?? 'https://router.project-osrm.org';
    this.fetchFn = o.fetchFn ?? ((url, init) => fetch(url, init));
    this.intervaloMs = o.intervaloMs ?? 1000;
    this.timeoutMs = o.timeoutMs ?? 4000;
    this.falloMs = o.falloMs ?? 60_000;
    this.pausaMs = o.pausaMs ?? 45_000;
    this.ahora = o.ahora ?? (() => Date.now());
    this.maxCola = o.maxCola ?? 40;
    this.compartir = o.compartirRutas ?? true;
  }

  get enCola(): number {
    return this.cola.length;
  }

  private static clave(a: Punto, b: Punto, rejillaOrigen = false): string {
    const f = (p: Punto) => aLonLat(p).map((v) => v.toFixed(4)).join(',');
    const origen = rejillaOrigen ? `g${f({ x: Math.round(a.x / REJILLA_U) * REJILLA_U, y: Math.round(a.y / REJILLA_U) * REJILLA_U })}` : f(a);
    return `${origen};${f(b)}`;
  }

  pedir(a: Punto, b: Punto, vigente?: () => boolean, prioridad = 1, opciones: OpcionesRuta = {}): Promise<Punto[] | null> {
    const exacta = RutasOsrm.clave(a, b);
    const rejilla = opciones.rejillaOrigen && this.compartir ? RutasOsrm.clave(a, b, true) : null;
    // 1) caché exacta, 2) caché de la ruta inversa (b → a, al revés), 3) caché por rejilla del origen
    const directa = this.cache.get(exacta);
    if (Array.isArray(directa)) return Promise.resolve(this.conExtremos(directa, a, b));
    if (directa && directa.falloHasta > this.ahora()) return Promise.resolve(null);
    if (directa) this.cache.delete(exacta);
    const inversa = this.compartir ? this.cache.get(RutasOsrm.clave(b, a)) : undefined;
    if (Array.isArray(inversa)) return Promise.resolve(this.conExtremos([...inversa].reverse(), a, b));
    const porRejilla = rejilla ? this.cache.get(rejilla) : undefined;
    if (Array.isArray(porRejilla)) return Promise.resolve(this.conExtremos(porRejilla, a, b));
    const previa = this.enVuelo.get(exacta);
    if (previa) return previa.then((r) => (r ? this.conExtremos(r, a, b) : null));
    this.limpiarCola(); // las entradas que ya no hacen falta no ocupan cupo
    const promesa = new Promise<Punto[] | null>((resolver) => {
      const i = this.cola.findIndex((x) => x.prioridad > prioridad);
      this.cola.splice(i === -1 ? this.cola.length : i, 0, {
        clave: exacta, claves: rejilla ? [exacta, rejilla] : [exacta], a, b, vigente, prioridad, resolver,
      });
      while (this.cola.length > this.maxCola) {
        const sobra = this.cola.pop()!; // cola llena: se descarta la última, que es la menos urgente (y la más nueva de su prioridad)
        this.enVuelo.delete(sobra.clave);
        sobra.resolver(null);
      }
    });
    this.enVuelo.set(exacta, promesa);
    this.programar();
    return promesa;
  }

  /** Quita de la cola las peticiones que ya no son vigentes (el viaje terminó o cambió). */
  private limpiarCola(): void {
    this.cola = this.cola.filter((x) => {
      if (!x.vigente || x.vigente()) return true;
      this.enVuelo.delete(x.clave);
      x.resolver(null);
      return false;
    });
  }

  /** Reemplaza los extremos por los puntos pedidos para que la ruta empiece y termine justo ahí. */
  private conExtremos(pts: Punto[], a: Punto, b: Punto): Punto[] {
    return [a, ...pts.slice(1, -1), b];
  }

  private programar(): void {
    if (this.activa || this.temporizador !== null || this.cola.length === 0) return;
    const ahora = this.ahora();
    const espera = Math.max(0, this.ultimoInicio + this.intervaloMs - ahora, this.pausaHasta - ahora);
    this.temporizador = setTimeout(() => {
      this.temporizador = null;
      void this.siguiente();
    }, espera);
  }

  private async siguiente(): Promise<void> {
    this.limpiarCola();
    const item = this.cola.shift();
    if (!item) return;
    this.activa = true;
    this.ultimoInicio = this.ahora();
    this.peticiones++;
    const { ruta, pausar } = await this.consultar(item.a, item.b);
    this.enVuelo.delete(item.clave);
    if (ruta) for (const k of item.claves) this.cache.set(k, ruta);
    else this.cache.set(item.clave, { falloHasta: this.ahora() + this.falloMs });
    if (pausar) this.pausaHasta = this.ahora() + this.pausaMs; // servidor saturado o caído: se deja de insistir un rato
    this.activa = false;
    item.resolver(ruta ? this.conExtremos(ruta, item.a, item.b) : null);
    this.programar();
  }

  private async consultar(a: Punto, b: Punto): Promise<{ ruta: Punto[] | null; pausar: boolean }> {
    const [lonA, latA] = aLonLat(a);
    const [lonB, latB] = aLonLat(b);
    const url = `${this.base}/route/v1/driving/${lonA.toFixed(5)},${latA.toFixed(5)};${lonB.toFixed(5)},${latB.toFixed(5)}?overview=full&geometries=geojson`;
    const control = new AbortController();
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const limite = new Promise<{ ruta: null; pausar: true }>((res) => {
      reloj = setTimeout(() => {
        control.abort();
        res({ ruta: null, pausar: true });
      }, this.timeoutMs);
    });
    const pedir = (async (): Promise<{ ruta: Punto[] | null; pausar: boolean }> => {
      try {
        const resp = await this.fetchFn(url, { signal: control.signal });
        if (!resp.ok) return { ruta: null, pausar: resp.status === 429 || (resp.status ?? 0) >= 500 };
        const datos = (await resp.json()) as { code?: string; routes?: { geometry?: { coordinates?: unknown } }[] };
        const coords = datos.code === 'Ok' ? datos.routes?.[0]?.geometry?.coordinates : undefined;
        if (!Array.isArray(coords) || coords.length < 2) return { ruta: null, pausar: false };
        const pts: Punto[] = [];
        for (const c of coords) {
          // cada par debe ser [lon, lat] numéricos y finitos; si uno falla se descarta toda la respuesta
          if (!Array.isArray(c) || c.length < 2 || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) return { ruta: null, pausar: false };
          pts.push(aUnidades(c[1] as number, c[0] as number));
        }
        return { ruta: pts, pausar: false };
      } catch {
        return { ruta: null, pausar: false };
      }
    })();
    try {
      return await Promise.race([pedir, limite]);
    } finally {
      clearTimeout(reloj);
    }
  }

  /** Cancela temporizadores pendientes y vacía la cola (desmontaje real y pruebas). */
  detener(): void {
    if (this.temporizador !== null) clearTimeout(this.temporizador);
    this.temporizador = null;
    for (const p of this.cola) p.resolver(null);
    this.cola = [];
    this.enVuelo.clear();
  }
}
