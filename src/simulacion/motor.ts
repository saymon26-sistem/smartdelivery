import { BusParticionado, N_PARTICIONES } from './bus';
import { aUnidades, M_POR_U } from './proyeccion';
import { cortarRuta, crearRuta, empalmar, puntoEn, rutaRecta, type OpcionesRuta, type ProveedorRutas, type Ruta } from './rutas';
import { NOMBRES_CLIENTES, NOMBRES_REPARTIDORES, RESTAURANTES, VEHICULOS, ZONAS, todosLosPlatos } from './datos';
import { formatoHora } from './formato';
import { calcularTotales } from './precios';
import { Procesador } from './procesador';
import { mulberry32 } from './prng';
import type { Evento, FaseGps, LineaPedido, MetodoPago, Pedido, Punto, Repartidor, Tramo } from './tipos';

export { M_POR_U };

export const SEMILLA = 42;
export const HORA_INICIO = 12 * 3600; // el reloj simulado arranca a las 12:00
export const SEG_GPS = 15; // cada repartidor reporta su posición cada 15 s simulados
export const N_REPARTIDORES = 36;
export const PROB_DUPLICADO = 0.02; // el generador duplica ~2 % de los eventos a propósito
export const PROB_PAUSA = 0.08; // 8 % de los viajes tiene una pausa larga (12 a 18 min)
export const COURIER_SISTEMA = 'SISTEMA'; // clave de partición de eventos sin repartidor (pedido recién creado)

export interface DatosPedidoCliente {
  restauranteId: number;
  zonaDestino: number;
  lineas: LineaPedido[];
  propina: number;
  metodoPago: MetodoPago;
}

type Escucha = () => void;

const dist = (a: Punto, b: Punto) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Simulador completo: generador de eventos → bus de 6 particiones → procesador.
 * Es TypeScript puro (sin React) para poder probarlo. La interfaz lee de aquí:
 * un único objeto compartido por las tres vistas.
 *
 * REGLA DEL REPARTIDOR: cada repartidor avanza solo (va al comercio, espera que el pedido
 * esté listo, lo recoge, lo lleva y lo entrega), salvo los que están en `controlManual`.
 * Un repartidor controlado a mano sigue desplazándose solo hasta el comercio y hasta el
 * cliente, pero NO cambia el estado del pedido: espera los botones "Recogido" y "Entregado".
 * Si se pulsa un botón antes de llegar, se asume que ya llegó y el repartidor salta a ese punto.
 *
 * Tiempo: avanza en pasos fijos de 1 s simulado, así la misma semilla da siempre el mismo resultado.
 */
export class Simulacion {
  rnd: () => number = mulberry32(SEMILLA);
  /** Segundos desde las 00:00 del día simulado. */
  t = HORA_INICIO;
  corriendo = true;
  velocidad = 30;
  comercios: Punto[] = [];
  repartidores: Repartidor[] = [];
  pedidos = new Map<string, Pedido>();
  /** Pedidos aún no entregados. */
  activos = new Set<Pedido>();
  entregados = 0;
  ultimoPedidoClienteId: string | null = null;
  pedidosCliente = 0;
  controlManual = new Set<string>();
  desconectados = new Set<string>();
  bus = new BusParticionado(N_PARTICIONES);
  procesador = new Procesador();
  /** Últimas líneas del flujo de eventos, la más reciente primero. */
  bitacora: string[] = [];
  /** Muestras por minuto simulado para las mini tendencias de la consola. */
  historial: Record<'activos' | 'entregados' | 'ocupados' | 'alertas' | 'error' | 'duplicados', number[]> = {
    activos: [], entregados: [], ocupados: [], alertas: [], error: [], duplicados: [],
  };
  /** Gancho opcional (pruebas): se llama por cada mensaje que consume el procesador. */
  alProcesar: ((e: Evento, particion: number, duplicado: boolean) => void) | null = null;

