import { beforeEach, describe, expect, it } from 'vitest';
import { Procesador } from './procesador';
import type { Evento } from './tipos';

const T0 = 43200;
let n = 0;
const id = () => `t${++n}`;

const estado = (est: 'creado' | 'asignado' | 'recogido' | 'entregado', ts: number, extra: object = {}): Evento => ({
  tipo: 'estado', event_id: id(), courier_id: 'R01', order_id: 'P1', ts_event: ts, estado: est, zona: 'Suba', ...extra,
});
const gps = (ts: number, x: number, fase: 'en_camino' | 'hacia_comercio' = 'en_camino'): Evento => ({
  tipo: 'gps', event_id: id(), courier_id: 'R01', order_id: 'P1', ts_event: ts, x, y: 0, estado: fase,
});

/** Pedido creado, asignado y recogido; el destino está a 1000 m sobre el eje x. */
function pedidoEnCamino(p: Procesador): void {
  p.procesar(0, estado('creado', T0, { courier_id: 'SISTEMA', destX: 1000, destY: 0 }));
  p.procesar(0, estado('asignado', T0 + 1));
  p.procesar(0, estado('recogido', T0 + 2, { destX: 1000, destY: 0 }));
}

describe('procesador', () => {
  let p: Procesador;
  beforeEach(() => {
    p = new Procesador();
  });

  it('descarta duplicados por event_id y los cuenta', () => {
    const e = gps(T0 + 100, 0);
    expect(p.procesar(0, e).duplicado).toBe(false);
    expect(p.procesar(0, e).duplicado).toBe(true);
    expect(p.procesar(0, { ...e }).duplicado).toBe(true);
    expect(p.duplicados).toBe(2);
    expect(p.total).toBe(3);
  });

  it('velocidad reciente: media móvil exponencial 0,8·vel + 0,2·v', () => {
    pedidoEnCamino(p);
    p.procesar(0, gps(T0 + 1000, 0));
    expect(p.velocidad('R01')).toBe(5); // el primer GPS solo fija la posición
    p.procesar(0, gps(T0 + 1015, 90)); // 6 m/s
    expect(p.velocidad('R01')).toBeCloseTo(0.8 * 5 + 0.2 * 6, 10);
    p.procesar(0, gps(T0 + 1030, 180));
    expect(p.velocidad('R01')).toBeCloseTo(0.8 * 5.2 + 0.2 * 6, 10);
  });

  it('la velocidad se limita a 0,5..12 m/s y se ignora si dt > 30 s', () => {
    pedidoEnCamino(p);
    p.procesar(0, gps(T0 + 1000, 0));
    p.procesar(0, gps(T0 + 1015, 300)); // 20 m/s → se limita a 12
    expect(p.velocidad('R01')).toBeCloseTo(0.8 * 5 + 0.2 * 12, 10);
    const antes = p.velocidad('R01');
    p.procesar(0, gps(T0 + 1075, 900)); // dt = 60 s: no actualiza
    expect(p.velocidad('R01')).toBe(antes);
  });

  it('alerta si el repartidor en camino se mueve menos de 30 m en 10 minutos', () => {
    pedidoEnCamino(p);
    for (let s = 0; s < 600; s += 15) {
      p.procesar(0, gps(T0 + 1000 + s, 10 + (s % 2))); // se mueve 1 m: dentro de los 30 m
    }
    expect(p.alertas).toHaveLength(0); // a los 585 s todavía no
    const r = p.procesar(0, gps(T0 + 1600, 10));
    expect(r.alerta).not.toBeNull();
    expect(p.alertasAbiertas()).toHaveLength(1);
    // una sola alerta por episodio aunque siga quieto
    p.procesar(0, gps(T0 + 1615, 10));
    p.procesar(0, gps(T0 + 1900, 10));
    expect(p.alertas).toHaveLength(1);
  });

  it('no alerta si se aleja más de 30 m del ancla antes de cumplir 10 minutos', () => {
    pedidoEnCamino(p);
    for (let s = 0; s <= 300; s += 15) p.procesar(0, gps(T0 + 1000 + s, 0));
    p.procesar(0, gps(T0 + 1315, 45)); // se movió 45 m: se reinicia el ancla
    for (let s = 330; s <= 600; s += 15) p.procesar(0, gps(T0 + 1000 + s, 45));
    expect(p.alertas).toHaveLength(0);
    // 10 min después del nuevo ancla sí alerta
    p.procesar(0, gps(T0 + 1000 + 315 + 600, 45));
    expect(p.alertas).toHaveLength(1);
  });

  it('la alerta se cierra cuando el repartidor vuelve a moverse', () => {
    pedidoEnCamino(p);
    for (let s = 0; s <= 600; s += 15) p.procesar(0, gps(T0 + 1000 + s, 0));
    expect(p.alertasAbiertas()).toHaveLength(1);
    p.procesar(0, gps(T0 + 1615, 100));
    expect(p.alertasAbiertas()).toHaveLength(0);
  });

  it('esperar más de 10 min en el comercio no dispara alerta al salir en camino', () => {
    p.procesar(0, estado('creado', T0, { courier_id: 'SISTEMA', destX: 5000, destY: 0 }));
    p.procesar(0, estado('asignado', T0 + 1));
    for (let s = 0; s <= 780; s += 15) p.procesar(0, gps(T0 + 100 + s, 0, 'hacia_comercio')); // 13 min quieto en el comercio
    p.procesar(0, estado('recogido', T0 + 900, { destX: 5000, destY: 0 }));
    for (let s = 0; s <= 300; s += 15) p.procesar(0, gps(T0 + 900 + s, 90 * (s / 15), 'en_camino')); // sale y se mueve
    expect(p.alertas).toHaveLength(0);
  });

  it('la poda borra pedidos entregados y alertas cerradas viejas, y limita los errores del ETA', () => {
    pedidoEnCamino(p);
    for (let s = 0; s <= 600; s += 15) p.procesar(0, gps(T0 + 1000 + s, 0));
    p.procesar(0, gps(T0 + 1615, 100)); // alerta cerrada
    p.procesar(0, estado('entregado', T0 + 1700));
    for (let i = 0; i < 700; i++) p.erroresEta.push(i);
    p.podar(T0 + 1700 + 600); // aún no pasó 1 h
    expect(p.pedidos.has('P1')).toBe(true);
    expect(p.alertas).toHaveLength(1);
    expect(p.erroresEta).toHaveLength(500);
    p.podar(T0 + 1700 + 3700, new Set(['P1'])); // pasó 1 h, pero el cliente lo sigue
    expect(p.pedidos.has('P1')).toBe(true);
    p.podar(T0 + 1700 + 3700);
    expect(p.pedidos.has('P1')).toBe(false);
    expect(p.alertas).toHaveLength(0);
    expect(p.duplicados).toBe(0);
  });

  it('ETA = distancia restante ÷ velocidad reciente', () => {
    pedidoEnCamino(p);
    p.procesar(0, gps(T0 + 1000, 0)); // faltan 1000 m, vel inicial 5 m/s
    expect(p.pedidos.get('P1')!.eta!.seg).toBeCloseTo(1000 / 5, 10);
    p.procesar(0, gps(T0 + 1015, 90)); // vel = 5,2; faltan 910 m
    expect(p.pedidos.get('P1')!.eta!.seg).toBeCloseTo(910 / 5.2, 10);
    // el ETA mostrado baja con el reloj entre un GPS y el siguiente
    expect(p.etaRestante('P1', T0 + 1025)).toBeCloseTo(910 / 5.2 - 10, 10);
  });

  it('registra la hora de cada estado y mide el error del ETA al entregar', () => {
    pedidoEnCamino(p);
    p.procesar(0, gps(T0 + 1000, 0));
    p.procesar(0, gps(T0 + 1015, 600)); // pasó la mitad: se guarda el ETA de referencia
    const mitad = p.pedidos.get('P1')!.etaMitad!;
    p.procesar(0, estado('entregado', T0 + 1015 + mitad.seg + 120));
    const h = p.pedidos.get('P1')!.hitos;
    expect(h.confirmado).toBe(T0);
    expect(h.recogido).toBe(T0 + 2);
    expect(h.en_camino).toBe(T0 + 1000);
    expect(h.entregado).toBeDefined();
    expect(p.errorEtaMediana()).toBeCloseTo(2, 5); // se equivocó por 2 minutos
  });

  it('ETA con `restante_m`: usa la longitud de la ruta (la L), no la diagonal; sin él, usa la recta', () => {
    pedidoEnCamino(p); // destino en (1000, 0)
    const conL: Evento = { tipo: 'gps', event_id: id(), courier_id: 'R01', order_id: 'P1', ts_event: T0 + 100, x: 300, y: 400, estado: 'en_camino', restante_m: 1100 };
    p.procesar(0, conL);
    const diagonal = Math.hypot(700, 400);
    expect(p.etaRestante('P1', T0 + 100)).toBeCloseTo(1100 / 5, 6); // velocidad inicial 5 m/s
    expect(p.distanciaRestante('P1')).toBe(1100);
    expect(1100 / 5).toBeGreaterThan(diagonal / 5);

    const q = new Procesador();
    pedidoEnCamino(q);
    q.procesar(0, { ...conL, event_id: id(), restante_m: undefined });
    expect(q.etaRestante('P1', T0 + 100)).toBeCloseTo(diagonal / 5, 6);
    expect(q.distanciaRestante('P1')).toBeCloseTo(diagonal, 6);
  });
});
