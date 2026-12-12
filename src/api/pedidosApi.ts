/** Cliente de la API de pedidos del contenedor (opcional, solo si existe VITE_API_URL). */
export type EstadoPedidoApi = 'recibido' | 'preparando' | 'en_camino' | 'entregado';

export interface PedidoApi {
  id: string;
  restaurante: string;
  total_cop: number;
  estado: EstadoPedidoApi;
}

export type EstadoApi =
  | { tipo: 'sin_configurar' }
  | { tipo: 'cargando' }
  | { tipo: 'ok'; pedidos: PedidoApi[] }
  | { tipo: 'error' };

const ESTADOS: EstadoPedidoApi[] = ['recibido', 'preparando', 'en_camino', 'entregado'];

export const ETIQUETA_ESTADO_API: Record<EstadoPedidoApi, string> = {
  recibido: 'Recibido',
  preparando: 'Preparando',
  en_camino: 'En camino',
  entregado: 'Entregado',
};

/** Acepta solo filas con la forma esperada; lanza si la respuesta no es una lista. */
export function validarPedidos(datos: unknown): PedidoApi[] {
  if (!Array.isArray(datos)) throw new Error('La API no devolvió una lista');
  const salida: PedidoApi[] = [];
  for (const f of datos) {
    if (typeof f !== 'object' || f === null) continue;
    const o = f as Record<string, unknown>;
    // La API del contenedor devuelve id numérico; se acepta número o texto.
    if (
      (typeof o.id === 'string' || typeof o.id === 'number') && typeof o.restaurante === 'string' && typeof o.total_cop === 'number' &&
      typeof o.estado === 'string' && (ESTADOS as string[]).includes(o.estado)
    ) {
      salida.push({ id: String(o.id), restaurante: o.restaurante, total_cop: o.total_cop, estado: o.estado as EstadoPedidoApi });
    }
  }
  return salida;
}

/** GET {base}/pedidos con tiempo límite. Lanza si falla, si tarda o si el formato no sirve. */
export async function pedirPedidos(
  base: string,
  tiempoMs = 3000,
  fetchFn: typeof fetch = (...a) => fetch(...a),
): Promise<PedidoApi[]> {
  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), tiempoMs);
  try {
    const resp = await fetchFn(`${base.replace(/\/+$/, '')}/pedidos`, { signal: control.signal });
    if (!resp.ok) throw new Error(`La API respondió ${resp.status}`);
    return validarPedidos(await resp.json());
  } finally {
    clearTimeout(reloj);
  }
}
