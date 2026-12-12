import { useCallback, useEffect, useState } from 'react';

export type Tema = 'claro' | 'oscuro';
const CLAVE = 'smartdelivery-tema';

function leerGuardado(): Tema | null {
  try {
    const v = window.localStorage.getItem(CLAVE);
    return v === 'claro' || v === 'oscuro' ? v : null;
  } catch {
    return null;
  }
}

const sistemaOscuro = () => window.matchMedia('(prefers-color-scheme: dark)');

function aplicar(t: Tema): void {
  document.documentElement.dataset.tema = t;
}

/** Tema inicial: el guardado por el usuario o, si no hay, el del sistema (prefers-color-scheme). */
export function iniciarTema(): Tema {
  const t = leerGuardado() ?? (sistemaOscuro().matches ? 'oscuro' : 'claro');
  aplicar(t);
  return t;
}

export function useTema(): { tema: Tema; alternar: () => void } {
  const [tema, setTema] = useState<Tema>(() => iniciarTema());

  // Mientras el usuario no haya elegido, se sigue al sistema.
  useEffect(() => {
    const mq = sistemaOscuro();
    const alCambiar = () => {
      if (leerGuardado() === null) {
        const t: Tema = mq.matches ? 'oscuro' : 'claro';
        aplicar(t);
        setTema(t);
      }
    };
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);

  const alternar = useCallback(() => {
    const nuevo: Tema = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
    try {
      window.localStorage.setItem(CLAVE, nuevo);
    } catch {
      /* sin almacenamiento: el cambio vale solo para esta sesión */
    }
    aplicar(nuevo);
    setTema(nuevo);
  }, []);

  return { tema, alternar };
}
