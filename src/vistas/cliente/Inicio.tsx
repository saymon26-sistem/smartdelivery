import { useMemo, useRef, useState } from 'react';
import { Portada } from '../../componentes/Piezas';
import { IcoBuscar, IcoCarrito, IcoCategoria, IcoCorazon, IcoDerecha, IcoEstrella, IcoPin } from '../../componentes/Iconos';
import { useUi, type OrdenInicio } from '../../estado/ui';
import { useSim } from '../../estado/sim';
import { CATEGORIAS, RESTAURANTES, ZONAS, todosLosPlatos } from '../../simulacion/datos';
import { formatoCOP, formatoCalificacion } from '../../simulacion/formato';
import type { Restaurante } from '../../simulacion/tipos';
import { enlaces } from '../../router';
import { estimarLlegada, fraseEstado } from './llegada';

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const ORDENES: { clave: OrdenInicio; titulo: string }[] = [
  { clave: 'recomendados', titulo: 'Recomendados' },
  { clave: 'rapidos', titulo: 'Más rápidos' },
  { clave: 'calificacion', titulo: 'Mejor calificados' },
  { clave: 'envio', titulo: 'Menor costo de envío' },
];

const PROMOCIONES = [
  { titulo: 'Envío gratis en tu primer pedido', detalle: 'Pedidos desde $20.000', tono: 0 },
  { titulo: 'Almuerzos desde $13.000', detalle: 'Corrientazo Doña Rosa', tono: 1 },
  { titulo: 'Jugos desde $7.500', detalle: 'Frutería Tropical', tono: 2 },
];

function filtrarRestaurantes(lista: Restaurante[], f: ReturnType<typeof useUi>['filtros']): Restaurante[] {
  const q = normalizar(f.texto.trim());
  const filtrados = lista.filter((r) => {
    if (f.carrusel && r.carrusel !== f.carrusel) return false;
    if (f.tiempoMax !== null && r.minutos[0] > f.tiempoMax) return false;
    if (f.precios.length && !f.precios.includes(r.precioNivel)) return false;
    if (f.envioGratis && r.envio !== 0) return false;
    if (f.calif45 && r.calificacion < 4.5) return false;
    if (q) {
      const enPlatos = todosLosPlatos(r).some((p) => normalizar(p.nombre).includes(q));
      if (!normalizar(`${r.nombre} ${r.categoria} ${r.carrusel}`).includes(q) && !enPlatos) return false;
    }
    return true;
  });
  const puntaje = (r: Restaurante) => r.calificacion * 10 + r.resenas / 100;
  return filtrados.sort((a, b) => {
    switch (f.orden) {
      case 'rapidos': return a.minutos[0] - b.minutos[0] || b.calificacion - a.calificacion;
      case 'calificacion': return b.calificacion - a.calificacion || b.resenas - a.resenas;
      case 'envio': return a.envio - b.envio || b.calificacion - a.calificacion;
      default: return puntaje(b) - puntaje(a);
    }
  });
}

function TarjetaRestaurante({ r }: { r: Restaurante }) {
  const { favoritos, alternarFavorito } = useUi();
  const fav = favoritos.includes(r.id);
  return (
    <li className="tarjeta-rest">
      <a href={enlaces.restaurante(r.id)} className="tarjeta-rest-enlace" aria-label={`${r.nombre}, ${r.categoria}, ${r.minutos[0]} a ${r.minutos[1]} minutos`}>
        <Portada rest={r} className="tarjeta-rest-portada" icono={48}>
          {r.envio === 0 && <span className="chip mini fija-izq">Envío gratis</span>}
        </Portada>
        <span className="fila entre">
          <span className="t3">{r.nombre}</span>
          <span className="chip mini"><IcoEstrella tam={12} /> {formatoCalificacion(r.calificacion)}</span>
        </span>
        <span className="peq suave">
          {r.minutos[0]}–{r.minutos[1]} min · {r.envio === 0 ? 'Envío gratis' : `Envío ${formatoCOP(r.envio)}`} · {r.categoria}
        </span>
      </a>
      <button
        type="button"
        className="fav"
        aria-pressed={fav}
        aria-label={fav ? `Quitar ${r.nombre} de favoritos` : `Guardar ${r.nombre} en favoritos`}
        onClick={() => alternarFavorito(r.id)}
      >
        <IcoCorazon tam={18} lleno={fav} />
      </button>
    </li>
  );
}

