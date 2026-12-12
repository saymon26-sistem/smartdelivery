import { describe, expect, it } from 'vitest';
import { N_REPARTIDORES, Simulacion } from './motor';
import { RESTAURANTES, ZONAS } from './datos';
import { calcularTotales } from './precios';
import type { Evento } from './tipos';

describe('datos sintéticos', () => {
  it('hay 12 restaurantes con 4 a 8 platos, 6 zonas y 36 repartidores', () => {
    expect(RESTAURANTES).toHaveLength(12);
    for (const r of RESTAURANTES) {
      const platos = r.menu.flatMap((s) => s.platos);
      expect(platos.length).toBeGreaterThanOrEqual(4);
      expect(platos.length).toBeLessThanOrEqual(8);
    }
    expect(ZONAS.map((z) => z.nombre)).toEqual(['Suba', 'Usaquén', 'Chapinero', 'Engativá', 'Teusaquillo', 'Kennedy']);
    const sim = new Simulacion();
    expect(sim.repartidores).toHaveLength(N_REPARTIDORES);
    expect(sim.repartidores[0].id).toBe('R01');
    expect(sim.repartidores[35].id).toBe('R36');
  });

  it('la semilla fija da siempre el mismo resultado', () => {
    const a = new Simulacion();
    const b = new Simulacion();
    a.avanzar(1800);
    b.avanzar(1800);
    expect(a.entregados).toBe(b.entregados);
    expect(a.procesador.duplicados).toBe(b.procesador.duplicados);
    expect(a.repartidores.map((r) => [r.x, r.y])).toEqual(b.repartidores.map((r) => [r.x, r.y]));
  });
});

describe('flujo generador → bus → procesador', () => {
  it('cada repartidor reporta GPS cada 15 s de tiempo simulado', () => {
    const sim = new Simulacion();
    const marcas: number[] = [];
    sim.alProcesar = (e: Evento, _p, dup) => {
      if (!dup && e.tipo === 'gps' && e.courier_id === 'R05') marcas.push(e.ts_event);
    };
    sim.avanzar(300);
    expect(marcas.length).toBeGreaterThanOrEqual(19);
    for (let i = 1; i < marcas.length; i++) expect(marcas[i] - marcas[i - 1]).toBe(15);
  });

  it('el generador duplica ~2 % y el procesador descarta todos los duplicados', () => {
    const sim = new Simulacion();
    let duplicados = 0;
    let total = 0;
    sim.alProcesar = (_e, _p, dup) => {
      total++;
      if (dup) duplicados++;
    };
    const suma = () => sim.bus.contadores.reduce((a, b) => a + b, 0);
    const baseDup = sim.procesador.duplicados; // eventos del arranque, antes del gancho
    const baseBus = suma();
    sim.avanzar(3600);
    expect(duplicados).toBeGreaterThan(0);
    expect(duplicados / total).toBeGreaterThan(0.005);
    expect(duplicados / total).toBeLessThan(0.05);
    expect(sim.procesador.duplicados - baseDup).toBe(duplicados);
    expect(suma() - baseBus).toBe(total);
  });

  it('el pedido con pausa larga dispara una alerta de estancamiento en el procesador', () => {
    const sim = new Simulacion();
    sim.avanzar(50 * 60);
    expect(sim.procesador.alertas.length).toBeGreaterThan(0);
    expect(sim.entregados).toBeGreaterThan(10);
    expect(sim.procesador.errorEtaMediana()).not.toBeNull();
  });
});

