import { RESTAURANTES } from '../../simulacion/datos';
import { formatoHora, minutosEta } from '../../simulacion/formato';
import type { Simulacion } from '../../simulacion/motor';
import type { Pedido } from '../../simulacion/tipos';

export interface Llegada {
  /** Minutos que faltan según el ETA del procesador; null mientras aún no va en camino. */
  minutos: number | null;
  /** Texto para mostrar en grande: "18 min" o el rango del restaurante ("25–35 min"). */
  texto: string;
  hora: string;
}

/**
 * Cuando el pedido va en camino, el ETA lo calcula el procesador (distancia restante ÷ velocidad
 * reciente). Antes de eso se muestra el rango del restaurante, porque todavía no hay trayecto.
 */
export function estimarLlegada(sim: Simulacion, p: Pedido): Llegada {
  const seg = sim.procesador.etaRestante(p.id, sim.t);
  if (seg !== null) {
    return { minutos: minutosEta(seg), texto: `${minutosEta(seg)} min`, hora: formatoHora(sim.t + seg) };
  }
  const [a, b] = RESTAURANTES[p.restauranteId].minutos;
  const hora = Math.max(p.creadoEn + ((a + b) / 2) * 60, sim.t + 120);
  return { minutos: null, texto: `${a}–${b} min`, hora: formatoHora(hora) };
}

/** Frase corta del estado para la cinta "pedido activo". */
export function fraseEstado(sim: Simulacion, p: Pedido): string {
  const rep = p.repartidorId ? sim.repartidor(p.repartidorId) : undefined;
  const nombre = rep?.nombre ?? 'Tu repartidor';
  if (p.fase === 'entregado') return 'Pedido entregado';
  if (p.fase === 'buscando') return 'Buscando repartidor';
  if (p.fase === 'en_camino') return `${nombre} va en camino`;
  if (p.fase === 'en_comercio') return 'Preparando tu pedido';
  return `${nombre} va por tu pedido`;
}
