import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { RESTAURANTES, buscarPlato } from '../simulacion/datos';
import type { LineaPedido } from '../simulacion/tipos';

export type OrdenInicio = 'recomendados' | 'rapidos' | 'calificacion' | 'envio';

export interface FiltrosInicio {
  texto: string;
  carrusel: string | null;
  orden: OrdenInicio;
  tiempoMax: number | null;
  precios: number[];
  envioGratis: boolean;
  calif45: boolean;
}

export const FILTROS_INICIALES: FiltrosInicio = {
  texto: '', carrusel: null, orden: 'recomendados', tiempoMax: null, precios: [], envioGratis: false, calif45: false,
};

interface Ui {
  restauranteCarrito: number | null;
  cantidades: Record<number, number>;
  lineas: LineaPedido[];
  totalUnidades: number;
  agregar: (restauranteId: number, platoId: number) => void;
  quitar: (platoId: number) => void;
  vaciar: () => void;
  aviso: string | null;
  zonaEntrega: number;
  setZonaEntrega: (z: number) => void;
  favoritos: number[];
  alternarFavorito: (id: number) => void;
  filtros: FiltrosInicio;
  setFiltros: (f: Partial<FiltrosInicio>) => void;
  repartidorSel: string | null;
  setRepartidorSel: (id: string | null) => void;
}

const Contexto = createContext<Ui | null>(null);

/** Estado de la interfaz que debe sobrevivir al cambiar de pantalla (carrito, filtros, selección). */
export function UiProvider({ children }: { children: ReactNode }) {
  const [restauranteCarrito, setRestauranteCarrito] = useState<number | null>(null);
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [zonaEntrega, setZonaEntrega] = useState(2); // Chapinero, como en los bocetos
  const [favoritos, setFavoritos] = useState<number[]>([]);
  const [filtros, setFiltrosEstado] = useState<FiltrosInicio>(FILTROS_INICIALES);
  const [repartidorSel, setRepartidorSel] = useState<string | null>(null);

  const agregar = useCallback(
    (restauranteId: number, platoId: number) => {
      if (restauranteCarrito !== null && restauranteCarrito !== restauranteId && Object.keys(cantidades).length > 0) {
        // El carrito es de un solo restaurante: se empieza uno nuevo y se avisa.
        setAviso(`Vaciamos tu carrito de ${RESTAURANTES[restauranteCarrito].nombre} para empezar uno nuevo.`);
        setCantidades({ [platoId]: 1 });
      } else {
        setAviso(null);
        setCantidades((c) => ({ ...c, [platoId]: (c[platoId] ?? 0) + 1 }));
      }
      setRestauranteCarrito(restauranteId);
    },
    [restauranteCarrito, cantidades],
  );

  const quitar = useCallback((platoId: number) => {
    setAviso(null);
    setCantidades((c) => {
      const n = (c[platoId] ?? 0) - 1;
      const { [platoId]: _quitado, ...resto } = c;
      return n > 0 ? { ...resto, [platoId]: n } : resto;
    });
  }, []);

  const vaciar = useCallback(() => {
    setCantidades({});
    setRestauranteCarrito(null);
    setAviso(null);
  }, []);

  const lineas = useMemo<LineaPedido[]>(() => {
    if (restauranteCarrito === null) return [];
    return Object.entries(cantidades).flatMap(([id, cantidad]) => {
      const plato = buscarPlato(restauranteCarrito, Number(id));
      return plato ? [{ platoId: plato.id, nombre: plato.nombre, cantidad, precio: plato.precio }] : [];
    });
  }, [cantidades, restauranteCarrito]);

  const valor: Ui = {
    restauranteCarrito: lineas.length ? restauranteCarrito : null,
    cantidades,
    lineas,
    totalUnidades: lineas.reduce((s, l) => s + l.cantidad, 0),
    agregar,
    quitar,
    vaciar,
    aviso,
    zonaEntrega,
    setZonaEntrega,
    favoritos,
    alternarFavorito: (id) => setFavoritos((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
    filtros,
    setFiltros: (f) => setFiltrosEstado((a) => ({ ...a, ...f })),
    repartidorSel,
    setRepartidorSel,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useUi(): Ui {
  const u = useContext(Contexto);
  if (!u) throw new Error('useUi debe usarse dentro de UiProvider');
  return u;
}
