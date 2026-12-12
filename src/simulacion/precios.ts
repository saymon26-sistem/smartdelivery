import type { LineaPedido, Restaurante } from './tipos';

export const TARIFA_SERVICIO = 1500;
export const MINIMO_ENVIO_GRATIS = 20000;

export interface Totales {
  subtotal: number;
  envio: number;
  servicio: number;
  propina: number;
  total: number;
  /** El envío salió gratis por ser el primer pedido. */
  envioGratisPrimerPedido: boolean;
}

/** Envío gratis en el primer pedido desde $20.000; si no, el costo del restaurante. */
export function calcularTotales(
  rest: Restaurante,
  lineas: LineaPedido[],
  propina: number,
  esPrimerPedido: boolean,
): Totales {
  const subtotal = lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);
  const gratis = esPrimerPedido && subtotal >= MINIMO_ENVIO_GRATIS && rest.envio > 0;
  const envio = gratis ? 0 : rest.envio;
  const servicio = subtotal > 0 ? TARIFA_SERVICIO : 0;
  return {
    subtotal,
    envio: subtotal > 0 ? envio : 0,
    servicio,
    propina,
    total: subtotal > 0 ? subtotal + envio + servicio + propina : 0,
    envioGratisPrimerPedido: gratis,
  };
}
