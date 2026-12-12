import { crc32 } from './crc32';
import type { Evento } from './tipos';

export const N_PARTICIONES = 6;

/** Partición = crc32(clave) % n, igual que `zlib.crc32(clave) % n` en bus.py. */
export function particionDe(clave: string, n: number = N_PARTICIONES): number {
  return crc32(clave) % n;
}

export interface MensajeBus {
  secuencia: number;
  particion: number;
  evento: Evento;
}

/**
 * Bus en memoria con 6 particiones y clave courier_id (como RegistroParticionado de bus.py).
 * Los eventos de un mismo repartidor caen siempre en la misma partición y se consumen en
 * el orden en que se publicaron. Aquí se guarda solo lo pendiente de consumir.
 */
export class BusParticionado {
  readonly n: number;
  /** Cuántos mensajes (con duplicados) ha recibido cada partición. */
  readonly contadores: number[];
  private secuencia = 0;
  private pendientes: MensajeBus[] = [];

  constructor(particiones: number = N_PARTICIONES) {
    this.n = particiones;
    this.contadores = Array<number>(particiones).fill(0);
  }

  publicar(evento: Evento): number {
    const particion = particionDe(evento.courier_id, this.n);
    this.secuencia++;
    this.contadores[particion]++;
    this.pendientes.push({ secuencia: this.secuencia, particion, evento });
    return particion;
  }

  /** Entrega y vacía lo pendiente, en orden de publicación. */
  consumir(): MensajeBus[] {
    const lote = this.pendientes;
    this.pendientes = [];
    return lote;
  }

  get total(): number {
    return this.secuencia;
  }
}