  private acumulado = 0;
  private secuencia = 0;
  private secuenciaEvento = 0;
  private proximoPedidoEn = 0;
  private proximaMuestra = 0;
  private pendientes: Pedido[] = [];
  private preparando = new Set<string>();
  private escuchas = new Set<Escucha>();
  private _version = 0;

  /** Proveedor de rutas por calles (OSRM en la app). Sin proveedor, o mientras responde, se usa línea recta. */
  /** Cuántos tramos terminaron con la ruta por calles ya cargada (medición de cobertura de OSRM). */
  cobertura = { tramos: 0, conRuta: 0, tramosCliente: 0, conRutaCliente: 0 };
  private rutas: ProveedorRutas | null;
  private secuenciaTramo = 0;
  private generacion = 0;

  constructor(rutas: ProveedorRutas | null = null) {
    this.rutas = rutas;
    this.iniciar();
  }

  // ---- suscripción para React (useSyncExternalStore) ----
  suscribir = (fn: Escucha): (() => void) => {
    this.escuchas.add(fn);
    return () => {
      this.escuchas.delete(fn);
    };
  };
  obtenerVersion = (): number => this._version;
  notificar(): void {
    this._version++;
    this.escuchas.forEach((fn) => fn());
  }

  // ---- inicio y reinicio ----
  private iniciar(): void {
    this.generacion++;
    this.rnd = mulberry32(SEMILLA);
    this.t = HORA_INICIO;
    this.acumulado = 0;
    this.secuencia = 0;
    this.secuenciaEvento = 0;
    this.entregados = 0;
    this.ultimoPedidoClienteId = null;
    this.pedidosCliente = 0;
    this.pedidos = new Map();
    this.activos = new Set();
    this.pendientes = [];
    this.preparando = new Set();
    this.controlManual = new Set();
    this.desconectados = new Set();
    this.bus = new BusParticionado(N_PARTICIONES);
    this.procesador = new Procesador();
    this.bitacora = [];
    this.historial = { activos: [], entregados: [], ocupados: [], alertas: [], error: [], duplicados: [] };
    this.proximaMuestra = HORA_INICIO + 60;
    this.proximoPedidoEn = HORA_INICIO + 35 + this.rnd() * 55;

    this.comercios = RESTAURANTES.map((r) => aUnidades(r.lat, r.lon));
    this.repartidores = Array.from({ length: N_REPARTIDORES }, (_, i) => {
      const zona = i % ZONAS.length;
      const destinos = ZONAS[zona].destinos;
      const p = destinos[Math.floor(i / ZONAS.length) % destinos.length].punto;
      return {
        id: `R${String(i + 1).padStart(2, '0')}`,
        nombre: NOMBRES_REPARTIDORES[i % NOMBRES_REPARTIDORES.length],
        vehiculo: VEHICULOS[i % VEHICULOS.length],
        calificacion: Math.round((4.3 + this.rnd() * 0.7) * 10) / 10,
        entregasPrevias: 300 + Math.floor(this.rnd() * 1700),
        zona,
        x: p.x,
        y: p.y,
        pedidoId: null,
        ultimoGps: HORA_INICIO - Math.floor(this.rnd() * SEG_GPS),
        velBase: 5.5 + (i % 5) * 0.4,
        factor: 0.7 + this.rnd() * 0.6,
        xAnt: p.x,
        yAnt: p.y,
        tramo: null,
        entregas: [],
        ganancia: 0,
      };
    });
    for (let i = 0; i < 6; i++) this.crearPedidoSimulado();
  }

  reiniciar(): void {
    this.iniciar();
    this.notificar();
  }

  setCorriendo(v: boolean): void {
    this.corriendo = v;
    this.notificar();
  }

  setVelocidad(v: number): void {
    this.velocidad = v;
    this.notificar();
  }

  // ---- consultas ----
  repartidor(id: string): Repartidor | undefined {
    return this.repartidores.find((r) => r.id === id);
  }

