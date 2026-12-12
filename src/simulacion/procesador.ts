import type { Evento, EventoEstado, EventoGps, Punto } from './tipos';

/** Reglas de referencia: processor.py del prototipo de streaming. */
export const UMBRAL_QUIETO_S = 600; // 10 min sin moverse con pedido en camino
export const UMBRAL_MOV_M = 30;
export const VEL_INICIAL = 5.0; // m/s
/** Cuántos event_id recuerda el procesador para descartar duplicados. */
const LIMITE_VISTOS = 50000;
const MAX_ERRORES_ETA = 500;

export type Hito = 'confirmado' | 'preparando' | 'recogido' | 'en_camino' | 'entregado';

export interface PedidoProc {
  order_id: string;
  zona: string;
  courier_id: string | null;
  /** Destino en metros. */
  dest: Punto | null;
  hitos: Partial<Record<Hito, number>>;
  distIni: number | null;
  /** Última distancia restante usada para el ETA (m): por calles si el GPS trae `restante_m`, si no en línea recta. */
  restante: number | null;
  /** Último ETA calculado: segundos restantes medidos en el instante ts. */
  eta: { ts: number; seg: number } | null;
  /** ETA al pasar la mitad del trayecto; sirve para medir el error del ETA. */
  etaMitad: { ts: number; seg: number } | null;
}

export interface RepProc {
  orden: string | null;
  ultimo_ts: number;
  pos_mov: Punto | null;
  ts_mov: number | null;
  alertado: boolean;
  /** Velocidad reciente (media móvil exponencial), m/s. */
  vel: number;
  ult_pos: Punto | null;
}

export interface Alerta {
  id: number;
  order_id: string;
  courier_id: string;
  ts_alerta: number;
  quieto_desde: number;
  abierta: boolean;
  resueltaPorOperador: boolean;
}

export interface ResultadoProceso {
  duplicado: boolean;
  alerta: Alerta | null;
}

const distancia = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);

export class Procesador {
  private vistos = new Set<string>();
  duplicados = 0;
  total = 0;
  pedidos = new Map<string, PedidoProc>();
  repartidores = new Map<string, RepProc>();
  alertas: Alerta[] = [];
  /** Errores del ETA en minutos (uno por pedido entregado). */
  erroresEta: number[] = [];
  private siguienteAlerta = 1;

  procesar(_particion: number, e: Evento): ResultadoProceso {
    this.total++;
    if (this.vistos.has(e.event_id)) {
      this.duplicados++;
      return { duplicado: true, alerta: null };
    }
    this.vistos.add(e.event_id);
    if (this.vistos.size > LIMITE_VISTOS) {
      const primero = this.vistos.values().next().value;
      if (primero !== undefined) this.vistos.delete(primero);
    }
    const r = this.repDe(e.courier_id);
    let alerta: Alerta | null = null;
    if (e.tipo === 'estado') {
      this.estado(e, r);
    } else {
      if (e.ts_event >= r.ultimo_ts) alerta = this.gps(e, r);
      r.ultimo_ts = Math.max(r.ultimo_ts, e.ts_event);
    }
    return { duplicado: false, alerta };
  }

  private repDe(id: string): RepProc {
    let r = this.repartidores.get(id);
    if (!r) {
      r = { orden: null, ultimo_ts: -1, pos_mov: null, ts_mov: null, alertado: false, vel: VEL_INICIAL, ult_pos: null };
      this.repartidores.set(id, r);
    }
    return r;
  }

  private estado(e: EventoEstado, r: RepProc): void {
    const oid = e.order_id;
    if (oid === null) return;
    let p = this.pedidos.get(oid);
    if (!p) {
      p = { order_id: oid, zona: e.zona, courier_id: null, dest: null, hitos: {}, distIni: null, restante: null, eta: null, etaMitad: null };
      this.pedidos.set(oid, p);
    }
    if (e.destX !== undefined && e.destY !== undefined) p.dest = { x: e.destX, y: e.destY };
    switch (e.estado) {
      case 'creado':
        p.hitos.confirmado = e.ts_event;
        break;
      case 'preparando':
        p.hitos.preparando = e.ts_event;
        break;
      case 'asignado':
        p.courier_id = e.courier_id;
        r.orden = oid;
        r.alertado = false;
        break;
      case 'recogido':
        p.hitos.recogido = e.ts_event;
        p.distIni = null;
        p.restante = null;
        // Nuevo episodio: la espera en el comercio no cuenta como "quieto en camino".
        r.pos_mov = null;
        r.alertado = false;
        break;
      case 'entregado': {
        p.hitos.entregado = e.ts_event;
        const mitad = p.etaMitad;
        if (mitad) this.erroresEta.push(Math.abs(e.ts_event - mitad.ts - mitad.seg) / 60);
        p.eta = null;
        if (r.orden === oid) {
          r.orden = null;
          r.pos_mov = null;
        }
        for (const a of this.alertas) if (a.order_id === oid) a.abierta = false;
        break;
      }
    }
  }