describe('pedido creado desde el cliente', () => {
  it('queda asignado y visible para Operaciones y para el repartidor', () => {
    const sim = new Simulacion();
    const rest = RESTAURANTES[0];
    const plato = rest.menu[0].platos[0];
    const p = sim.crearPedidoCliente({
      restauranteId: 0, zonaDestino: 2, propina: 3000, metodoPago: 'tarjeta',
      lineas: [{ platoId: plato.id, nombre: plato.nombre, cantidad: 2, precio: plato.precio }],
    });
    expect(p.origen).toBe('App cliente');
    expect(sim.pedidos.get(p.id)).toBe(p);
    expect(sim.activos.has(p)).toBe(true);
    expect(sim.ultimoPedidoClienteId).toBe(p.id);
    expect(p.repartidorId).not.toBeNull();
    const rep = sim.repartidor(p.repartidorId!)!;
    expect(rep.pedidoId).toBe(p.id); // lo ve el repartidor asignado
    expect(sim.procesador.pedidos.get(p.id)?.hitos.confirmado).toBeDefined(); // lo ve el procesador
    expect(sim.procesador.pedidos.get(p.id)?.courier_id).toBe(rep.id);
    expect(p.envio).toBe(0); // primer pedido desde $20.000: envío gratis
    expect(p.total).toBe(2 * plato.precio + 1500 + 3000);
  });

  it('el segundo pedido paga envío y se entrega a mano con los botones', () => {
    const sim = new Simulacion();
    const plato = RESTAURANTES[3].menu[0].platos[0];
    const datos = {
      restauranteId: 3, zonaDestino: 5, propina: 0, metodoPago: 'efectivo' as const,
      lineas: [{ platoId: plato.id, nombre: plato.nombre, cantidad: 2, precio: plato.precio }],
    };
    sim.crearPedidoCliente(datos);
    const p = sim.crearPedidoCliente(datos);
    expect(p.envio).toBe(RESTAURANTES[3].envio);

    sim.setControlManual(p.repartidorId!, true);
    sim.avanzar(3 * 3600); // el repartidor llega al comercio pero espera el botón
    const rep = sim.repartidor(p.repartidorId!)!;
    expect(p.fase).toBe('en_comercio');
    expect(sim.puedeMarcarEntregado(rep)).toBe(false); // "Entregado" exige haber recogido
    expect(sim.marcarEntregado(rep.id)).toBe(false);
    expect(sim.marcarRecogido(rep.id)).toBe(true);
    expect(p.fase).toBe('en_camino');
    expect(sim.procesador.pedidos.get(p.id)?.hitos.recogido).toBeDefined();
    expect(sim.marcarEntregado(rep.id)).toBe(true);
    expect(p.fase).toBe('entregado');
    expect(rep.pedidoId).toBeNull();
    expect(sim.procesador.pedidos.get(p.id)?.hitos.entregado).toBeDefined();
  });

  it('un repartidor sin control manual avanza solo hasta entregar', () => {
    const sim = new Simulacion();
    const p = sim.pedidos.get('P0001')!;
    sim.avanzar(2 * 3600);
    expect(p.fase).toBe('entregado');
  });
});

describe('poda de memoria', () => {
  it('borra lo viejo sin cambiar los acumulados y conserva el pedido que sigue el cliente', () => {
    const sim = new Simulacion();
    const plato = RESTAURANTES[0].menu[0].platos[0];
    const propio = sim.crearPedidoCliente({
      restauranteId: 0, zonaDestino: 2, propina: 0, metodoPago: 'tarjeta',
      lineas: [{ platoId: plato.id, nombre: plato.nombre, cantidad: 1, precio: plato.precio }],
    });
    let duplicados = 0;
    sim.alProcesar = (_e, _p, dup) => {
      if (dup) duplicados++;
    };
    const dupAntes = sim.procesador.duplicados;
    sim.avanzar(4 * 3600);
    expect(propio.fase).toBe('entregado');
    expect(sim.pedidos.get(propio.id)).toBe(propio); // sigue mostrándose como entregado
    expect(sim.procesador.pedidos.get(propio.id)?.hitos.entregado).toBeDefined();
    expect(sim.pedidos.size).toBeLessThan(sim.entregados + sim.activos.size); // se podó lo viejo
    expect(sim.procesador.pedidos.size).toBeLessThan(sim.entregados + sim.activos.size);
    expect(sim.procesador.duplicados - dupAntes).toBe(duplicados); // el acumulado no se toca
    expect(sim.entregados).toBeGreaterThan(100);
    expect(sim.procesador.erroresEta.length).toBeLessThanOrEqual(500);
  });
});

describe('precios', () => {
  it('envío gratis solo en el primer pedido desde $20.000', () => {
    const r = RESTAURANTES[0];
    const linea = (precio: number) => [{ platoId: 1, nombre: 'x', cantidad: 1, precio }];
    expect(calcularTotales(r, linea(20000), 0, true).envio).toBe(0);
    expect(calcularTotales(r, linea(19900), 0, true).envio).toBe(r.envio);
    expect(calcularTotales(r, linea(30000), 0, false).envio).toBe(r.envio);
    expect(calcularTotales(r, [], 0, true).total).toBe(0);
  });
});