  pedidoDe(r: Repartidor): Pedido | undefined {
    return r.pedidoId ? this.pedidos.get(r.pedidoId) : undefined;
  }

  ocupados(): number {
    return this.repartidores.filter((r) => r.pedidoId !== null).length;
  }

  /** Metros que le faltan al repartidor siguiendo las calles: hasta el comercio (si aún no recoge) y hasta el cliente. */
  rutaRestanteM(p: Pedido, r: Repartidor): number {
    const entrega = p.ruta?.total ?? dist(this.comercios[p.restauranteId], p.destino);
    const tramo = r.tramo ? r.tramo.ruta.total - r.tramo.recorrido : 0;
    let u = 0;
    if (p.fase === 'hacia_comercio') u = tramo + entrega;
    else if (p.fase === 'en_comercio') u = entrega;
    else if (p.fase === 'en_camino') u = tramo;
    return u * M_POR_U;
  }

  /** Posición para dibujar: interpola entre el paso anterior y el actual según el tiempo ya acumulado hacia el siguiente. */
  posicionVisual(r: Repartidor): Punto {
    const f = Math.max(0, Math.min(1, this.acumulado));
    return { x: r.xAnt + (r.x - r.xAnt) * f, y: r.yAnt + (r.y - r.yAnt) * f };
  }

  // ---- reloj ----
  /** Avanza `segundos` de tiempo simulado, en pasos fijos de 1 s. */
  avanzar(segundos: number): void {
    this.acumulado += segundos;
    while (this.acumulado >= 1) {
      this.acumulado -= 1;
      this.paso();
    }
  }

  private paso(): void {
    this.t += 1;
    if (this.t >= this.proximoPedidoEn) {
      this.crearPedidoSimulado();
      this.proximoPedidoEn = this.t + 35 + this.rnd() * 55;
    }
    this.asignarPendientes();
    for (const p of this.activos) {
      if (p.fase !== 'entregado' && this.t >= p.preparaEn && !this.preparando.has(p.id)) this.empezarPreparacion(p);
    }
    for (const r of this.repartidores) {
      r.xAnt = r.x;
      r.yAnt = r.y;
      if (this.rnd() < 1 / 60) r.factor = 0.7 + this.rnd() * 0.6; // el tráfico cambia la velocidad
      const p = this.pedidoDe(r);
      if (p) this.moverRepartidor(r, p);
      if (this.t - r.ultimoGps >= SEG_GPS) {
        r.ultimoGps = this.t;
        this.emitirGps(r, p);
      }
    }
    this.drenar();
    if (this.t >= this.proximaMuestra) {
      this.proximaMuestra += 60;
      this.muestrear();
    }
  }

  /** Quita de la memoria los pedidos entregados hace más de 1 h, salvo el último del cliente. */
  private podar(): void {
    const limite = this.t - 3600;
    const conservar = new Set<string>(this.ultimoPedidoClienteId ? [this.ultimoPedidoClienteId] : []);
    for (const [id, p] of this.pedidos) {
      if (p.entregadoEn !== null && p.entregadoEn < limite && !conservar.has(id)) {
        this.pedidos.delete(id);
        this.preparando.delete(id);
      }
    }
    this.procesador.podar(this.t, conservar);
  }

  private muestrear(): void {
    this.podar();
    const h = this.historial;
    const e = this.procesador.errorEtaMediana();
    const valores = [
      this.activos.size, this.entregados, this.ocupados(), this.procesador.alertasAbiertas().length,
      e ?? 0, this.procesador.duplicados,
    ];
    (['activos', 'entregados', 'ocupados', 'alertas', 'error', 'duplicados'] as const).forEach((k, i) => {
      h[k].push(valores[i]);
      if (h[k].length > 12) h[k].shift();
    });
  }

  // ---- pedidos ----
  private nuevoId(): string {
    return `P${String(++this.secuencia).padStart(4, '0')}`;
  }

