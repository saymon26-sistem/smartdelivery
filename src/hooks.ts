import { useCallback, useSyncExternalStore } from 'react';

/** true mientras se cumpla la media query (p. ej. '(max-width: 899px)'). */
export function useMediaQuery(consulta: string): boolean {
  const suscribir = useCallback(
    (fn: () => void) => {
      const mq = window.matchMedia(consulta);
      mq.addEventListener('change', fn);
      return () => mq.removeEventListener('change', fn);
    },
    [consulta],
  );
  const leer = () => typeof window !== 'undefined' && window.matchMedia(consulta).matches;
  return useSyncExternalStore(suscribir, leer, leer);
}

export const useEsMovil = () => useMediaQuery('(max-width: 899px)');
