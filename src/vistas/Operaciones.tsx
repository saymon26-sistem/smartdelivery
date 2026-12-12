import { useState } from 'react';
import { ETIQUETA_ESTADO_API } from '../api/pedidosApi';
import { Mapa } from '../componentes/Mapa';
import { IcoBuscar, IcoCerrar } from '../componentes/Iconos';
import { useApi } from '../estado/api';
import { useSim } from '../estado/sim';
import { useEsMovil } from '../hooks';
import { RESTAURANTES, ZONAS, zonaDePunto } from '../simulacion/datos';
import { formatoCOP, formatoHora, formatoMiles, minutosEta } from '../simulacion/formato';
import { N_REPARTIDORES } from '../simulacion/motor';
import { particionDe } from '../simulacion/bus';
import type { Alerta } from '../simulacion/procesador';
import type { FasePedido, Pedido } from '../simulacion/tipos';

type Filtro = 'todos' | 'camino' | 'detenidos' | 'sin';
type Panel = 'mapa' | 'pedidos' | 'alertas' | 'eventos';

const FASE: Record<FasePedido, string> = {
  buscando: 'Buscando', hacia_comercio: 'Hacia el comercio', en_comercio: 'En el comercio', en_camino: 'En camino', entregado: 'Entregado',
};

const BARRAS = '▁▂▃▄▅▆▇█';
function minigrafico(v: number[]): string {
  if (v.length < 2) return '';
  const min = Math.min(...v);
  const max = Math.max(...v);
  return v.map((x) => BARRAS[max === min ? 0 : Math.round(((x - min) / (max - min)) * 7)]).join('');
}

function resumen(p: Pedido): string {
  const l = p.lineas[0];
  return `${l.nombre}${l.cantidad > 1 ? ` ×${l.cantidad}` : ''}${p.lineas.length > 1 ? ` +${p.lineas.length - 1}` : ''}`;
}

function Kpi({ titulo, valor, serie, alerta }: { titulo: string; valor: string; serie: number[]; alerta?: boolean }) {
  return (
    <div className={`kpi${alerta ? ' kpi-alerta' : ''}`}>
      <span className="peq kpi-titulo">{titulo}</span>
      <b>{valor}</b>
      <span className="peq kpi-serie" aria-hidden="true">{minigrafico(serie)}</span>
    </div>
  );
}

