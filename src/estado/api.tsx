import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { pedirPedidos, type EstadoApi } from '../api/pedidosApi';

const URL_API = (import.meta.env.VITE_API_URL ?? '').trim();
const CADA_MS = 15000;

const Contexto = createContext<EstadoApi>({ tipo: 'sin_configurar' });

/** Si hay VITE_API_URL, lee /pedidos cada 15 s. Si falla, la app sigue con datos sintéticos. */
export function ApiProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoApi>(URL_API ? { tipo: 'cargando' } : { tipo: 'sin_configurar' });

  useEffect(() => {
    if (!URL_API) return;
    let vivo = true;
    const cargar = () => {
      pedirPedidos(URL_API)
        .then((pedidos) => vivo && setEstado({ tipo: 'ok', pedidos }))
        .catch(() => vivo && setEstado({ tipo: 'error' }));
    };
    cargar();
    const intervalo = setInterval(cargar, CADA_MS);
    return () => {
      vivo = false;
      clearInterval(intervalo);
    };
  }, []);

  return <Contexto.Provider value={estado}>{children}</Contexto.Provider>;
}

export const useApi = (): EstadoApi => useContext(Contexto);
