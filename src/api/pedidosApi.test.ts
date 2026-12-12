import { describe, expect, it } from 'vitest';
import { pedirPedidos, validarPedidos } from './pedidosApi';

const respuesta = (cuerpo: unknown, ok = true): Response =>
  ({ ok, status: ok ? 200 : 500, json: async () => cuerpo }) as unknown as Response;

describe('API de pedidos', () => {
  it('valida la forma de las filas y descarta las raras', () => {
    const filas = validarPedidos([
      { id: 'P1', restaurante: 'Arepas La 80', total_cop: 20000, estado: 'en_camino' },
      { id: 7, restaurante: 'Pizza Norte', total_cop: 30500, estado: 'recibido' }, // la API real manda id numérico
      { id: 'P2', restaurante: 'X', total_cop: '1', estado: 'en_camino' },
      { id: 'P3', restaurante: 'X', total_cop: 1, estado: 'volando' },
    ]);
    expect(filas.map((f) => f.id)).toEqual(['P1', '7']);
    expect(() => validarPedidos({})).toThrow();
  });

  it('pide {base}/pedidos', async () => {
    let url = '';
    const filas = await pedirPedidos('http://api.test/', 3000, (async (u: string) => {
      url = u;
      return respuesta([{ id: 'P1', restaurante: 'A', total_cop: 1, estado: 'recibido' }]);
    }) as unknown as typeof fetch);
    expect(url).toBe('http://api.test/pedidos');
    expect(filas).toHaveLength(1);
  });

  it('falla si la API responde con error o no responde (la app usa datos sintéticos)', async () => {
    await expect(pedirPedidos('http://api.test', 3000, (async () => respuesta([], false)) as unknown as typeof fetch)).rejects.toThrow();
    await expect(pedirPedidos('http://api.test', 3000, (async () => { throw new TypeError('red'); }) as unknown as typeof fetch)).rejects.toThrow();
  });

  it('corta la espera con el tiempo límite', async () => {
    const colgada = ((_u: string, init?: RequestInit) =>
      new Promise((_res, rej) => {
        init?.signal?.addEventListener('abort', () => rej(new Error('abortado')));
      })) as unknown as typeof fetch;
    await expect(pedirPedidos('http://api.test', 30, colgada)).rejects.toThrow('abortado');
  });
});