  private registrarPedido(
    origen: Pedido['origen'], restauranteId: number, zonaDestino: number, destino: Punto, direccion: string,
    clienteNombre: string, lineas: LineaPedido[], propina: number, metodoPago: MetodoPago,
  ): Pedido {
    const rest = RESTAURANTES[restauranteId];
    const totales = calcularTotales(rest, lineas, propina, origen === 'App cliente' && this.pedidosCliente === 0);
    const id = this.nuevoId();
    const preparaEn = this.t + 45 + this.rnd() * 45;
    const pedido: Pedido = {
      id, origen, restauranteId, zonaDestino, direccion, destino, clienteNombre, lineas,
      subtotal: totales.subtotal, envio: totales.envio, servicio: totales.servicio, propina: totales.propina,
      total: totales.total, metodoPago, creadoEn: this.t, preparaEn, listoEn: preparaEn + 240 + this.rnd() * 300,
      fase: 'buscando', repartidorId: null, tramo: 0, ruta: rutaRecta(this.comercios[restauranteId], destino), rutaReal: false, pausa: null, entregadoEn: null,
    };
    if (this.rnd() < PROB_PAUSA || this.secuencia === 2) {
      pedido.pausa = { despues: 0.25 + this.rnd() * 0.4, duracion: 720 + this.rnd() * 360, inicio: null };
    }
    this.pedidos.set(id, pedido);
    this.activos.add(pedido);
    this.pendientes.push(pedido);
    this.emitir({
      tipo: 'estado', estado: 'creado', courier_id: COURIER_SISTEMA, order_id: id, zona: ZONAS[zonaDestino].nombre,
      destX: destino.x * M_POR_U, destY: destino.y * M_POR_U,
    });
    this.asignarPendientes();
    this.drenar();
    return pedido;
  }

  /** Pedido generado por el simulador (origen "Simulador"). */
  crearPedidoSimulado(): Pedido {
    const rest = RESTAURANTES[Math.floor(this.rnd() * RESTAURANTES.length)];
    const zona = this.rnd() < 0.6 ? rest.zona : Math.floor(this.rnd() * ZONAS.length);
    const platos = todosLosPlatos(rest);
    const lineas: LineaPedido[] = [];
    const n = 1 + Math.floor(this.rnd() * 3);
    for (let i = 0; i < n; i++) {
      const pl = platos[Math.floor(this.rnd() * platos.length)];
      const previa = lineas.find((l) => l.platoId === pl.id);
      if (previa) previa.cantidad++;
      else lineas.push({ platoId: pl.id, nombre: pl.nombre, cantidad: 1 + Math.floor(this.rnd() * 2), precio: pl.precio });
    }
    const propina = [0, 2000, 3000, 5000][Math.floor(this.rnd() * 4)];
    const cliente = NOMBRES_CLIENTES[Math.floor(this.rnd() * NOMBRES_CLIENTES.length)];
    const lugares = ZONAS[zona].destinos;
    const lugar = lugares[Math.floor(this.rnd() * lugares.length)];
    return this.registrarPedido('Simulador', rest.id, zona, lugar.punto, `${lugar.direccion}, ${ZONAS[zona].nombre}`,
      cliente, lineas, propina, 'tarjeta');
  }

  /**
   * Pedido creado desde la vista Cliente: queda registrado en el estado compartido, se asigna
   * de inmediato al repartidor libre más cercano (si hay uno) y aparece en Operaciones con
   * origen "App cliente" y en la vista del repartidor asignado.
   */
  crearPedidoCliente(d: DatosPedidoCliente): Pedido {
    const zona = ZONAS[d.zonaDestino];
    const p = this.registrarPedido('App cliente', d.restauranteId, d.zonaDestino, zona.casa, `${zona.direccion}, ${zona.nombre}`,
      'Laura', d.lineas.map((l) => ({ ...l })), d.propina, d.metodoPago);
    this.pedidosCliente++;
    this.ultimoPedidoClienteId = p.id;
    this.notificar();
    return p;
  }

