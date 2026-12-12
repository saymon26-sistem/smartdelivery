import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { IcoDobleFlecha } from './Iconos';

interface Props {
  etiqueta: string;
  alConfirmar: () => void;
  deshabilitado?: boolean;
}

const PASO_TECLADO = 25; // cada flecha avanza 25 %; con Intro, Espacio o Fin se confirma de una vez

/**
 * Patrón de deslizar para confirmar (evita pulsar por error con la moto en movimiento).
 * Con el puntero se arrastra el pulgar hasta el final; con teclado: flechas, Intro, Espacio o Fin.
 */
export function Deslizar({ etiqueta, alConfirmar, deshabilitado = false }: Props) {
  const pista = useRef<HTMLDivElement>(null);
  const [progreso, setProgreso] = useState(0); // 0..1
  const [arrastrando, setArrastrando] = useState(false);

  const confirmar = () => {
    setProgreso(0);
    setArrastrando(false);
    alConfirmar();
  };

  const posicion = (e: PointerEvent<HTMLDivElement>) => {
    const caja = pista.current?.getBoundingClientRect();
    if (!caja) return 0;
    const pulgar = caja.height; // el pulgar es cuadrado: alto de la pista
    return Math.min(1, Math.max(0, (e.clientX - caja.left - pulgar / 2) / (caja.width - pulgar)));
  };

  const alBajar = (e: PointerEvent<HTMLDivElement>) => {
    if (deshabilitado) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setArrastrando(true);
    setProgreso(posicion(e));
  };
  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    if (arrastrando) setProgreso(posicion(e));
  };
  const alSoltar = (e: PointerEvent<HTMLDivElement>) => {
    if (!arrastrando) return;
    if (posicion(e) >= 0.9) confirmar();
    else {
      setProgreso(0);
      setArrastrando(false);
    }
  };

  const alTeclear = (e: KeyboardEvent<HTMLDivElement>) => {
    if (deshabilitado) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = progreso + PASO_TECLADO / 100;
      if (n >= 1) confirmar();
      else setProgreso(n);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      setProgreso(Math.max(0, progreso - PASO_TECLADO / 100));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setProgreso(0);
    } else if (e.key === 'End' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      confirmar();
    }
  };

  return (
    <div className={`deslizar${deshabilitado ? ' deslizar-off' : ''}`} ref={pista}>
      <span className="deslizar-texto" aria-hidden="true" style={{ opacity: 1 - progreso }}>{etiqueta}</span>
      <div
        className={`deslizar-pulgar${arrastrando ? ' arrastrando' : ''}`}
        role="slider"
        tabIndex={deshabilitado ? -1 : 0}
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progreso * 100)}
        aria-valuetext={deshabilitado ? 'No disponible' : 'Desliza a la derecha, o pulsa Intro, para confirmar'}
        aria-disabled={deshabilitado}
        style={{ left: `calc(${progreso} * (100% - var(--deslizar-alto)))` }}
        onPointerDown={alBajar}
        onPointerMove={alMover}
        onPointerUp={alSoltar}
        onPointerCancel={() => {
          setArrastrando(false);
          setProgreso(0);
        }}
        onKeyDown={alTeclear}
      >
        <IcoDobleFlecha tam={22} />
      </div>
    </div>
  );
}
