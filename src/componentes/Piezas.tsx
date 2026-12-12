import type { ReactNode } from 'react';
import type { Restaurante } from '../simulacion/tipos';
import type { Hito } from '../simulacion/procesador';
import { formatoHora, formatoKm } from '../simulacion/formato';
import { IcoCategoria, IcoMas, IcoMenos } from './Iconos';

/** 12 degradados cálidos y verdes de la paleta (terracota, mandarina, café, mostaza, hoja, vino...), todos con ≥ 4,5:1 contra el ícono blanco. */
const PORTADAS: [string, string][] = [
  ['#9a3412', '#c2410c'], ['#b45309', '#c2560a'], ['#3f2a22', '#6b4a3a'], ['#854d0e', '#a16207'],
  ['#166534', '#2f7d32'], ['#7f1d1d', '#a12a3a'], ['#92400e', '#b45f12'], ['#3f6212', '#5a7d1a'],
  ['#7c2d12', '#a0522d'], ['#14532d', '#15803d'], ['#991b1b', '#b9412a'], ['#44281f', '#7a4a2b'],
];

/** Imagen de relleno propia (degradado + ícono de la categoría): no usamos fotos de terceros. */
export function Portada({ rest, className = '', icono = 44, children }: { rest: Restaurante; className?: string; icono?: number; children?: ReactNode }) {
  const [c1, c2] = PORTADAS[rest.id % PORTADAS.length];
  return (
    <div
      className={`portada ${className}`}
      style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
    >
      <span className="portada-ico"><IcoCategoria nombre={rest.carrusel} tam={icono} /></span>
      {children}
    </div>
  );
}

/** "+" que se vuelve contador al agregar. */
export function ControlCantidad({ cantidad, nombre, alMas, alMenos }: { cantidad: number; nombre: string; alMas: () => void; alMenos: () => void }) {
  if (cantidad <= 0) {
    return (
      <button type="button" className="mas" onClick={alMas} aria-label={`Agregar ${nombre}`}>
        <IcoMas tam={20} />
      </button>
    );
  }
  return (
    <div className="contador" role="group" aria-label={`Cantidad de ${nombre}`}>
      <button type="button" onClick={alMenos} aria-label={`Quitar una unidad de ${nombre}`}><IcoMenos tam={18} /></button>
      <span aria-live="polite">{cantidad}</span>
      <button type="button" onClick={alMas} aria-label={`Agregar otra unidad de ${nombre}`}><IcoMas tam={18} /></button>
    </div>
  );
}

export function Interruptor({ activo, alCambiar, etiqueta, id }: { activo: boolean; alCambiar: (v: boolean) => void; etiqueta: string; id?: string }) {
  return (
    <button id={id} type="button" role="switch" aria-checked={activo} aria-label={etiqueta} className="interruptor" onClick={() => alCambiar(!activo)}>
      <span className="interruptor-bola" />
    </button>
  );
}

export const ETAPAS: { clave: Hito; titulo: string }[] = [
  { clave: 'confirmado', titulo: 'Confirmado' },
  { clave: 'preparando', titulo: 'Preparando' },
  { clave: 'recogido', titulo: 'Recogido' },
  { clave: 'en_camino', titulo: 'En camino' },
  { clave: 'entregado', titulo: 'Entregado' },
];

/** Última etapa alcanzada según los hitos que registró el procesador. */
export function etapaActual(hitos: Partial<Record<Hito, number>>): number {
  let actual = 0;
  ETAPAS.forEach((e, i) => {
    if (hitos[e.clave] !== undefined) actual = i;
  });
  return actual;
}

/** Barra de progreso y línea de tiempo con la hora de cada estado. */
export function LineaTiempo({ hitos, distanciaM }: { hitos: Partial<Record<Hito, number>>; distanciaM: number | null }) {
  const actual = etapaActual(hitos);
  const entregado = hitos.entregado !== undefined;
  return (
    <>
      <div className="pasos" aria-hidden="true">
        {ETAPAS.map((e, i) => <i key={e.clave} className={i <= actual ? 'on' : ''} />)}
      </div>
      <ol className="tl">
        {ETAPAS.map((e, i) => {
          const estado = entregado || i < actual ? 'hecho' : i === actual ? 'ahora' : 'pend';
          const hora = hitos[e.clave];
          return (
            <li key={e.clave} className={estado} aria-current={estado === 'ahora' && !entregado ? 'step' : undefined}>
              <span>
                {e.titulo}
                {e.clave === 'en_camino' && estado === 'ahora' && distanciaM !== null ? ` · a ${formatoKm(distanciaM)}` : ''}
              </span>
              <span className="peq">{hora !== undefined ? formatoHora(hora) : '–'}</span>
            </li>
          );
        })}
      </ol>
    </>
  );
}
