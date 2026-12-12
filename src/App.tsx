import { useEffect, useRef, useState } from 'react';
import { IcoAjustes, IcoCasa, IcoLuna, IcoPausa, IcoPlay, IcoPulso, IcoSol, IcoCubiertos, Logo } from './componentes/Iconos';
import { ApiProvider } from './estado/api';
import { SimProvider, useSim } from './estado/sim';
import { UiProvider } from './estado/ui';
import { enlaces, useRuta, type Vista } from './router';
import { useTema } from './tema';
import { formatoHora } from './simulacion/formato';
import type { Simulacion } from './simulacion/motor';
import { Cliente } from './vistas/cliente/Cliente';
import { Operaciones } from './vistas/Operaciones';
import { Repartidor } from './vistas/Repartidor';

const VELOCIDADES = [1, 10, 30, 60];

const PESTANAS: { vista: Vista; titulo: string; href: string; icono: typeof IcoCasa }[] = [
  { vista: 'cliente', titulo: 'Cliente', href: enlaces.inicio, icono: IcoCubiertos },
  { vista: 'repartidor', titulo: 'Repartidor', href: enlaces.repartidor, icono: IcoPulso },
  { vista: 'operaciones', titulo: 'Operaciones', href: enlaces.operaciones, icono: IcoAjustes },
];

const TITULOS: Record<Vista, string> = { cliente: 'Cliente', repartidor: 'Repartidor', operaciones: 'Operaciones' };

function Cascaron() {
  const sim = useSim();
  const ruta = useRuta();
  const { tema, alternar } = useTema();
  const [ajustes, setAjustes] = useState(false);
  const principal = useRef<HTMLElement>(null);

  // Al cambiar de pantalla: arriba del todo, foco en el contenido y título de la pestaña.
  const clave = `${ruta.vista}/${ruta.partes.join('/')}`;
  useEffect(() => {
    window.scrollTo(0, 0);
    principal.current?.focus({ preventScroll: true });
    document.title = `${TITULOS[ruta.vista]} · SmartDelivery`;
  }, [clave, ruta.vista]);

  const controles = (
    <div className={`barra-controles${ajustes ? ' abierto' : ''}`} id="barra-controles">
      <button type="button" className="btn ghost solo-escritorio" onClick={() => sim.setCorriendo(!sim.corriendo)}>
        {sim.corriendo ? <><IcoPausa tam={16} /> Pausar</> : <><IcoPlay tam={16} /> Reanudar</>}
      </button>
      <label className="campo-barra">
        <span>Velocidad</span>
        <select value={sim.velocidad} onChange={(e) => sim.setVelocidad(Number(e.target.value))}>
          {VELOCIDADES.map((v) => <option key={v} value={v}>{v}×</option>)}
        </select>
      </label>
      <button type="button" className="btn ghost" onClick={() => sim.reiniciar()}>Reiniciar</button>
      <button type="button" className="btn ghost icono" onClick={alternar} aria-label={tema === 'oscuro' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}>
        {tema === 'oscuro' ? <IcoSol /> : <IcoLuna />}
      </button>
    </div>
  );

  return (
    <div className="app">
      <a className="saltar" href="#contenido" onClick={(e) => { e.preventDefault(); principal.current?.focus(); }}>Saltar al contenido</a>
      <header className="barra-app">
        <a className="marca" href={enlaces.inicio} aria-label="SmartDelivery, ir al inicio"><Logo /><span>SmartDelivery</span></a>
        <nav className="pestanas solo-escritorio" aria-label="Vistas">
          {PESTANAS.map((p) => (
            <a key={p.vista} href={p.href} aria-current={ruta.vista === p.vista ? 'page' : undefined}>{p.titulo}</a>
          ))}
        </nav>
        <span className="crece" />
        {controles}
        <button type="button" className="btn ghost icono solo-movil" onClick={() => sim.setCorriendo(!sim.corriendo)} aria-label={sim.corriendo ? 'Pausar simulación' : 'Reanudar simulación'}>
          {sim.corriendo ? <IcoPausa /> : <IcoPlay />}
        </button>
        <button type="button" className="btn ghost icono solo-movil" aria-expanded={ajustes} aria-controls="barra-controles" aria-label="Ajustes de la simulación" onClick={() => setAjustes(!ajustes)}>
          <IcoAjustes />
        </button>
        <div className="reloj" role="timer" aria-label="Hora simulada">{formatoHora(sim.t)}</div>
      </header>

      <main id="contenido" ref={principal} tabIndex={-1} className={`vista vista-${ruta.vista}`}>
        {ruta.vista === 'cliente' && <Cliente ruta={ruta} />}
        {ruta.vista === 'repartidor' && <Repartidor />}
        {ruta.vista === 'operaciones' && <Operaciones />}
      </main>

      <nav className="tabbar solo-movil" aria-label="Vistas">
        {PESTANAS.map((p) => (
          <a key={p.vista} href={p.href} aria-current={ruta.vista === p.vista ? 'page' : undefined}>
            <p.icono tam={22} />
            <span>{p.titulo}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}

export default function App({ sim }: { sim?: Simulacion }) {
  return (
    <SimProvider sim={sim}>
      <ApiProvider>
        <UiProvider>
          <Cascaron />
        </UiProvider>
      </ApiProvider>
    </SimProvider>
  );
}