  private gps(e: EventoGps, r: RepProc): Alerta | null {
    const pos: Punto = { x: e.x, y: e.y };
    const p = e.order_id === null ? undefined : this.pedidos.get(e.order_id);
    if (p === undefined || p.hitos.entregado !== undefined) {
      r.ult_pos = pos; // sin pedido activo: solo recordamos dónde está
      return null;
    }
    const oid = p.order_id;
    if (r.pos_mov === null || distancia(pos, r.pos_mov) > UMBRAL_MOV_M) {
      if (r.ult_pos !== null && e.ts_event > r.ultimo_ts && r.ultimo_ts > 0) {
        const dt = e.ts_event - r.ultimo_ts;
        if (dt > 0 && dt <= 30) {
          const v = distancia(pos, r.ult_pos) / dt;
          r.vel = 0.8 * r.vel + 0.2 * Math.min(Math.max(v, 0.5), 12);
        }
      }
      r.pos_mov = pos;
      r.ts_mov = e.ts_event;
      r.alertado = false;
      for (const a of this.alertas) if (a.courier_id === e.courier_id && a.abierta) a.abierta = false; // se movió: alerta resuelta
    }
    r.ult_pos = pos;
    if (e.estado !== 'en_camino') return null;
    if (p.hitos.en_camino === undefined) p.hitos.en_camino = e.ts_event;
    let alerta: Alerta | null = null;
    if (p.dest) {
      // Distancia restante del ETA. Si el GPS trae `restante_m` (la que calcula la app del repartidor sobre
      // la ruta por calles) se usa esa; si no, la recta hasta el destino, como en processor.py.
      // La fórmula no cambia: ETA = restante ÷ velocidad EMA (0,8·anterior + 0,2·nueva, desde 5 m/s).
      const resto = e.restante_m !== undefined && Number.isFinite(e.restante_m) && e.restante_m >= 0 ? e.restante_m : distancia(pos, p.dest);
      p.restante = resto;
      if (p.distIni === null) p.distIni = resto;
      const seg = resto / Math.max(r.vel, 1.0);
      p.eta = { ts: e.ts_event, seg };
      if (p.etaMitad === null && resto <= p.distIni / 2) p.etaMitad = { ts: e.ts_event, seg };
    }
    if (r.ts_mov !== null && e.ts_event - r.ts_mov >= UMBRAL_QUIETO_S && !r.alertado) {
      r.alertado = true;
      alerta = {
        id: this.siguienteAlerta++,
        order_id: oid,
        courier_id: e.courier_id,
        ts_alerta: e.ts_event,
        quieto_desde: r.ts_mov,
        abierta: true,
        resueltaPorOperador: false,
      };
      this.alertas.push(alerta);
    }
    return alerta;
  }

  /**
   * Poda para sesiones largas: quita pedidos entregados y alertas cerradas de hace más de 1 h
   * simulada y deja solo los últimos 500 errores del ETA. `conservar` protege pedidos que alguien
   * sigue mirando. Los contadores acumulados (duplicados, total) no cambian.
   */
  podar(ahora: number, conservar: ReadonlySet<string> = new Set()): void {
    const limite = ahora - 3600;
    for (const [id, p] of this.pedidos) {
      const e = p.hitos.entregado;
      if (e !== undefined && e < limite && !conservar.has(id)) this.pedidos.delete(id);
    }
    this.alertas = this.alertas.filter((a) => a.abierta || a.ts_alerta >= limite || conservar.has(a.order_id));
    if (this.erroresEta.length > MAX_ERRORES_ETA) this.erroresEta.splice(0, this.erroresEta.length - MAX_ERRORES_ETA);
  }

  // ---- consultas para la interfaz ----

  /** Segundos que faltan según el último ETA del procesador, o null si aún no hay. */
  etaRestante(orderId: string, ahora: number): number | null {
    const eta = this.pedidos.get(orderId)?.eta;
    if (!eta) return null;
    return Math.max(0, eta.seg - (ahora - eta.ts));
  }

  alertaAbiertaDePedido(orderId: string): Alerta | undefined {
    return this.alertas.find((a) => a.order_id === orderId && a.abierta);
  }

  alertasAbiertas(): Alerta[] {
    return this.alertas.filter((a) => a.abierta);
  }

  resolverAlerta(id: number): void {
    const a = this.alertas.find((x) => x.id === id);
    if (a) {
      a.abierta = false;
      a.resueltaPorOperador = true;
    }
  }

  velocidad(courierId: string): number {
    return this.repartidores.get(courierId)?.vel ?? VEL_INICIAL;
  }

  /** Mediana del error del ETA en minutos, o null si aún no hay entregas. */
  errorEtaMediana(): number | null {
    if (!this.erroresEta.length) return null;
    const b = [...this.erroresEta].sort((x, y) => x - y);
    return b[Math.floor(b.length / 2)];
  }

  /**
   * Distancia en metros que falta al destino: la misma que usa el ETA (por calles si el GPS la trae,
   * si no la recta desde la última posición). Todas las vistas muestran este número.
   */
  distanciaRestante(orderId: string): number | null {
    const p = this.pedidos.get(orderId);
    const rid = p?.courier_id;
    if (!p || !p.dest || !rid) return null;
    if (p.restante !== null && p.hitos.en_camino !== undefined) return p.restante;
    const pos = this.repartidores.get(rid)?.ult_pos;
    return pos ? distancia(pos, p.dest) : null;
  }

  ultimoGps(courierId: string): number | null {
    const t = this.repartidores.get(courierId)?.ultimo_ts ?? -1;
    return t > 0 ? t : null;
  }
}
