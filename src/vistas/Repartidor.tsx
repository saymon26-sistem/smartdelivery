import { useState } from 'react';
import { Deslizar } from '../componentes/Deslizar';
import { Mapa } from '../componentes/Mapa';
import { Interruptor } from '../componentes/Piezas';
import { useEsMovil } from '../hooks';
import { useSim } from '../estado/sim';
import { useUi } from '../estado/ui';
import { RESTAURANTES, ZONAS } from '../simulacion/datos';
import { formatoCOP, formatoCalificacion, formatoHora, formatoKm, minutosEta } from '../simulacion/formato';
import type { FasePedido, MetodoPago } from '../simulacion/tipos';

const PAGO: Record<MetodoPago, string> = { tarjeta: 'tarjeta simulada', efectivo: 'efectivo', saldo: 'saldo SmartDelivery' };
const ESTADO: Record<FasePedido, string> = {
  buscando: 'Buscando', hacia_comercio: 'Asignado', en_comercio: 'En el comercio', en_camino: 'En camino', entregado: 'Entregado',
};

export function Repartidor() {
  const sim = useSim();
  const ui = useUi();
  const movil = useEsMovil();
  const [mensaje, setMensaje] = useState('');

  // Por defecto: el repartidor del último pedido del cliente; si no hay, el primero con pedido.
  const delUltimo = sim.ultimoPedidoClienteId ? sim.pedidos.get(sim.ultimoPedidoClienteId)?.repartidorId : null;
  const primeroOcupado = sim.repartidores.find((r) => r.pedidoId !== null)?.id;
  const id = ui.repartidorSel ?? delUltimo ?? primeroOcupado ?? sim.repartidores[0].id;
  const rep = sim.repartidor(id) ?? sim.repartidores[0];

  const p = sim.pedidoDe(rep);
  const rest = p ? RESTAURANTES[p.restauranteId] : null;
  const manual = sim.controlManual.has(rep.id);
  const conectado = !sim.desconectados.has(rep.id);
  const puedeRecoger = sim.puedeMarcarRecogido(rep);
  const puedeEntregar = sim.puedeMarcarEntregado(rep);
  const ultimoGps = sim.procesador.ultimoGps(rep.id);

  const recogido = () => {
    if (p && sim.marcarRecogido(rep.id)) setMensaje(`Pedido ${p.id} marcado como recogido. Ahora lleva el pedido al cliente.`);
  };
  const entregado = () => {
    if (p && sim.marcarEntregado(rep.id)) setMensaje(`Pedido ${p.id} marcado como entregado. Buen trabajo.`);
  };

  let ayuda = '';
  if (!p) ayuda = 'Sin pedido asignado: espera un nuevo pedido.';
  else if (!manual) ayuda = 'El repartidor avanza solo. Activa «Controlar yo este repartidor» para usar los botones.';
  else if (puedeRecoger) ayuda = 'Marca “Recogido” cuando tengas el pedido. Si aún no llegas al comercio, se asume que ya estás ahí.';
  else if (puedeEntregar) ayuda = 'Marca “Entregado” al dejar el pedido. Si no llegas todavía, se asume que ya estás en la dirección.';

  // En camino se usan los mismos números que ve el cliente (distancia y ETA del procesador); antes de recoger,
  // la ruta restante hasta el comercio y de ahí al cliente.
  const distProc = p?.fase === 'en_camino' ? sim.procesador.distanciaRestante(p.id) : null;
  const etaProc = p?.fase === 'en_camino' ? sim.procesador.etaRestante(p.id, sim.t) : null;
  const usaProc = distProc !== null && etaProc !== null;
  const metros = p ? (usaProc ? distProc : sim.rutaRestanteM(p, rep)) : 0;
  const minutos = p ? (usaProc ? minutosEta(etaProc) : Math.max(1, Math.round(metros / sim.procesador.velocidad(rep.id) / 60))) : 0;
  const unidades = p ? p.lineas.reduce((s, l) => s + l.cantidad, 0) : 0;
  const listoEn = p ? Math.max(0, Math.ceil((p.listoEn - sim.t) / 60)) : 0;

  const horaRecogido = p ? sim.procesador.pedidos.get(p.id)?.hitos.recogido : undefined;
  const yaRecogido = p?.fase === 'en_camino';

  // Si ya recogió, ese paso queda completado y la acción activa pasa a "Entregado" (manual) o al estado (automático).
  const botones = yaRecogido ? (
    <>
      {manual ? (
        <button type="button" className="btn pri ancho" disabled={!puedeEntregar} onClick={entregado}>Entregado</button>
      ) : (
        <p className="estado-actual">En camino hacia el cliente · avanza solo</p>
      )}
    </>
  ) : movil ? (
    <>
      <Deslizar etiqueta="Desliza: pedido RECOGIDO" deshabilitado={!puedeRecoger} alConfirmar={recogido} />
      <button type="button" className="btn pri ancho" disabled={!puedeEntregar} onClick={entregado}>
        {puedeEntregar ? 'Entregado' : 'Entregado · se activa tras recoger'}
      </button>
    </>
  ) : (
    <div className="dos-col">
      <button type="button" className="btn pri" disabled={!puedeRecoger} onClick={recogido}>Marcar recogido</button>
      <button type="button" className="btn pri" disabled={!puedeEntregar} onClick={entregado}>Marcar entregado</button>
    </div>
  );

  const entregasHoy = [...rep.entregas].reverse().slice(0, 6).map((pid) => sim.pedidos.get(pid)).filter((x) => x !== undefined);

  return (
    <div className="repartidor">
      <h1 className="solo-lectores">Vista del repartidor</h1>
      <section className="rep-cabecera" aria-label="Repartidor">
        <label className="rep-selector">
          <span className="peq suave">Elegir repartidor</span>
          <select value={rep.id} onChange={(e) => { ui.setRepartidorSel(e.target.value); setMensaje(''); }}>
            {sim.repartidores.map((r) => <option key={r.id} value={r.id}>{r.id} · {r.nombre}</option>)}
          </select>
        </label>
        <div className="col rep-estado">
          <span className="t2">{conectado ? 'Conectado' : 'Desconectado'}</span>
          <span className="peq suave">{rep.nombre} · {rep.id} · {rep.vehiculo} · Zona {ZONAS[rep.zona].nombre}</span>
        </div>
        <Interruptor activo={conectado} alCambiar={(v) => sim.setConectado(rep.id, v)} etiqueta="Conectado: recibir pedidos nuevos" />
      </section>

      <dl className="rep-stats">
        <div className="caja gris"><dt className="peq suave">Hoy</dt><dd>{formatoCOP(rep.ganancia)}</dd></div>
        <div className="caja gris"><dt className="peq suave">Entregas</dt><dd>{rep.entregas.length}</dd></div>
        <div className="caja gris"><dt className="peq suave">Calificación</dt><dd>★ {formatoCalificacion(rep.calificacion)}</dd></div>
      </dl>

      <div className="rep-mapa">
        {p ? (
          <>
            <Mapa sim={sim} modo="repartidor" pedido={p} descripcion={`Ruta del pedido ${p.id}: yo, 1 comercio ${rest?.nombre}, 2 cliente.`} />
            <span className="chip rep-gps">
              <span className="punto-vivo" aria-hidden="true" />
              {ultimoGps !== null ? `GPS enviado hace ${Math.max(0, Math.round(sim.t - ultimoGps))} s` : 'Sin GPS aún'} · cada 15 s
            </span>
          </>
        ) : (
          <>
            <Mapa sim={sim} modo="repartidor" pedido={null} repartidor={rep} descripcion={`Posición de ${rep.nombre} en la zona ${ZONAS[rep.zona].nombre}.`} />
            <span className="chip rep-gps">Sin pedido asignado · zona {ZONAS[rep.zona].nombre}</span>
          </>
        )}
      </div>

      <aside className="rep-hoja">
        <div className="asa" aria-hidden="true" />
        {p && rest ? (
          <>
            <div className="fila entre envolver">
              <h2 className="t2">Pedido {p.id}</h2>
              <span className="chip mini on">{ESTADO[p.fase]}</span>
              <span className="peq suave">{formatoKm(metros)} · {minutos} min · {formatoCOP(p.total)} (simulado)</span>
            </div>
            <ol className="tl">
              <li className={p.fase === 'en_camino' ? 'hecho' : 'ahora'}>
                <span>
                  {yaRecogido ? `1 · Recogido ✓${horaRecogido !== undefined ? ` ${formatoHora(horaRecogido)}` : ''}` : `1 · Recoger en ${rest.nombre}`}<br />
                  <span className="peq suave">{rest.nombre}, {rest.direccion}{yaRecogido ? '' : listoEn > 0 ? ` · listo en ${listoEn} min` : ' · listo'}</span>
                </span>
              </li>
              <li className={p.fase === 'en_camino' ? 'ahora' : 'pend'}>
                <span>
                  2 · Entregar a {p.clienteNombre}<br />
                  <span className="peq">{p.direccion}</span>
                </span>
              </li>
            </ol>
            <details className="detalle">
              <summary><span>{unidades} productos · Pago: {PAGO[p.metodoPago]}</span><b>Ver detalle ›</b></summary>
              <ul className="lista-simple">
                {p.lineas.map((l) => <li key={l.platoId}>{l.cantidad}× {l.nombre}</li>)}
              </ul>
            </details>

            <div className="rep-control caja gris fila">
              <div className="col crece">
                <b>Controlar yo este repartidor</b>
                <span className="peq suave">Si no lo activas, avanza solo. Si lo activas, espera tus botones.</span>
              </div>
              <Interruptor activo={manual} alCambiar={(v) => sim.setControlManual(rep.id, v)} etiqueta="Controlar yo este repartidor" />
            </div>
            <div className="rep-acciones">
              {botones}
              <p className="peq suave" id="rep-ayuda">{ayuda}</p>
            </div>
          </>
        ) : (
          <>
            <h2 className="t2">Sin pedido asignado</h2>
            <p className="suave">{conectado ? 'Estás conectado: el siguiente pedido cercano será para ti.' : 'Estás desconectado: no recibirás pedidos nuevos.'}</p>
          </>
        )}
        <p className="solo-lectores" role="status" aria-live="polite">{mensaje}</p>
        {mensaje && <p className="nota" aria-hidden="true">{mensaje}</p>}

        {entregasHoy.length > 0 && (
          <section className="col" aria-labelledby="rep-entregas">
            <h2 className="t3" id="rep-entregas">Entregas de hoy</h2>
            <ul className="tabla">
              {entregasHoy.map((e) => (
                <li key={e.id} className="fila entre">
                  <span>{e.id} · {RESTAURANTES[e.restauranteId].nombre} → {ZONAS[e.zonaDestino].nombre}</span>
                  <span className="suave">{formatoHora(e.entregadoEn ?? 0)} · {formatoCOP(e.envio + e.propina)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
