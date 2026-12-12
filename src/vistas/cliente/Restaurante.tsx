import { useState } from 'react';
import { ControlCantidad, Portada } from '../../componentes/Piezas';
import { IcoBuscar, IcoCarrito, IcoCorazon, IcoEstrella, IcoFlecha, IcoPin } from '../../componentes/Iconos';
import { useUi } from '../../estado/ui';
import { useSim } from '../../estado/sim';
import { RESTAURANTES, ZONAS, todosLosPlatos } from '../../simulacion/datos';
import { formatoCOP, formatoCalificacion, formatoMiles } from '../../simulacion/formato';
import { calcularTotales } from '../../simulacion/precios';
import type { Plato, Restaurante as Rest } from '../../simulacion/tipos';
import { enlaces } from '../../router';

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function FilaPlato({ rest, plato }: { rest: Rest; plato: Plato }) {
  const ui = useUi();
  const cantidad = ui.restauranteCarrito === rest.id ? (ui.cantidades[plato.id] ?? 0) : 0;
  return (
    <li className="plato">
      <div className="col crece">
        <span className="t3">{plato.nombre}</span>
        <span className="peq suave">{plato.descripcion}</span>
        <span className="neg">{formatoCOP(plato.precio)}</span>
      </div>
      <div className="plato-imagen">
        <Portada rest={rest} className="plato-portada" icono={30} />
        <span className="plato-control">
          <ControlCantidad cantidad={cantidad} nombre={plato.nombre} alMas={() => ui.agregar(rest.id, plato.id)} alMenos={() => ui.quitar(plato.id)} />
        </span>
      </div>
    </li>
  );
}

function CarritoLateral({ ir }: { ir: boolean }) {
  const ui = useUi();
  const sim = useSim();
  if (ui.restauranteCarrito === null) {
    return <p className="vacio">Tu carrito está vacío. Agrega platos con el botón “+”.</p>;
  }
  const rest = RESTAURANTES[ui.restauranteCarrito];
  const t = calcularTotales(rest, ui.lineas, 0, sim.pedidosCliente === 0);
  return (
    <>
      <h2 className="t2">Tu pedido</h2>
      <span className="peq suave">{rest.nombre}</span>
      <ul className="lista-simple">
        {ui.lineas.map((l) => (
          <li key={l.platoId} className="fila entre"><span>{l.cantidad}× {l.nombre}</span><b>{formatoCOP(l.precio * l.cantidad)}</b></li>
        ))}
      </ul>
      <div className="sep" />
      <div className="fila entre suave"><span>Envío</span><span>{t.envio === 0 ? 'Gratis' : formatoCOP(t.envio)}</span></div>
      <div className="fila entre"><b>Subtotal</b><b>{formatoCOP(t.subtotal)}</b></div>
      {ir && <a className="btn pri ancho" href={enlaces.carrito}>Ir a pagar</a>}
    </>
  );
}

