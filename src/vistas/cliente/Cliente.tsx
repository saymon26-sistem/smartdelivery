import type { Ruta } from '../../router';
import { Carrito } from './Carrito';
import { Inicio } from './Inicio';
import { Restaurante } from './Restaurante';
import { Seguimiento } from './Seguimiento';

/** Subrutas del cliente: #cliente, #cliente/restaurante/3, #cliente/carrito, #cliente/pedido/P0012. */
export function Cliente({ ruta }: { ruta: Ruta }) {
  const [pantalla, parametro] = ruta.partes;
  if (pantalla === 'restaurante') return <Restaurante id={Number(parametro)} />;
  if (pantalla === 'carrito') return <Carrito />;
  if (pantalla === 'pedido' && parametro) return <Seguimiento id={parametro} />;
  return <Inicio />;
}
