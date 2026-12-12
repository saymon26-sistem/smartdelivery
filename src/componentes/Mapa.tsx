import { Component, lazy, Suspense, type ErrorInfo, type ReactNode } from 'react';
import type { Simulacion } from '../simulacion/motor';
import type { Pedido, Repartidor } from '../simulacion/tipos';

export type ModoMapa = 'flota' | 'pedido' | 'repartidor';

export interface PropsMapa {
  sim: Simulacion;
  modo: ModoMapa;
  /** Pedido destacado: se dibuja su ruta (recorrida tenue, por recorrer sólida, tramo al cliente punteado). */
  pedido?: Pedido | null;
  /** Índice de zona a encuadrar (solo modo flota). */
  zonaFoco?: number | null;
  /** Repartidor a mostrar cuando no hay pedido (se encuadra su zona). */
  repartidor?: Repartidor | null;
  alSeleccionarRepartidor?: (r: Repartidor) => void;
  /** Texto accesible; si no se da, se genera un resumen. */
  descripcion?: string;
}

// MapLibre va en un chunk aparte: la app carga sin él y el mapa aparece cuando termina de bajar.
const MapaVivo = lazy(() => import('./MapaVivo'));

class LimiteError extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };
  static getDerivedStateFromError() {
    return { fallo: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn('El mapa falló y se ocultó para no tumbar la vista:', error.message, info.componentStack);
  }
  render() {
    if (this.state.fallo) {
      return (
        <div className="mapa-vivo mapa-error" role="status">
          <p>No se pudo mostrar el mapa en este dispositivo. El resto de la pantalla sigue funcionando.</p>
          <button type="button" className="btn peque" onClick={() => this.setState({ fallo: false })}>Reintentar</button>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Mapa real de Bogotá (MapLibre + OpenFreeMap) con las zonas, repartidores, comercios y rutas de la simulación. */
export function Mapa(props: PropsMapa) {
  return (
    <LimiteError>
      <Suspense fallback={<div className="mapa-vivo mapa-cargando" role="status">Cargando mapa…</div>}>
        <MapaVivo {...props} />
      </Suspense>
    </LimiteError>
  );
}