export function Restaurante({ id }: { id: number }) {
  const ui = useUi();
  const sim = useSim();
  const rest = RESTAURANTES[id];
  const [busqueda, setBusqueda] = useState('');
  const [seccionActiva, setSeccionActiva] = useState(0);

  if (!rest) {
    return (
      <div className="vacio-pagina">
        <h1 className="t1">No encontramos ese restaurante</h1>
        <a className="btn pri" href={enlaces.inicio}>Volver al inicio</a>
      </div>
    );
  }

  const populares = todosLosPlatos(rest).filter((p) => p.popular);
  const q = normalizar(busqueda.trim());
  const coincide = (p: Plato) => !q || normalizar(`${p.nombre} ${p.descripcion}`).includes(q);
  const secciones = [{ titulo: 'Más pedidos', platos: populares }, ...rest.menu]
    .map((s) => ({ ...s, platos: s.platos.filter(coincide) }))
    .filter((s) => s.platos.length > 0);

  const irASeccion = (i: number) => {
    setSeccionActiva(i);
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(`seccion-${i}`)?.scrollIntoView({ behavior: reducido ? 'auto' : 'smooth', block: 'start' });
  };

  const fav = ui.favoritos.includes(rest.id);
  const t = ui.restauranteCarrito !== null
    ? calcularTotales(RESTAURANTES[ui.restauranteCarrito], ui.lineas, 0, sim.pedidosCliente === 0)
    : null;

  return (
    <div className="rest">
      <Portada rest={rest} className="rest-portada" icono={96}>
        <a className="btn rest-volver" href={enlaces.inicio}><IcoFlecha tam={18} /> <span className="solo-escritorio">Volver</span><span className="solo-lectores solo-movil">Volver al inicio</span></a>
        <button type="button" className="btn icono rest-fav" aria-pressed={fav} aria-label={fav ? 'Quitar de favoritos' : 'Guardar en favoritos'} onClick={() => ui.alternarFavorito(rest.id)}>
          <IcoCorazon tam={20} lleno={fav} />
        </button>
      </Portada>

      <div className="rest-cuerpo">
        <nav className="rest-indice" aria-label="Secciones del menú">
          <span className="peq suave">MENÚ</span>
          {secciones.map((s, i) => (
            <button key={s.titulo} type="button" aria-current={seccionActiva === i ? 'true' : undefined} onClick={() => irASeccion(i)}>{s.titulo}</button>
          ))}
        </nav>

        <div className="rest-principal">
          <header className="rest-encabezado">
            <Portada rest={rest} className="rest-logo" icono={34} />
            <div className="col crece">
              <h1 className="t1">{rest.nombre}</h1>
              <span className="suave">{rest.categoria} · {ZONAS[rest.zona].nombre} · {'$'.repeat(rest.precioNivel)}</span>
              <span className="peq suave"><IcoPin tam={12} /> {rest.direccion}</span>
            </div>
            <div className="fila envolver">
              <span className="chip"><IcoEstrella tam={13} /> {formatoCalificacion(rest.calificacion)} ({formatoMiles(rest.resenas)})</span>
              <span className="chip">{rest.minutos[0]}–{rest.minutos[1]} min</span>
              <span className="chip">{rest.envio === 0 ? 'Envío gratis' : `Envío ${formatoCOP(rest.envio)}`}</span>
            </div>
          </header>

          {ui.aviso && <p className="aviso" role="status">{ui.aviso}</p>}

          <label className="buscador buscador-menu">
            <span className="solo-lectores">Buscar en el menú</span>
            <IcoBuscar tam={18} />
            <input type="search" placeholder="Buscar en el menú" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </label>

          <nav className="pestanas-menu" aria-label="Secciones del menú (móvil)">
            {secciones.map((s, i) => (
              <button key={s.titulo} type="button" aria-current={seccionActiva === i ? 'true' : undefined} onClick={() => irASeccion(i)}>{s.titulo}</button>
            ))}
          </nav>

          {secciones.length === 0 && <p className="vacio" role="status">Ningún plato coincide con “{busqueda}”.</p>}
          {secciones.map((s, i) => (
            <section key={s.titulo} id={`seccion-${i}`} className="rest-seccion" aria-labelledby={`seccion-t-${i}`}>
              <h2 className="t2" id={`seccion-t-${i}`}>{s.titulo}</h2>
              <ul className="platos">{s.platos.map((p) => <FilaPlato key={p.id} rest={rest} plato={p} />)}</ul>
            </section>
          ))}
        </div>

        <aside className="rest-carrito caja" aria-label="Carrito">
          <CarritoLateral ir />
        </aside>
      </div>

      {t && ui.totalUnidades > 0 && (
        <div className="barra-carrito">
          <a className="btn pri ancho barra-carrito-btn" href={enlaces.carrito}>
            <span className="chip mini claro">{ui.totalUnidades}</span>
            <span><IcoCarrito tam={18} /> Ver carrito</span>
            <span>{formatoCOP(t.subtotal)}</span>
          </a>
        </div>
      )}
    </div>
  );
}
