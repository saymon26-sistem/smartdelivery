import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Simulacion } from '../simulacion/motor';
import { RutasOsrm } from '../simulacion/rutas';

const Contexto = createContext<Simulacion | null>(null);

/** Crea el único simulador compartido por las tres vistas y lo mueve con el reloj del navegador (`sim` solo se pasa en pruebas). */
export function SimProvider({ children, sim: simExterno }: { children: ReactNode; sim?: Simulacion }) {
  // En el navegador las rutas salen de OSRM (con cola, caché y respaldo en línea recta); en pruebas no hay red.
  const [{ sim, osrm }] = useState(() => {
    if (simExterno) return { sim: simExterno, osrm: null };
    const osrm = typeof window !== 'undefined' ? new RutasOsrm() : null;
    return { sim: new Simulacion(osrm), osrm };
  });

  // detener() solo en el desmontaje real: StrictMode (desarrollo) desmonta y vuelve a montar de inmediato, y eso no debe vaciar la cola.
  const cierre = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(cierre.current);
    return () => {
      cierre.current = setTimeout(() => osrm?.detener(), 0);
    };
  }, [osrm]);

  useEffect(() => {
    let ultimo = performance.now();
    let sinNotificar = 0;
    let cuadro = 0;
    const bucle = (ahora: number) => {
      const dt = Math.min(0.1, (ahora - ultimo) / 1000);
      ultimo = ahora;
      if (sim.corriendo) {
        sim.avanzar(dt * sim.velocidad);
        sinNotificar += dt;
        if (sinNotificar >= 0.1) {
          sinNotificar = 0;
          sim.notificar();
        }
      }
      cuadro = requestAnimationFrame(bucle);
    };
    cuadro = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(cuadro);
  }, [sim]);

  return <Contexto.Provider value={sim}>{children}</Contexto.Provider>;
}

/** Devuelve el simulador y vuelve a renderizar el componente cuando cambia su estado. */
export function useSim(): Simulacion {
  const sim = useContext(Contexto);
  if (!sim) throw new Error('useSim debe usarse dentro de SimProvider');
  useSyncExternalStore(sim.suscribir, sim.obtenerVersion, sim.obtenerVersion);
  return sim;
}