export function Operaciones() {
  const sim = useSim();
  const api = useApi();
  const movil = useEsMovil();
  const [zonaFoco, setZonaFoco] = useState<number | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [panel, setPanel] = useState<Panel>('mapa');
  const [contacto, setContacto] = useState<string | null>(null);

  const proc = sim.procesador;
  const sel = selId ? sim.pedidos.get(selId) ?? null : null;
  const abiertas = proc.alertasAbiertas();
  const detenidosPed = new Set(abiertas.map((a) => a.order_id));
  const error = proc.errorEtaMediana();
  const h = sim.historial;

  const activos = [...sim.activos];
  const cuenta = {
    todos: activos.length,
    camino: activos.filter((p) => p.fase === 'en_camino').length,
    detenidos: activos.filter((p) => detenidosPed.has(p.id)).length,
    sin: activos.filter((p) => p.fase === 'buscando').length,
  };

  const q = busqueda.trim().toLowerCase();
  const filas = activos
    .filter((p) => {
      if (filtro === 'camino' && p.fase !== 'en_camino') return false;
      if (filtro === 'detenidos' && !detenidosPed.has(p.id)) return false;
      if (filtro === 'sin' && p.fase !== 'buscando') return false;
      if (!q) return true;
      const rep = p.repartidorId ? sim.repartidor(p.repartidorId) : undefined;
      return `${p.id} ${resumen(p)} ${RESTAURANTES[p.restauranteId].nombre} ${rep?.id ?? ''} ${rep?.nombre ?? ''}`.toLowerCase().includes(q);
    })
    .sort((a, b) => Number(detenidosPed.has(b.id)) - Number(detenidosPed.has(a.id)) || a.creadoEn - b.creadoEn);

  const alertas = [...proc.alertas].sort((a, b) => Number(b.abierta) - Number(a.abierta) || b.ts_alerta - a.ts_alerta).slice(0, 12);

  const verEnMapa = (a: Alerta) => {
    const rep = sim.repartidor(a.courier_id);
    const z = rep ? zonaDePunto(rep) : -1;
    setSelId(a.order_id);
    setZonaFoco(z >= 0 ? z : null);
    setPanel('mapa');
  };

  const contactar = (a: Alerta) => {
    const rep = sim.repartidor(a.courier_id);
    setContacto(`Contacto simulado con ${a.courier_id} ${rep?.nombre ?? ''}: en esta demo no se llama a nadie.`);
  };

  // ---- piezas ----
  const kpis = (
    <div className="kpis" role="group" aria-label="Indicadores">
      <Kpi titulo={movil ? 'Activos' : 'Pedidos activos'} valor={String(activos.length)} serie={h.activos} />
      <Kpi titulo="Entregados" valor={String(sim.entregados)} serie={h.entregados} />
      <Kpi titulo={movil ? 'Ocupados' : 'Repartidores ocupados'} valor={`${sim.ocupados()} / ${N_REPARTIDORES}`} serie={h.ocupados} />
      <Kpi titulo={movil ? 'Alertas' : 'Alertas abiertas'} valor={String(abiertas.length)} serie={h.alertas} alerta />
      <Kpi titulo={movil ? 'Error ETA' : 'Error del ETA (mediana)'} valor={error === null ? '–' : `${error.toFixed(1).replace('.', ',')} min`} serie={h.error} />
      <Kpi titulo={movil ? 'Duplicados' : 'Duplicados descartados'} valor={String(proc.duplicados)} serie={h.duplicados} />
    </div>
  );

  const tarjetaMapa = (
    <section className="caja ops-mapa" aria-label="Mapa de flota">
      {!movil && (
        <div className="fila envolver ops-zonas" role="group" aria-label="Zona del mapa">
          <button type="button" className="chip" aria-pressed={zonaFoco === null} onClick={() => setZonaFoco(null)}>Todas las zonas</button>
          {ZONAS.map((z, i) => (
            <button key={z.nombre} type="button" className="chip" aria-pressed={zonaFoco === i} onClick={() => setZonaFoco(zonaFoco === i ? null : i)}><i className="punto-zona" style={{ background: `var(--zona-${i})` }} aria-hidden="true" />{z.nombre}</button>
          ))}
        </div>
      )}
      <div className="ops-mapa-lienzo">
        <Mapa
          sim={sim} modo="flota" pedido={sel} zonaFoco={zonaFoco}
          alSeleccionarRepartidor={(r) => r.pedidoId && setSelId(r.pedidoId)}
        />
      </div>
      <ul className="leyenda peq suave">
        <li><i className="m-pto m-rep-ocupado" /> Con pedido</li>
        <li><i className="m-pto m-rep-libre" /> Libre</li>
        <li><i className="m-pto m-rep-detenido" /> Detenido (!)</li>
        <li><i className="m-pto m-cuadro" /> Comercio</li>
        <li>Zona: un color por localidad</li>
        <li>- - Ruta del pedido seleccionado</li>
      </ul>
    </section>
  );

  const tarjetaAlertas = (
    <section className="caja col" aria-labelledby="ops-alertas">
      <div className="fila entre">
        <h2 className="t3" id="ops-alertas">{movil ? 'Necesitan atención' : 'Alertas'}</h2>
        <span className={`chip mini ${abiertas.length ? 'alerta' : ''}`}>{abiertas.length} {abiertas.length === 1 ? 'abierta' : 'abiertas'}</span>
      </div>
      {alertas.length === 0 && <p className="vacio">Sin alertas. Se dispara si un repartidor con pedido en camino se mueve menos de 30 m en 10 minutos.</p>}
      <ul className="lista-simple ops-scroll ops-alertas" tabIndex={0} aria-label="Lista de alertas">
        {alertas.map((a) => {
          const rep = sim.repartidor(a.courier_id);
          const z = rep ? zonaDePunto(rep) : -1;
          return (
            <li key={a.id} className={`caja col ${a.abierta ? 'alerta' : ''}`}>
              <div className="fila entre">
                <b>{a.order_id} · {a.courier_id} {rep?.nombre}</b>
                <span className="peq">{a.abierta ? formatoHora(a.ts_alerta) : a.resueltaPorOperador ? 'Resuelta por operador' : 'Resuelta'}</span>
              </div>
              <span className="peq">Se movió menos de 30 m en 10 min · {z >= 0 ? ZONAS[z].nombre : 'vía principal'} · quieto desde {formatoHora(a.quieto_desde)}</span>
              {a.abierta && (
                <div className="fila envolver">
                  <button type="button" className="btn peque" onClick={() => verEnMapa(a)}>Ver en mapa</button>
                  <button type="button" className="btn peque" onClick={() => contactar(a)}>Contactar</button>
                  {!movil && <button type="button" className="btn peque" onClick={() => sim.resolverAlerta(a.id)}>Resolver</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {contacto && <p className="nota" role="status">{contacto}</p>}
    </section>
  );

  const tarjetaPedidos = (
    <section className="caja col" aria-labelledby="ops-pedidos">
      <div className="fila entre envolver">
        <h2 className="t3" id="ops-pedidos">Pedidos en curso</h2>
        <label className="buscador buscador-chico">
          <span className="solo-lectores">Buscar pedido</span>
          <IcoBuscar tam={15} />
          <input type="search" placeholder="Buscar pedido" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </label>
      </div>
      <div className="fila envolver" role="group" aria-label="Filtrar pedidos">
        {([['todos', 'Todos'], ['camino', 'En camino'], ['detenidos', 'Detenidos'], ['sin', 'Sin asignar']] as const).map(([k, t]) => (
          <button key={k} type="button" className="chip mini" aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t} {cuenta[k]}</button>
        ))}
      </div>
      <ul className="lista-simple ops-scroll" tabIndex={0} aria-label="Lista de pedidos en curso">
        {filas.map((p) => {
          const rep = p.repartidorId ? sim.repartidor(p.repartidorId) : undefined;
          const quieto = detenidosPed.has(p.id);
          const eta = proc.etaRestante(p.id, sim.t);
          return (
            <li key={p.id}>
              <button type="button" className={`fila-pedido${quieto ? ' alerta' : ''}`} aria-pressed={selId === p.id} onClick={() => setSelId(selId === p.id ? null : p.id)}>
                <span className="col crece">
                  <span><b>{p.id}</b> · {resumen(p)}{p.origen === 'App cliente' && <span className="chip mini on espacio">App cliente</span>}</span>
                  <span className="peq suave">{RESTAURANTES[p.restauranteId].nombre} → {ZONAS[p.zonaDestino].nombre}{rep ? ` · ${rep.id}` : ''}</span>
                </span>
                {quieto ? <b className="alerta-txt">Detenido</b>
                  : p.fase === 'en_camino' && eta !== null ? <b>{minutosEta(eta)} min</b>
                  : <span className="chip mini">{FASE[p.fase]}</span>}
              </button>
            </li>
          );
        })}
        {filas.length === 0 && <li className="vacio">No hay pedidos con ese filtro.</li>}
      </ul>
      <div className="fila entre envolver" role="status">
        {api.tipo === 'ok' && <span className="chip mini ok">API conectada · {api.pedidos.length} pedidos</span>}
        {api.tipo === 'error' && <span className="chip mini alerta">API sin respuesta · datos sintéticos</span>}
        {api.tipo === 'cargando' && <span className="chip mini">Consultando la API…</span>}
      </div>
      {api.tipo === 'ok' && api.pedidos.length > 0 && (
        <>
          <h3 className="t3">Pedidos de la API</h3>
          <ul className="lista-simple ops-scroll ops-api" tabIndex={0} aria-label="Pedidos de la API">
            {api.pedidos.map((a) => (
              <li key={a.id} className="fila entre fila-api">
                <span className="col crece">
                  <span><b>{a.id}</b> <span className="chip mini espacio">API</span></span>
                  <span className="peq suave">{a.restaurante} · {formatoCOP(a.total_cop)}</span>
                </span>
                <span className="chip mini">{ETIQUETA_ESTADO_API[a.estado]}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );

  const tarjetaParticiones = (
    <section className="caja col" aria-labelledby="ops-part">
      <div className="fila entre"><h2 className="t3" id="ops-part">Eventos por partición</h2><span className="peq suave">clave: courier_id</span></div>
      {(() => {
        const mx = Math.max(1, ...sim.bus.contadores);
        return sim.bus.contadores.map((n, i) => (
          <div key={i} className="fila peq">
            <span className="part-nombre">p{i}</span>
            <div className="barra crece" role="img" aria-label={`Partición ${i}: ${formatoMiles(n)} eventos`}><i style={{ width: `${(n / mx) * 100}%` }} /></div>
            <span className="part-valor">{formatoMiles(n)}</span>
          </div>
        ));
      })()}
    </section>
  );

  const tarjetaFlujo = (
    <section className="caja col" aria-labelledby="ops-flujo">
      <div className="fila entre"><h2 className="t3" id="ops-flujo">Flujo de eventos</h2><span className="chip mini">{sim.corriendo ? 'En vivo' : 'En pausa'}</span></div>
      <div className="mono suave" aria-live="off">
        {sim.bitacora.slice(0, 8).map((l, i) => <div key={`${i}-${l}`}>{l}</div>)}
      </div>
    </section>
  );

  const tarjetaDetalle = sel && (
    <section className="caja col" aria-labelledby="ops-det">
      <div className="fila entre">
        <h2 className="t3" id="ops-det">Detalle · {sel.id}</h2>
        <button type="button" className="btn icono peque" aria-label="Cerrar detalle" onClick={() => setSelId(null)}><IcoCerrar tam={16} /></button>
      </div>
      {(() => {
        const rep = sel.repartidorId ? sim.repartidor(sel.repartidorId) : undefined;
        return (
          <dl className="detalle-grid peq">
            <dt className="suave">Estado</dt><dd>{detenidosPed.has(sel.id) ? 'Detenido' : FASE[sel.fase]}</dd>
            <dt className="suave">Partición</dt><dd>{rep ? particionDe(rep.id) : '–'}</dd>
            <dt className="suave">Repartidor</dt><dd>{rep ? `${rep.id} ${rep.nombre}` : 'Sin asignar'}</dd>
            <dt className="suave">Velocidad</dt><dd>{rep ? `${(proc.velocidad(rep.id) * 3.6).toFixed(1).replace('.', ',')} km/h` : '–'}</dd>
            <dt className="suave">Comercio</dt><dd>{RESTAURANTES[sel.restauranteId].nombre}</dd>
            <dt className="suave">Total</dt><dd>{formatoCOP(sel.total)}</dd>
            <dt className="suave">Creado</dt><dd>{formatoHora(sel.creadoEn)}</dd>
            <dt className="suave">Origen</dt><dd>{sel.origen}</dd>
          </dl>
        );
      })()}
    </section>
  );

  if (movil) {
    const pestanas: [Panel, string][] = [['mapa', 'Mapa'], ['pedidos', 'Pedidos'], ['alertas', `Alertas ${abiertas.length}`], ['eventos', 'Eventos']];
    return (
      <div className="operaciones operaciones-movil">
        <h1 className="solo-lectores">Consola de operaciones</h1>
        <p className="nota">La consola es de escritorio. En celular queda solo de consulta rápida.</p>
        {kpis}
        <div className="pestanas-ops" role="tablist" aria-label="Paneles de la consola">
          {pestanas.map(([k, t]) => (
            <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={panel === k} aria-controls="panel-ops" onClick={() => setPanel(k)}>{t}</button>
          ))}
        </div>
        <div id="panel-ops" role="tabpanel" aria-labelledby={`tab-${panel}`} className="col">
          {panel === 'mapa' && <>{tarjetaMapa}{tarjetaDetalle}{tarjetaAlertas}</>}
          {panel === 'pedidos' && <>{tarjetaPedidos}{tarjetaDetalle}</>}
          {panel === 'alertas' && tarjetaAlertas}
          {panel === 'eventos' && <>{tarjetaParticiones}{tarjetaFlujo}</>}
        </div>
      </div>
    );
  }

  return (
    <div className="operaciones">
      <h1 className="solo-lectores">Consola de operaciones</h1>
      {kpis}
      <div className="ops-fila ops-fila-2">
        {tarjetaMapa}
        <div className="col ops-lateral">{tarjetaAlertas}{tarjetaPedidos}</div>
      </div>
      <div className="ops-fila ops-fila-3">
        {tarjetaParticiones}
        {tarjetaFlujo}
        {tarjetaDetalle || <section className="caja col"><h2 className="t3">Detalle</h2><p className="vacio">Elige un pedido de la lista o un repartidor del mapa.</p></section>}
      </div>
    </div>
  );
}
