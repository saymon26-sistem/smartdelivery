import { describe, expect, it } from 'vitest';
import { BusParticionado, particionDe } from './bus';
import { crc32 } from './crc32';
import type { Evento } from './tipos';

describe('bus de 6 particiones', () => {
  it('la partición crc32 % 6 coincide con zlib.crc32 de Python', () => {
    // Valores calculados con: [zlib.crc32(f'R{i:02d}'.encode()) % 6 for i in range(1, 7)]
    expect([1, 2, 3, 4, 5, 6].map((i) => particionDe(`R${String(i).padStart(2, '0')}`))).toEqual([5, 5, 3, 0, 0, 0]);
    expect(crc32('R07')).toBe(4152537136);
    expect(particionDe('SISTEMA')).toBe(1);
  });

  it('los eventos de un mismo repartidor caen siempre en la misma partición y en orden', () => {
    const bus = new BusParticionado();
    const ev = (id: string, courier: string): Evento => ({
      tipo: 'gps', event_id: id, courier_id: courier, order_id: null, ts_event: 1, x: 0, y: 0, estado: 'libre',
    });
    const p1 = bus.publicar(ev('a', 'R03'));
    bus.publicar(ev('b', 'R01'));
    const p3 = bus.publicar(ev('c', 'R03'));
    expect(p1).toBe(p3);
    const lote = bus.consumir();
    expect(lote.filter((m) => m.evento.courier_id === 'R03').map((m) => m.evento.event_id)).toEqual(['a', 'c']);
    expect(bus.contadores.reduce((a, b) => a + b, 0)).toBe(3);
    expect(bus.consumir()).toEqual([]);
  });
});