describe('movimiento por calles', () => {
  /** Proveedor de prueba: ruta en L (primero al este, luego al norte). */
  const enL = {
    pedir: async (a: { x: number; y: number }, b: { x: number; y: number }) => [a, { x: b.x, y: a.y }, b],
  };

  it('sin proveedor el repartidor usa línea recta y llega al comercio', () => {
    const sim = new Simulacion();
    const r = sim.repartidor(sim.pedidos.get('P0001')!.repartidorId!)!;
    const t = r.tramo!;
    expect(t.ruta.puntos).toHaveLength(2);
    sim.avanzar(1500);
    expect(sim.pedidos.get('P0001')!.fase).not.toBe('hacia_comercio');
  });

  it('avanza por la polilínea según la velocidad (≈ velBase × factor por segundo)', () => {
    const sim = new Simulacion();
    const r = sim.repartidor(sim.pedidos.get('P0001')!.repartidorId!)!;
    const antes = r.tramo!.recorrido;
    const total = r.tramo!.ruta.total;
    sim.avanzar(10);
    const avanzado = (r.tramo!.recorrido - antes) * 15; // metros
    expect(avanzado).toBeGreaterThan(10 * 3.5);
    expect(avanzado).toBeLessThan(10 * 10);
    expect(r.tramo!.ruta.total).toBe(total);
  });

  it('cuando llega la ruta por calles el repartidor la sigue sin saltar de sitio', async () => {
    const sim = new Simulacion(enL);
    await Promise.resolve();
    await Promise.resolve();
    const r = sim.repartidor(sim.pedidos.get('P0001')!.repartidorId!)!;
    const t = r.tramo!;
    expect(t.ruta.puntos.length).toBeGreaterThanOrEqual(3); // ya es la ruta en L
    const p0 = { x: r.x, y: r.y };
    expect(t.ruta.puntos[0]).toEqual(p0);
    sim.avanzar(30);
    // sobre la L: o se movió solo en x, o ya dobló y se movió en y
    const dx = Math.abs(r.x - p0.x);
    const dy = Math.abs(r.y - p0.y);
    expect(dx + dy).toBeGreaterThan(0);
    expect(r.tramo!.recorrido * 15).toBeGreaterThan(30 * 3);
  });

  it('si el proveedor falla (null) o nunca contesta, el viaje sigue en línea recta', async () => {
    const falla = { pedir: async () => null };
    const colgado = { pedir: () => new Promise<null>(() => undefined) };
    for (const prov of [falla, colgado]) {
      const sim = new Simulacion(prov);
      await Promise.resolve();
      sim.avanzar(1500);
      expect(sim.pedidos.get('P0001')!.fase).not.toBe('hacia_comercio');
      expect(sim.repartidores.every((x) => Number.isFinite(x.x) && Number.isFinite(x.y))).toBe(true);
    }
  });

  it('posicionVisual interpola entre el paso anterior y el actual', () => {
    const sim = new Simulacion();
    const r = sim.repartidor(sim.pedidos.get('P0001')!.repartidorId!)!;
    sim.avanzar(10.5); // 10 pasos y medio
    const v = sim.posicionVisual(r);
    expect(v.x).toBeCloseTo((r.xAnt + r.x) / 2, 6);
    expect(v.y).toBeCloseTo((r.yAnt + r.y) / 2, 6);
  });

  it('el GPS en camino lleva la distancia por la ruta: Seguimiento y Repartidor leen el mismo número', async () => {
    const sim = new Simulacion(enL);
    await Promise.resolve();
    await Promise.resolve();
    const p = sim.pedidos.get('P0001')!;
    sim.setControlManual(p.repartidorId!, true);
    sim.avanzar(1);
    expect(sim.marcarRecogido(p.repartidorId!)).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    sim.avanzar(40);
    const r = sim.repartidor(p.repartidorId!)!;
    const porRuta = sim.procesador.distanciaRestante(p.id)!;
    const recta = Math.hypot(r.x - p.destino.x, r.y - p.destino.y) * 15;
    expect(porRuta).toBeGreaterThan(recta * 1.05); // la L es más larga que la diagonal
    expect(Math.abs(porRuta - (r.tramo!.ruta.total - r.tramo!.recorrido) * 15)).toBeLessThan(15 * 6 * 16); // desfase de a lo sumo un GPS
  });
});