  /** Asigna cada pedido sin repartidor al repartidor libre y conectado más cercano al comercio. */
  private asignarPendientes(): void {
    const restantes: Pedido[] = [];
    for (const p of this.pendientes) {
      const comercio = this.comercios[p.restauranteId];
      let mejor: Repartidor | null = null;
      let mejorD = Infinity;
      for (const r of this.repartidores) {
        if (r.pedidoId !== null || this.desconectados.has(r.id)) continue;
        const d = dist(r, comercio);
        if (d < mejorD) {
          mejorD = d;
          mejor = r;
        }
      }
      if (!mejor) {
        restantes.push(p);
        continue;
      }
      mejor.pedidoId = p.id;
      p.repartidorId = mejor.id;
      p.fase = 'hacia_comercio';
      this.iniciarTramo(mejor, comercio);
      this.pedirRutaEntrega(p);
      this.emitir({
        tipo: 'estado', estado: 'asignado', courier_id: mejor.id, order_id: p.id, zona: ZONAS[p.zonaDestino].nombre,
      });
    }
    this.pendientes = restantes;
  }

  private empezarPreparacion(p: Pedido): void {
    this.preparando.add(p.id);
    this.emitir({
      tipo: 'estado', estado: 'preparando', courier_id: p.repartidorId ?? COURIER_SISTEMA, order_id: p.id,
      zona: ZONAS[p.zonaDestino].nombre,
    });
  }

  // ---- movimiento ----
  /** Empieza un tramo hacia `destino`: línea recta ya, y la ruta por calles cuando llegue. */
  private iniciarTramo(r: Repartidor, destino: Punto, ruta?: Ruta, real = false): void {
    const id = ++this.secuenciaTramo;
    r.tramo = { id, ruta: ruta ?? rutaRecta({ x: r.x, y: r.y }, destino), recorrido: 0, destino, real };
    if (ruta) return;
    const gen = this.generacion;
    const origen = { x: r.x, y: r.y };
    this.pedirRuta(origen, destino, () => gen === this.generacion && r.tramo?.id === id, (nueva) => {
      if (!r.tramo) return;
      this.reemplazarRuta(r.tramo, nueva, r);
    }, this.prioridadRuta(r.pedidoId, 1), { rejillaOrigen: true });
  }

  /** El pedido del cliente se atiende antes que los del simulador en la cola de OSRM. */
  private prioridadRuta(pedidoId: string | null, normal: number): number {
    return pedidoId !== null && this.pedidos.get(pedidoId)?.origen === 'App cliente' ? 0 : normal;
  }

  /** Pide la ruta comercio → cliente apenas hay repartidor; sirve para dibujarla y para el segundo tramo. */
  private pedirRutaEntrega(p: Pedido): void {
    const gen = this.generacion;
    this.pedirRuta(this.comercios[p.restauranteId], p.destino, () => gen === this.generacion && p.fase !== 'entregado', (nueva) => {
      p.ruta = nueva;
      p.rutaReal = true;
      const r = p.repartidorId ? this.repartidor(p.repartidorId) : undefined;
      if (p.fase === 'en_camino' && r?.tramo && r.tramo.destino === p.destino) {
        this.reemplazarRuta(r.tramo, nueva, r);
      }
    }, this.prioridadRuta(p.id, 2));
  }

  /** Cambia la polilínea de un tramo en marcha conservando lo ya recorrido (la línea tenue no desaparece). */
  private reemplazarRuta(t: Tramo, nueva: Ruta, pos: Punto): void {
    t.previo = [...(t.previo ?? []), ...cortarRuta(t.ruta, 0, t.recorrido)];
    t.ruta = empalmar(nueva, pos);
    t.recorrido = 0;
    t.real = true;
  }

