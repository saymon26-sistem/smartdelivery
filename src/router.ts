import { useMemo, useSyncExternalStore } from 'react';

export type Vista = 'cliente' | 'repartidor' | 'operaciones';

export interface Ruta {
  vista: Vista;
  /** Partes después de la vista: #cliente/restaurante/3 → ['restaurante', '3']. */
  partes: string[];
}

const VISTAS: Vista[] = ['cliente', 'repartidor', 'operaciones'];

export function parsearHash(hash: string): Ruta {
  const limpio = hash.replace(/^#\/?/, '');
  const [primera, ...resto] = limpio.split('/').filter(Boolean);
  const vista = (VISTAS as string[]).includes(primera) ? (primera as Vista) : 'cliente';
  return { vista, partes: (VISTAS as string[]).includes(primera) ? resto : [] };
}

function suscribir(fn: () => void): () => void {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}

const leerHash = () => (typeof window === 'undefined' ? '' : window.location.hash);

/** Router propio: la ruta sale del hash de la URL. */
export function useRuta(): Ruta {
  const hash = useSyncExternalStore(suscribir, leerHash, leerHash);
  return useMemo(() => parsearHash(hash), [hash]);
}

export const enlaces = {
  inicio: '#cliente',
  restaurante: (id: number) => `#cliente/restaurante/${id}`,
  carrito: '#cliente/carrito',
  pedido: (id: string) => `#cliente/pedido/${id}`,
  repartidor: '#repartidor',
  operaciones: '#operaciones',
};

export function ir(hash: string): void {
  window.location.hash = hash;
}
