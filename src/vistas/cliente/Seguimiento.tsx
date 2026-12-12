import { useState } from 'react';
import { Mapa } from '../../componentes/Mapa';
import { ETAPAS, LineaTiempo, etapaActual } from '../../componentes/Piezas';
import { IcoFlecha, IcoMensaje, IcoPersona, IcoTelefono } from '../../componentes/Iconos';
import { useSim } from '../../estado/sim';
import { RESTAURANTES } from '../../simulacion/datos';
import { formatoCOP, formatoCalificacion, formatoHora, formatoKm, formatoMiles } from '../../simulacion/formato';
import { enlaces } from '../../router';
import { estimarLlegada } from './llegada';

export function Seguimiento({ id }: { id: string }) {
  const sim = useSim();
  const [ayuda, setAyuda] = useState(false);
  const [contacto, setContacto] = useState<string | null>(null);
  const p = sim.pedidos.get(id);

  if (!p) {
    return (
      <div className="vacio-pagina">
        <h1 className="t1">No encontramos el pedido {id}</h1>
        <p className="suave">Puede que la simulación se haya reiniciado.</p>
        <a className="btn pri" href={enlaces.inicio}>Volver al inicio</a>
      </div>
    );
  }

  const rest = RESTAURANTES[p.restauranteId];
  const rep = p.repartidorId ? sim.repartidor(p.repartidorId) : undefined;
  const proc = sim.procesador.pedidos.get(p.id);
  const hitos = proc?.hitos ?? {};
  const etapa = ETAPAS[etapaActual(hitos)];
  const entregado = hitos.entregado !== undefined;
  const llegada = estimarLlegada(sim, p);
  const distancia = sim.procesador.distanciaRestante(p.id);
  const detenido = sim.procesador.alertaAbiertaDePedido(p.id) !== undefined;
  const ultimoGps = rep ? sim.procesador.ultimoGps(rep.id) : null;

  const simulado = (quien: string, accion: string) => setContacto(`${accion} simulada con ${quien}: en esta demo no se contacta a nadie.`);

  const mapa = (
    <div className="seg-mapa">
      <Mapa sim={sim} modo="pedido" pedido={p} descripcion={`Mapa del pedido ${p.id}: ${rep ? `${rep.nombre} se mueve` : 'buscando repartidor'} entre ${rest.nombre} y tu dirección.`} />
      <a className="btn icono seg-volver" href={enlaces.inicio} aria-label="Volver al inicio"><IcoFlecha /></a>
      <button type="button" className="btn seg-ayuda" aria-expanded={ayuda} onClick={() => setAyuda(!ayuda)}>Ayuda</button>
      {rep && distancia !== null && !entregado && (
        <div className="seg-chip caja fila">
          <span className="punto-vivo" aria-hidden="true" />
          <b>{rep.nombre} está a {formatoKm(distancia)}</b>
          {ultimoGps !== null && <span className="peq suave">GPS hace {Math.max(0, Math.round(sim.t - ultimoGps))} s</span>}
        </div>
      )}
      {ayuda && (
        <p className="nota seg-nota" role="note">
          Si el repartidor se queda quieto más de 10 min, aquí sale: “Tu repartidor está detenido, ya lo estamos revisando”.
        </p>
      )}
    </div>
  );

  return (
    <div className="seguimiento">
      <h1 className="solo-lectores">Seguimiento del pedido {p.id} · {rest.nombre}</h1>
      <p className="solo-lectores" role="status">Estado del pedido: {etapa.titulo}</p>
      {mapa}
      <aside className="seg-hoja">
        <div className="asa" aria-hidden="true" />
        <p className="peq suave solo-escritorio">Pedido {p.id} · {rest.nombre}</p>
        {detenido && !entregado && (
          <p className="aviso aviso-alerta" role="alert">Tu repartidor está detenido, ya lo estamos revisando.</p>
        )}
        <div className="fila entre alinear-fin envolver">
          <div className="col">
            {entregado ? (
              <>
                <span className="suave">Entregado a las {formatoHora(hitos.entregado ?? sim.t)}</span>
                <span className="grande">Buen provecho</span>
              </>
            ) : (
              <>
                <span className="suave">Llega en</span>
                <span className="grande">{llegada.texto}</span>
                <span className="peq suave">
                  Hora estimada {llegada.hora}{llegada.minutos !== null ? ' · se recalcula con cada GPS' : ' · tiempo estimado del restaurante'}
                </span>
              </>
            )}
          </div>
          <span className={`chip ${entregado ? 'ok' : 'on'}`}>{etapa.titulo}</span>
        </div>

        <LineaTiempo hitos={hitos} distanciaM={distancia} />

        <div className="caja fila">
          <span className="avatar" aria-hidden="true"><IcoPersona tam={22} /></span>
          {rep ? (
            <>
              <div className="col crece">
                <b>{rep.nombre} · {rep.id}</b>
                <span className="peq suave">
                  {rep.vehiculo} · ★ {formatoCalificacion(rep.calificacion)} · {formatoMiles(rep.entregasPrevias + rep.entregas.length)} entregas
                </span>
              </div>
              <button type="button" className="btn icono" aria-label={`Llamar a ${rep.nombre} (simulado)`} onClick={() => simulado(rep.nombre, 'Llamada')}><IcoTelefono /></button>
              <button type="button" className="btn icono" aria-label={`Escribir a ${rep.nombre} (simulado)`} onClick={() => simulado(rep.nombre, 'Mensaje')}><IcoMensaje /></button>
            </>
          ) : (
            <div className="col crece"><b>Buscando repartidor</b><span className="peq suave">Te asignamos al más cercano que quede libre.</span></div>
          )}
        </div>
        {contacto && <p className="nota" role="status">{contacto}</p>}

        <section className="caja gris col" aria-labelledby="seg-pedido">
          <h2 className="t3" id="seg-pedido">Tu pedido</h2>
          {p.lineas.map((l) => (
            <div key={l.platoId} className="fila entre"><span>{l.cantidad}× {l.nombre}</span><span>{formatoCOP(l.precio * l.cantidad)}</span></div>
          ))}
          <div className="fila entre neg"><span>Total pagado (simulado)</span><span>{formatoCOP(p.total)}</span></div>
        </section>
        <p className="nota">El ETA = distancia restante ÷ velocidad reciente (media móvil). Se actualiza cada 15 s con el GPS.</p>
        {entregado && <a className="btn pri ancho" href={enlaces.inicio}>Volver al inicio</a>}
      </aside>
    </div>
  );
}
