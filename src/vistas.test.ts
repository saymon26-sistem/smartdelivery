import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { RESTAURANTES } from './simulacion/datos';
import { Simulacion } from './simulacion/motor';

/** Prueba de humo: cada pantalla se renderiza sin errores, en móvil y en escritorio. */
const entorno = { movil: false, hash: '' };

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.window = {
    location: { get hash() { return entorno.hash; } },
    localStorage: { getItem: () => null, setItem: () => undefined },
    matchMedia: (q: string) => ({
      matches: q.includes('max-width: 899px') ? entorno.movil : false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  };
  g.document = { documentElement: { dataset: {} } };
});
afterEach(() => {
  entorno.hash = '';
});

async function pintar(hash: string, sim: Simulacion, movil: boolean): Promise<string> {
  entorno.hash = hash;
  entorno.movil = movil;
  const { default: App } = await import('./App');
  return renderToString(createElement(App, { sim }));
}

describe('pantallas', () => {
  const sim = new Simulacion();
  const plato = RESTAURANTES[0].menu[0].platos[0];
  const propio = sim.crearPedidoCliente({
    restauranteId: 0, zonaDestino: 2, propina: 3000, metodoPago: 'tarjeta',
    lineas: [{ platoId: plato.id, nombre: plato.nombre, cantidad: 2, precio: plato.precio }],
  });
  sim.avanzar(5 * 60); // el pedido del cliente sigue en curso

  for (const movil of [true, false]) {
    const donde = movil ? 'móvil' : 'escritorio';
    it(`cliente: inicio, restaurante, carrito y seguimiento (${donde})`, async () => {
      expect(await pintar('#cliente', sim, movil)).toContain('Cerca de ti');
      expect(await pintar('#cliente/restaurante/3', sim, movil)).toContain('Corrientazo Doña Rosa');
      expect(await pintar('#cliente/carrito', sim, movil)).toContain('Tu carrito está vacío');
      const seg = await pintar(`#cliente/pedido/${propio.id}`, sim, movil);
      expect(seg).toContain('Arepas');
      expect(seg).toContain('Tu pedido');
      expect(await pintar('#cliente/pedido/P9999', sim, movil)).toContain('No encontramos el pedido');
    });
    it(`repartidor y operaciones (${donde})`, async () => {
      const rep = await pintar('#repartidor', sim, movil);
      expect(rep).toContain('Controlar yo este repartidor');
      const ops = await pintar('#operaciones', sim, movil);
      expect(ops).toContain(movil ? 'Activos' : 'Pedidos activos');
      expect(ops).toContain('Duplicados');
    });
  }

  it('la consola de escritorio muestra el origen del pedido del cliente', async () => {
    const ops = await pintar('#operaciones', sim, false);
    expect(ops).toContain('Eventos por partición');
    expect(ops).toContain(propio.id);
    expect(ops).toContain('App cliente');
  });
});