export function Inicio() {
  const sim = useSim();
  const ui = useUi();
  const { filtros, setFiltros } = ui;
  const lista = useMemo(() => filtrarRestaurantes(RESTAURANTES, filtros), [filtros]);
  const [promo, setPromo] = useState(0);
  const carrusel = useRef<HTMLUListElement>(null);

  const pedidoActivo = sim.ultimoPedidoClienteId ? sim.pedidos.get(sim.ultimoPedidoClienteId) : undefined;
  const hayActivo = pedidoActivo && pedidoActivo.fase !== 'entregado';

  const alDesplazar = () => {
    const el = carrusel.current;
    if (el) setPromo(Math.round(el.scrollLeft / (el.scrollWidth / PROMOCIONES.length)));
  };

  const tiempos = [20, 30, 45];
  const alternarPrecio = (n: number) =>
    setFiltros({ precios: filtros.precios.includes(n) ? filtros.precios.filter((x) => x !== n) : [...filtros.precios, n] });

  return (
    <div className="inicio">
      <h1 className="solo-lectores">Inicio</h1>
      <div className="inicio-cabecera">
        <div className="entrega">
          <label htmlFor="entrega-zona" className="peq suave"><IcoPin tam={13} /> Entregar en</label>
          <select id="entrega-zona" value={ui.zonaEntrega} onChange={(e) => ui.setZonaEntrega(Number(e.target.value))}>
            {ZONAS.map((z, i) => <option key={z.nombre} value={i}>{z.direccion}, {z.nombre}</option>)}
          </select>
        </div>
        <label className="buscador">
          <span className="solo-lectores">Busca restaurantes o platos</span>
          <IcoBuscar tam={20} />
          <input
            type="search" placeholder="Busca restaurantes o platos" value={filtros.texto}
            onChange={(e) => setFiltros({ texto: e.target.value })}
          />
        </label>
        <a className="btn" href={enlaces.carrito} aria-label={`Carrito, ${ui.totalUnidades} productos`}>
          <IcoCarrito tam={20} /><span className="solo-escritorio"> Carrito · {ui.totalUnidades}</span>
          {ui.totalUnidades > 0 && <span className="insignia solo-movil" aria-hidden="true">{ui.totalUnidades}</span>}
        </a>
      </div>

      <div className="inicio-cuerpo">
        <aside className="filtros-lado" aria-label="Filtros">
          <fieldset>
            <legend className="t3">Ordenar por</legend>
            {ORDENES.map((o) => (
              <label key={o.clave} className="opcion">
                <input type="radio" name="orden" checked={filtros.orden === o.clave} onChange={() => setFiltros({ orden: o.clave })} />
                {o.titulo}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="t3">Tiempo de entrega</legend>
            <div className="fila envolver">
              {tiempos.map((t) => (
                <button key={t} type="button" className="chip" aria-pressed={filtros.tiempoMax === t}
                  onClick={() => setFiltros({ tiempoMax: filtros.tiempoMax === t ? null : t })}>≤ {t} min</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="t3">Precio</legend>
            <div className="fila envolver">
              {[1, 2, 3].map((n) => (
                <button key={n} type="button" className="chip" aria-pressed={filtros.precios.includes(n)}
                  aria-label={`Precio ${'$'.repeat(n)}`} onClick={() => alternarPrecio(n)}>{'$'.repeat(n)}</button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="t3">Ofertas</legend>
            <label className="opcion"><input type="checkbox" checked={filtros.envioGratis} onChange={(e) => setFiltros({ envioGratis: e.target.checked })} /> Envío gratis</label>
            <label className="opcion"><input type="checkbox" checked={filtros.calif45} onChange={(e) => setFiltros({ calif45: e.target.checked })} /> Calificación 4,5+</label>
          </fieldset>
        </aside>

        <section className="inicio-principal" aria-label="Restaurantes">
          <ul className="categorias" aria-label="Categorías">
            {CATEGORIAS.map((c) => (
              <li key={c}>
                <button type="button" className="categoria" aria-pressed={filtros.carrusel === c}
                  onClick={() => setFiltros({ carrusel: filtros.carrusel === c ? null : c })}>
                  <span className="categoria-ico"><IcoCategoria nombre={c} /></span>
                  <span className="peq">{c}</span>
                </button>
              </li>
            ))}
          </ul>

          <div>
            <ul className="promos" ref={carrusel} onScroll={alDesplazar} aria-label="Promociones" tabIndex={0}>
              {PROMOCIONES.map((p) => (
                <li key={p.titulo} className={`promo promo-${p.tono}`}>
                  <span className="promo-texto"><b>{p.titulo}</b><span className="peq">{p.detalle}</span></span>
                </li>
              ))}
            </ul>
            <div className="puntos" aria-hidden="true">
              {PROMOCIONES.map((p, i) => <i key={p.titulo} className={i === promo ? 'on' : ''} />)}
            </div>
          </div>

          <div className="filtros-chips" role="group" aria-label="Filtros rápidos">
            <label className="chip chip-select">
              <span className="solo-lectores">Ordenar</span>
              <select value={filtros.orden} onChange={(e) => setFiltros({ orden: e.target.value as OrdenInicio })}>
                {ORDENES.map((o) => <option key={o.clave} value={o.clave}>{o.clave === 'recomendados' ? 'Ordenar: ' : ''}{o.titulo}</option>)}
              </select>
            </label>
            <button type="button" className="chip" aria-pressed={filtros.envioGratis} onClick={() => setFiltros({ envioGratis: !filtros.envioGratis })}>Envío gratis</button>
            <button type="button" className="chip" aria-pressed={filtros.tiempoMax === 30} onClick={() => setFiltros({ tiempoMax: filtros.tiempoMax === 30 ? null : 30 })}>Menos de 30 min</button>
            <button type="button" className="chip" aria-pressed={filtros.calif45} onClick={() => setFiltros({ calif45: !filtros.calif45 })}>★ 4,5+</button>
          </div>

          <div className="fila entre">
            <h2 className="t2">Cerca de ti</h2>
            <span className="peq suave" role="status">{lista.length === RESTAURANTES.length ? `Los ${lista.length} restaurantes` : `${lista.length} de ${RESTAURANTES.length}`}</span>
          </div>
          {lista.length ? (
            <ul className="rejilla-rest">{lista.map((r) => <TarjetaRestaurante key={r.id} r={r} />)}</ul>
          ) : (
            <p className="vacio" role="status">No hay restaurantes con esos filtros. Quita alguno para ver más.</p>
          )}
        </section>
      </div>

      {hayActivo && pedidoActivo && (
        <a className="cinta-pedido" href={enlaces.pedido(pedidoActivo.id)}>
          <span className="punto-vivo" aria-hidden="true" />
          <span className="crece">
            <b>Tu pedido llega en {estimarLlegada(sim, pedidoActivo).texto}</b>
            <br /><span className="peq">{fraseEstado(sim, pedidoActivo)} · Ver seguimiento</span>
          </span>
          <IcoDerecha />
        </a>
      )}
    </div>
  );
}