  private pedirRuta(a: Punto, b: Punto, vigente: () => boolean, alLlegar: (ruta: Ruta) => void, prioridad: number, opciones?: OpcionesRuta): void {
    if (!this.rutas) return;
    void this.rutas.pedir(a, b, vigente, prioridad, opciones).then((pts) => {
      if (!pts || pts.length < 2 || !vigente()) return;
      alLlegar(crearRuta(pts));
      this.notificar();
    }, () => undefined);
  }

  /** Avanza por la polilínea del tramo según la velocidad; devuelve true si ya llegó al final. */
  private avanzarRuta(r: Repartidor): boolean {
    const t = r.tramo;
    if (!t) return true;
    t.recorrido = Math.min(t.ruta.total, t.recorrido + (r.velBase * r.factor) / M_POR_U);
    const pos = puntoEn(t.ruta, t.recorrido);
    r.x = pos.x;
    r.y = pos.y;
    const llego = t.recorrido >= t.ruta.total;
    if (llego && !t.contado) {
      t.contado = true;
      const cliente = this.pedidos.get(r.pedidoId ?? '')?.origen === 'App cliente';
      this.cobertura.tramos++;
      if (t.real) this.cobertura.conRuta++;
      if (cliente) {
        this.cobertura.tramosCliente++;
        if (t.real) this.cobertura.conRutaCliente++;
      }
    }
    return llego;
  }

  private moverRepartidor(r: Repartidor, p: Pedido): void {
    const manual = this.controlManual.has(r.id);
    if (p.fase === 'hacia_comercio') {
      if (this.avanzarRuta(r)) p.fase = 'en_comercio';
    } else if (p.fase === 'en_comercio') {
      if (!manual && this.t >= p.listoEn) this.recoger(p, r);
    } else if (p.fase === 'en_camino') {
      const pa = p.pausa;
      if (pa) {
        const progreso = r.tramo && r.tramo.ruta.total > 0 ? r.tramo.recorrido / r.tramo.ruta.total : 1;
        if (pa.inicio === null && progreso >= pa.despues) pa.inicio = this.t;
        if (pa.inicio !== null && this.t < pa.inicio + pa.duracion) return; // pausa larga: se queda quieto
      }
      if (this.avanzarRuta(r) && !manual) this.entregar(p, r);
    }
  }

  private recoger(p: Pedido, r: Repartidor): void {
    if (!this.preparando.has(p.id)) {
      p.preparaEn = this.t;
      this.empezarPreparacion(p);
    }
    p.fase = 'en_camino';
    p.tramo = p.ruta?.total ?? dist(r, p.destino);
    this.iniciarTramo(r, p.destino, p.ruta ?? undefined, p.rutaReal);
    this.emitir({
      tipo: 'estado', estado: 'recogido', courier_id: r.id, order_id: p.id, zona: ZONAS[p.zonaDestino].nombre,
      destX: p.destino.x * M_POR_U, destY: p.destino.y * M_POR_U,
    });
  }

  private entregar(p: Pedido, r: Repartidor): void {
    p.fase = 'entregado';
    p.entregadoEn = this.t;
    this.emitir({
      tipo: 'estado', estado: 'entregado', courier_id: r.id, order_id: p.id, zona: ZONAS[p.zonaDestino].nombre,
    });
    r.pedidoId = null;
    r.entregas.push(p.id);
    r.ganancia += p.envio + p.propina;
    r.tramo = null;
    this.activos.delete(p);
    this.entregados++;
  }

  // ---- botones del repartidor (solo con control manual) ----
  puedeMarcarRecogido(r: Repartidor): boolean {
    const p = this.pedidoDe(r);
    return this.controlManual.has(r.id) && !!p && (p.fase === 'hacia_comercio' || p.fase === 'en_comercio');
  }

  puedeMarcarEntregado(r: Repartidor): boolean {
    const p = this.pedidoDe(r);
    return this.controlManual.has(r.id) && !!p && p.fase === 'en_camino';
  }

