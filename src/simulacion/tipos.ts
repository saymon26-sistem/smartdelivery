import type { Ruta } from './rutas';

/** Posición en unidades del motor (1 unidad = 15 m) sobre el plano local de Bogotá: x al este, y al norte. */
export interface Punto {
  x: number;
  y: number;
}

/** Sitio real sobre una calle: dirección verosímil, coordenadas y su punto en el plano del motor. */
export interface Lugar {
  direccion: string;
  lat: number;
  lon: number;
  punto: Punto;
}

export interface Zona {
  nombre: string;
  /** Contorno suavizado de la zona, como pares [lat, lon]. */
  poligono: [number, number][];
  /** Dirección de entrega de ejemplo (la de `casa`). */
  direccion: string;
  casa: Punto;
  /** Destinos posibles de los pedidos en esta zona; `destinos[0]` es la `casa`. */
  destinos: Lugar[];
}

export interface Plato {
  id: number;
  nombre: string;
  descripcion: string;
  precio: number;
  popular: boolean;
}

export interface SeccionMenu {
  titulo: string;
  platos: Plato[];
}

export interface Restaurante {
  id: number;
  nombre: string;
  categoria: string;
  /** Categoría del carrusel del inicio. */
  carrusel: string;
  zona: number;
  direccion: string;
  lat: number;
  lon: number;
  minutos: [number, number];
  envio: number;
  calificacion: number;
  resenas: number;
  precioNivel: 1 | 2 | 3;
  menu: SeccionMenu[];
}

export type Vehiculo = 'Moto' | 'Bicicleta' | 'Carro';

export interface LineaPedido {
  platoId: number;
  nombre: string;
  cantidad: number;
  precio: number;
}

export type MetodoPago = 'tarjeta' | 'efectivo' | 'saldo';
export type OrigenPedido = 'App cliente' | 'Simulador';

/** Fase real del pedido dentro del simulador (la "verdad" que mueve al repartidor). */
export type FasePedido = 'buscando' | 'hacia_comercio' | 'en_comercio' | 'en_camino' | 'entregado';

export interface Pausa {
  /** Fracción del tramo recorrida cuando empieza la pausa. */
  despues: number;
  duracion: number;
  inicio: number | null;
}

export interface Pedido {
  id: string;
  origen: OrigenPedido;
  restauranteId: number;
  zonaDestino: number;
  direccion: string;
  destino: Punto;
  clienteNombre: string;
  lineas: LineaPedido[];
  subtotal: number;
  envio: number;
  servicio: number;
  propina: number;
  total: number;
  metodoPago: MetodoPago;
  creadoEn: number;
  preparaEn: number;
  listoEn: number;
  fase: FasePedido;
  repartidorId: string | null;
  /** Largo del tramo comercio → cliente, para decidir cuándo empieza la pausa. */
  tramo: number;
  /** Ruta por calles comercio → cliente (empieza en línea recta y se reemplaza cuando llega la de OSRM). */
  ruta: Ruta | null;
  /** true cuando `ruta` ya es la de OSRM. */
  rutaReal: boolean;
  pausa: Pausa | null;
  entregadoEn: number | null;
}

/** Tramo en curso de un repartidor: polilínea y distancia ya recorrida sobre ella. */
export interface Tramo {
  id: number;
  ruta: Ruta;
  recorrido: number;
  destino: Punto;
  /** Lo ya recorrido antes de cambiar la polilínea provisional por la ruta por calles (para dibujarlo). */
  previo?: Punto[];
  /** true si la polilínea ya es la ruta por calles (no la línea recta provisional). */
  real: boolean;
  /** Para la medición de cobertura: ya se contó al terminar el tramo. */
  contado?: boolean;
}

export interface Repartidor {
  id: string;
  nombre: string;
  vehiculo: Vehiculo;
  calificacion: number;
  entregasPrevias: number;
  zona: number;
  x: number;
  y: number;
  pedidoId: string | null;
  ultimoGps: number;
  /** Velocidad base en m/s y factor que varía con el tráfico. */
  velBase: number;
  factor: number;
  /** Posición en el paso anterior (el mapa interpola entre esta y la actual). */
  xAnt: number;
  yAnt: number;
  /** Tramo que recorre ahora (al comercio o al cliente); null si está libre. */
  tramo: Tramo | null;
  entregas: string[];
  ganancia: number;
}

// ---- Eventos del flujo (generador → bus → procesador) ----

export type FaseGps = 'libre' | 'hacia_comercio' | 'en_comercio' | 'en_camino';
export type EstadoEvento = 'creado' | 'preparando' | 'asignado' | 'recogido' | 'entregado';

interface EventoBase {
  event_id: string;
  courier_id: string;
  order_id: string | null;
  /** Segundos desde las 00:00 del día simulado. */
  ts_event: number;
}

export interface EventoGps extends EventoBase {
  tipo: 'gps';
  /** Posición en metros sobre el plano local. */
  x: number;
  y: number;
  estado: FaseGps;
  /** Metros que faltan al destino por la ruta por calles, como los conocería la app del repartidor (opcional). */
  restante_m?: number;
}

export interface EventoEstado extends EventoBase {
  tipo: 'estado';
  estado: EstadoEvento;
  zona: string;
  /** Destino en metros (solo en "creado" y "recogido"). */
  destX?: number;
  destY?: number;
}

export type Evento = EventoGps | EventoEstado;
