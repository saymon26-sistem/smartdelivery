import { useState } from 'react';
import { ControlCantidad } from '../../componentes/Piezas';
import { IcoFlecha, IcoPin } from '../../componentes/Iconos';
import { useUi } from '../../estado/ui';
import { useSim } from '../../estado/sim';
import { RESTAURANTES, ZONAS } from '../../simulacion/datos';
import { formatoCOP } from '../../simulacion/formato';
import { calcularTotales } from '../../simulacion/precios';
import type { MetodoPago } from '../../simulacion/tipos';
import { enlaces, ir } from '../../router';

const PROPINAS = [0, 2000, 3000, 5000];
const PROPINA_MAXIMA = 50000;

/** Solo opciones fijas: la app no pide ni guarda datos de tarjeta. */
const METODOS: { clave: MetodoPago; titulo: string; simulada?: boolean }[] = [
  { clave: 'tarjeta', titulo: 'Tarjeta de prueba •••• 0000', simulada: true },
  { clave: 'efectivo', titulo: 'Efectivo al recibir' },
  { clave: 'saldo', titulo: 'Saldo de demostración', simulada: true },
];

export function Carrito() {
  const ui = useUi();
  const sim = useSim();
  const [propinaSel, setPropinaSel] = useState<number | 'otro'>(3000);
  const [otro, setOtro] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago>('tarjeta');

  if (ui.restauranteCarrito === null || ui.lineas.length === 0) {
    return (
      <div className="vacio-pagina">
        <h1 className="t1">Tu carrito está vacío</h1>
        <p className="suave">Elige un restaurante y agrega algunos platos.</p>
        <a className="btn pri" href={enlaces.inicio}>Ver restaurantes</a>
      </div>
    );
  }

  const rest = RESTAURANTES[ui.restauranteCarrito];
  const zona = ZONAS[ui.zonaEntrega];
  const propina = propinaSel === 'otro' ? Math.min(PROPINA_MAXIMA, Math.max(0, Math.round(Number(otro) || 0))) : propinaSel;
  const t = calcularTotales(rest, ui.lineas, propina, sim.pedidosCliente === 0);

  const confirmar = () => {
    const pedido = sim.crearPedidoCliente({
      restauranteId: rest.id,
      zonaDestino: ui.zonaEntrega,
      lineas: ui.lineas,
      propina,
      metodoPago: metodo,
    });
    ui.setRepartidorSel(pedido.repartidorId); // la vista Repartidor abre en quien recibió este pedido
    ui.vaciar();
    ir(enlaces.pedido(pedido.id));
  };

  return (
    <div className="carrito">
      <ol className="progreso-compra" aria-label="Progreso de la compra">
        <li><span className="chip">1 Carrito</span></li>
        <li aria-hidden="true">—</li>
        <li><span className="chip" aria-current="step" data-activo="true">2 Pago</span></li>
        <li aria-hidden="true">—</li>
        <li><span className="chip">3 Seguimiento</span></li>
      </ol>
      <header className="carrito-titulo">
        <a className="btn icono" href={enlaces.restaurante(rest.id)} aria-label="Volver al restaurante"><IcoFlecha /></a>
        <h1 className="t2 t-movil">Tu pedido</h1>
        <h1 className="t1 t-escritorio">Confirma tu pedido</h1>
      </header>

      <div className="carrito-cuerpo">
        <div className="col carrito-formulario">
          <section className="caja col" aria-labelledby="c-dir">
            <h2 className="t3" id="c-dir">Dirección de entrega</h2>
            <div className="fila">
              <span className="circulo-ico"><IcoPin tam={18} /></span>
              <div className="col crece">
                <b>{zona.direccion}, {zona.nombre}</b>
                <span className="peq suave">Apto 502 · Se asigna al repartidor libre más cercano</span>
              </div>
              <label className="cambiar">
                <span className="solo-lectores">Cambiar dirección</span>
                <select value={ui.zonaEntrega} onChange={(e) => ui.setZonaEntrega(Number(e.target.value))} aria-label="Cambiar dirección de entrega">
                  {ZONAS.map((z, i) => <option key={z.nombre} value={i}>{z.nombre}</option>)}
                </select>
              </label>
            </div>
          </section>

          <section className="caja col" aria-labelledby="c-cuando">
            <h2 className="t3" id="c-cuando">¿Cuándo?</h2>
            <div className="dos-col">
              <div className="caja sel"><b>Estándar</b><br /><span className="peq suave">{rest.minutos[0]}–{rest.minutos[1]} min</span></div>
              <div className="caja inactiva" aria-disabled="true"><b>Programar</b><br /><span className="peq suave">Próximamente</span></div>
            </div>
          </section>

          <section className="caja col lista-lineas" aria-labelledby="c-items">
            <h2 className="t3" id="c-items">{rest.nombre}</h2>
            <ul className="lista-simple">
              {ui.lineas.map((l) => (
                <li key={l.platoId} className="fila">
                  <ControlCantidad cantidad={l.cantidad} nombre={l.nombre} alMas={() => ui.agregar(rest.id, l.platoId)} alMenos={() => ui.quitar(l.platoId)} />
                  <span className="crece">{l.nombre}</span>
                  <b>{formatoCOP(l.precio * l.cantidad)}</b>
                </li>
              ))}
            </ul>
          </section>

          <fieldset>
            <legend className="t3">Propina para tu repartidor <span className="peq suave">· 100 % para él o ella</span></legend>
            <div className="caja col">
            <div className="fila envolver">
              {PROPINAS.map((p) => (
                <button key={p} type="button" className="chip" aria-pressed={propinaSel === p} onClick={() => setPropinaSel(p)}>{formatoCOP(p)}</button>
              ))}
              <button type="button" className="chip" aria-pressed={propinaSel === 'otro'} onClick={() => setPropinaSel('otro')}>Otro</button>
            </div>
            {propinaSel === 'otro' && (
              <label className="campo">
                <span>Otro valor (COP)</span>
                <input type="number" inputMode="numeric" min={0} max={PROPINA_MAXIMA} step={500} value={otro} onChange={(e) => setOtro(e.target.value)} placeholder="0" />
              </label>
            )}
            </div>
          </fieldset>

          <fieldset>
            <legend className="t3">Método de pago</legend>
            <div className="caja col">
            {METODOS.map((m) => (
              <label key={m.clave} className="opcion opcion-pago">
                <input type="radio" name="pago" checked={metodo === m.clave} onChange={() => setMetodo(m.clave)} />
                <span className="crece">{m.titulo}</span>
                {m.simulada && <span className="chip mini">Simulada</span>}
              </label>
            ))}
            <p className="nota">Pago simulado: no pide datos de tarjeta ni cobra nada.</p>
            </div>
          </fieldset>
        </div>

        <section className="caja col carrito-resumen" aria-labelledby="c-resumen">
          <h2 className="t3" id="c-resumen">Resumen</h2>
          <div className="fila entre suave"><span>Subtotal</span><span>{formatoCOP(t.subtotal)}</span></div>
          <div className="fila entre suave">
            <span>Envío{t.envioGratisPrimerPedido ? ' (primer pedido)' : ''}</span>
            <span>{t.envio === 0 ? 'Gratis' : formatoCOP(t.envio)}</span>
          </div>
          <div className="fila entre suave"><span>Tarifa de servicio</span><span>{formatoCOP(t.servicio)}</span></div>
          <div className="fila entre suave"><span>Propina</span><span>{formatoCOP(t.propina)}</span></div>
          <div className="fila entre t3 total"><span>Total</span><span>{formatoCOP(t.total)}</span></div>
          <button type="button" className="btn pri ancho grande-btn solo-escritorio" onClick={confirmar}>
            <span>Confirmar pedido</span><span>{formatoCOP(t.total)}</span>
          </button>
          <p className="peq suave">Al confirmar, el pedido aparece en Operaciones y se asigna al repartidor libre más cercano.</p>
        </section>
      </div>

      <div className="barra-carrito solo-movil">
        <button type="button" className="btn pri ancho barra-carrito-btn" onClick={confirmar}>
          <span>Confirmar pedido</span><span>{formatoCOP(t.total)}</span>
        </button>
      </div>
    </div>
  );
}