  marcarRecogido(courierId: string): boolean {
    const r = this.repartidor(courierId);
    if (!r || !this.puedeMarcarRecogido(r)) return false;
    const p = this.pedidoDe(r)!;
    const c = this.comercios[p.restauranteId];
    r.x = c.x;
    r.y = c.y;
    r.xAnt = c.x;
    r.yAnt = c.y;
    this.recoger(p, r);
    this.drenar();
    this.notificar();
    return true;
  }

  marcarEntregado(courierId: string): boolean {
    const r = this.repartidor(courierId);
    if (!r || !this.puedeMarcarEntregado(r)) return false;
    const p = this.pedidoDe(r)!;
    r.x = p.destino.x;
    r.y = p.destino.y;
    r.xAnt = p.destino.x;
    r.yAnt = p.destino.y;
    this.entregar(p, r);
    this.drenar();
    this.notificar();
    return true;
  }

  setControlManual(courierId: string, activo: boolean): void {
    if (activo) this.controlManual.add(courierId);
    else this.controlManual.delete(courierId);
    this.notificar();
  }

  setConectado(courierId: string, conectado: boolean): void {
    if (conectado) this.desconectados.delete(courierId);
    else this.desconectados.add(courierId);
    this.notificar();
  }

  resolverAlerta(id: number): void {
    this.procesador.resolverAlerta(id);
    this.notificar();
  }

  // ---- generador → bus → procesador ----
  private emitir(parcial: DistributivoSinId): void {
    const evento = { ...parcial, event_id: `ev-${(++this.secuenciaEvento).toString(36)}`, ts_event: this.t } as Evento;
    this.bus.publicar(evento);
    if (this.rnd() < PROB_DUPLICADO) this.bus.publicar(evento); // duplicado a propósito, mismo event_id
  }

  private emitirGps(r: Repartidor, p: Pedido | undefined): void {
    const estado: FaseGps = p && p.fase !== 'buscando' && p.fase !== 'entregado' ? p.fase : 'libre';
    this.emitir({
      tipo: 'gps', courier_id: r.id, order_id: p?.id ?? null, x: r.x * M_POR_U, y: r.y * M_POR_U, estado,
      // Con el pedido en camino, la app del repartidor sabe cuánto le falta por la ruta (polilínea), no en recta.
      ...(p?.fase === 'en_camino' && r.tramo ? { restante_m: Math.round((r.tramo.ruta.total - r.tramo.recorrido) * M_POR_U) } : {}),
    });
  }

  /** El procesador consume lo que hay en el bus y se anota el flujo para la consola. */
  private drenar(): void {
    for (const m of this.bus.consumir()) {
      const res = this.procesador.procesar(m.particion, m.evento);
      const e = m.evento;
      const hora = formatoHora(e.ts_event);
      let linea: string;
      if (res.duplicado) linea = `${hora}  p${m.particion}  duplicado descartado  ${e.event_id}`;
      else if (e.tipo === 'gps') linea = `${hora}  p${m.particion}  gps  ${e.courier_id} ${(e.x / 1000).toFixed(2)},${(e.y / 1000).toFixed(2)}`;
      else linea = `${hora}  p${m.particion}  pedido_${e.estado}  ${e.order_id}${e.courier_id !== COURIER_SISTEMA ? ' ' + e.courier_id : ''}`;
      this.anotar(linea);
      if (res.alerta) this.anotar(`${hora}  p${m.particion}  alerta_estancado  ${res.alerta.order_id} ${res.alerta.courier_id}`);
      this.alProcesar?.(e, m.particion, res.duplicado);
    }
  }

  private anotar(linea: string): void {
    this.bitacora.unshift(linea);
    if (this.bitacora.length > 40) this.bitacora.pop();
  }
}

type DistributivoSinId =
  | Omit<Extract<Evento, { tipo: 'gps' }>, 'event_id' | 'ts_event'>
  | Omit<Extract<Evento, { tipo: 'estado' }>, 'event_id' | 'ts_event'>;
