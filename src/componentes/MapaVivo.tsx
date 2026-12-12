import { LngLatBounds, Map as MapaGL, Marker, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
// El worker se empaqueta con Vite y se le dice a MapLibre dónde está (por defecto lo busca junto al chunk y no existe ahí).
import urlWorker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { RESTAURANTES, ZONAS } from '../simulacion/datos';
import { formatoKm, minutosEta } from '../simulacion/formato';
import { aLonLat } from '../simulacion/proyeccion';
import type { FasePedido } from '../simulacion/tipos';
import { anilloZona, rotuloZona, lineas, rutasDelPedido, zonasGeoJson, type LonLat } from './mapaGeo';
import type { PropsMapa } from './Mapa';

setWorkerUrl(urlWorker);

const URL_ESTILOS = 'https://tiles.openfreemap.org/styles/';
const CENTRO_BOGOTA: LonLat = [-74.09, 4.65];

const FASE: Record<FasePedido, string> = {
  buscando: 'Buscando repartidor', hacia_comercio: 'Hacia el comercio', en_comercio: 'En el comercio', en_camino: 'En camino', entregado: 'Entregado',
};

const MOTO =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="5.5" cy="16.5" r="2.7"/><circle cx="18.5" cy="16.5" r="2.7"/><path d="M5.5 16.5h5.2l2.8-6.2h3.4M13.4 10.3l1.1-3h2.6M8.8 10.3h4.6"/></svg>';
const PIN =
  '<svg viewBox="0 0 30 40" width="30" height="40" aria-hidden="true"><path d="M15 38C15 38 3 24.5 3 14.5a12 12 0 0 1 24 0C27 24.5 15 38 15 38z" fill="#2B1B17" stroke="#fff" stroke-width="2.4"/><circle cx="15" cy="14.5" r="4.6" fill="#fff"/></svg>';

const estiloLocal = (oscuro: boolean): StyleSpecification => ({
  version: 8,
  sources: {},
  layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': oscuro ? '#1F1612' : '#EFE6DC' } }],
});

const leerOscuro = () => typeof document !== 'undefined' && document.documentElement.dataset.tema === 'oscuro';
const reducirMovimiento = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Tipo = 'rep' | 'rest' | 'dest';
interface Seleccion { tipo: Tipo; id: string }
interface Entrada { tipo: Tipo; id: string; m: Marker; el: HTMLButtonElement; x: number; y: number }

/** Cambia solo las clases `mk*` del marcador: las de MapLibre (posición y ancla) tienen que quedarse. */
function clasesMk(el: HTMLElement, clases: string): void {
  for (const c of [...el.classList]) if (c === 'mk' || c.startsWith('mk-')) el.classList.remove(c);
  clases.split(' ').filter(Boolean).forEach((c) => el.classList.add(c));
}

function crearEl(tipo: Tipo, texto: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.classList.add('mk', `mk-${tipo}`);
  if (tipo === 'rep') b.innerHTML = `<span class="mk-pulso" aria-hidden="true"></span><span class="mk-cuerpo" aria-hidden="true">${MOTO}</span>`;
  else if (tipo === 'rest') b.innerHTML = '<span class="mk-cuerpo" aria-hidden="true"></span>';
  else b.innerHTML = PIN;
  if (tipo === 'rest') (b.firstElementChild as HTMLElement).textContent = texto;
  return b;
}

export default function MapaVivo(props: PropsMapa) {
  const { sim, modo, pedido = null, zonaFoco = null, repartidor = null, descripcion } = props;
  const prop = useRef(props);
  prop.current = props;

  const caja = useRef<HTMLDivElement>(null);
  const contGL = useRef<HTMLDivElement>(null);
  const mapa = useRef<MapaGL | null>(null);
  const marcadores = useRef(new Map<string, Entrada>());
  const firmaRutas = useRef('');
  const etiquetasZona = useRef(new Map<number, Marker>());
  const [oscuro, setOscuro] = useState(leerOscuro);
  const oscuroRef = useRef(oscuro);
  oscuroRef.current = oscuro;
  const [baseFallo, setBaseFallo] = useState(false);
  const [sel, setSel] = useState<Seleccion | null>(null);
  const [siguiendo, setSiguiendo] = useState(true);
  const siguiendoRef = useRef(true);
  siguiendoRef.current = siguiendo;
  const selRef = useRef<Seleccion | null>(null);
  selRef.current = sel;

  // ---- datos derivados de esta vista ----
  const repId = modo === 'flota' ? null : pedido?.repartidorId ?? repartidor?.id ?? null;
  const rep = repId ? sim.repartidor(repId) : undefined;
  const alertasAbiertas = sim.procesador.alertasAbiertas();
  const detenidos = new Set(alertasAbiertas.map((a) => a.courier_id));

  // ---- cámara ----
  const encuadrar = (animar: boolean) => {
    const map = mapa.current;
    const c = caja.current;
    if (!map || !c) return;
    const { sim, modo, pedido, zonaFoco, repartidor } = prop.current;
    const pts: LonLat[] = [];
    if (modo === 'flota') {
      (zonaFoco !== null && zonaFoco !== undefined ? [zonaFoco] : ZONAS.map((_, i) => i)).forEach((i) => pts.push(...anilloZona(i)));
    } else {
      const r = pedido?.repartidorId ? sim.repartidor(pedido.repartidorId) : repartidor ?? undefined;
      if (pedido) {
        const t = RESTAURANTES[pedido.restauranteId];
        pts.push([t.lon, t.lat], aLonLat(pedido.destino));
        if (pedido.ruta) pts.push(...pedido.ruta.puntos.map(aLonLat));
      }
      if (r) {
        pts.push(aLonLat(r));
        if (r.tramo) pts.push(...r.tramo.ruta.puntos.map(aLonLat));
      }
      if (!pedido && r) anilloZona(r.zona).forEach((p) => pts.push(p));
    }
    if (pts.length === 0) return;
    const b = new LngLatBounds(pts[0], pts[0]);
    pts.forEach((p) => b.extend(p));
    const h = c.clientHeight;
    const w = c.clientWidth;
    const relleno = modo === 'flota'
      ? { top: 12, bottom: 12, left: 12, right: 12 }
      : {
          // deja libres los botones (derecha), la ficha de arriba y la hoja/chip de abajo
          top: Math.min(72, h * 0.3),
          bottom: Math.min(100, h * 0.3),
          left: Math.min(48, w * 0.1),
          right: w > 600 ? 110 : Math.max(80, w * 0.15),
        };
    map.fitBounds(b, { padding: relleno, maxZoom: modo === 'flota' ? 13 : 16, duration: animar && !reducirMovimiento() ? 600 : 0 });
  };

  // ---- capas propias (se vuelven a poner cada vez que cambia el estilo base) ----
  const actualizarRutas = () => {
    const map = mapa.current;
    if (!map || !map.getSource('ruta-falta')) return;
    const { sim, pedido } = prop.current;
    // Solo se vuelve a enviar a MapLibre cuando cambia algo visible: pedido, fase, tramo, recorrido (a ~15 m) o largo de la ruta.
    const rep = pedido?.repartidorId ? sim.repartidor(pedido.repartidorId) : undefined;
    const t = rep?.tramo;
    const firma = `${pedido?.id ?? ''}|${pedido?.fase ?? ''}|${t?.id ?? ''}|${t ? Math.round(t.recorrido) : ''}|${t?.ruta.total.toFixed(1) ?? ''}|${t?.previo?.length ?? 0}|${pedido?.ruta?.total.toFixed(1) ?? ''}`;
    if (firma === firmaRutas.current) return;
    firmaRutas.current = firma;
    const r = rutasDelPedido(sim, pedido);
    (map.getSource('ruta-hecha') as GeoJSONSource).setData(lineas(r.hecha));
    (map.getSource('ruta-falta') as GeoJSONSource).setData(lineas(r.falta));
    (map.getSource('ruta-entrega') as GeoJSONSource).setData(lineas(r.entrega));
  };

  const ponerCapas = () => {
    const map = mapa.current;
    if (!map) return;
    const osc = oscuroRef.current;
    const PRINCIPAL = osc ? '#FB8A3C' : '#EA580C'; // color principal de la marca (ruta)
    const halo = osc ? '#120C0A' : '#ffffff';
    firmaRutas.current = ''; // las fuentes se recrean con el estilo: hay que volver a llenarlas
    if (!map.getSource('zonas')) map.addSource('zonas', { type: 'geojson', data: zonasGeoJson() });
    for (const id of ['ruta-hecha', 'ruta-falta', 'ruta-entrega']) {
      if (!map.getSource(id)) map.addSource(id, { type: 'geojson', data: lineas([]) });
    }
    const antes = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    const capas: Parameters<MapaGL['addLayer']>[0][] = [
      { id: 'zonas-relleno', type: 'fill', source: 'zonas', paint: { 'fill-color': ['get', osc ? 'oscuro' : 'claro'], 'fill-opacity': osc ? 0.2 : 0.17 } },
      { id: 'zonas-borde', type: 'line', source: 'zonas', paint: { 'line-color': ['get', osc ? 'oscuro' : 'claro'], 'line-opacity': 0.9, 'line-width': 2 } },
      { id: 'ruta-entrega', type: 'line', source: 'ruta-entrega', layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': PRINCIPAL, 'line-opacity': 0.6, 'line-width': 4, 'line-dasharray': [1.6, 1.6] } },
      { id: 'ruta-hecha-borde', type: 'line', source: 'ruta-hecha', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': halo, 'line-opacity': 0.5, 'line-width': 7 } },
      { id: 'ruta-hecha', type: 'line', source: 'ruta-hecha', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': PRINCIPAL, 'line-opacity': 0.35, 'line-width': 4 } },
      { id: 'ruta-falta-borde', type: 'line', source: 'ruta-falta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': halo, 'line-opacity': 0.85, 'line-width': 7 } },
      { id: 'ruta-falta', type: 'line', source: 'ruta-falta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': PRINCIPAL, 'line-width': 4 } },
    ];
    for (const c of capas) if (!map.getLayer(c.id)) map.addLayer(c, antes);
    actualizarRutas();
  };

  // ---- marcadores ----
  const sincronizar = () => {
    const map = mapa.current;
    if (!map) return;
    const { sim, modo, pedido, repartidor } = prop.current;
    const deseados = new Map<string, { tipo: Tipo; id: string }>();
    if (modo === 'flota') {
      RESTAURANTES.forEach((r) => deseados.set(`rest:${r.id}`, { tipo: 'rest', id: String(r.id) }));
      sim.repartidores.forEach((r) => deseados.set(`rep:${r.id}`, { tipo: 'rep', id: r.id }));
    } else {
      if (pedido) deseados.set(`rest:${pedido.restauranteId}`, { tipo: 'rest', id: String(pedido.restauranteId) });
      const rid = pedido?.repartidorId ?? repartidor?.id;
      if (rid) deseados.set(`rep:${rid}`, { tipo: 'rep', id: rid });
    }
    if (pedido) deseados.set(`dest:${pedido.id}`, { tipo: 'dest', id: pedido.id });

    for (const [clave, e] of marcadores.current) {
      if (!deseados.has(clave)) {
        e.m.remove();
        marcadores.current.delete(clave);
      }
    }
    const detenidos = new Set(sim.procesador.alertasAbiertas().map((a) => a.courier_id));
    for (const [clave, d] of deseados) {
      let e = marcadores.current.get(clave);
      if (!e) {
        const rest = d.tipo === 'rest' ? RESTAURANTES[Number(d.id)] : undefined;
        const el = crearEl(d.tipo, rest ? rest.nombre.charAt(0).toUpperCase() : '');
        const seleccion: Seleccion = { tipo: d.tipo, id: d.id };
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          setSel(seleccion);
          if (d.tipo === 'rep') {
            const r = prop.current.sim.repartidor(d.id);
            if (r) prop.current.alSeleccionarRepartidor?.(r);
          }
        });
        // en seguimiento y repartidor el comercio se corre un poco para que la moto no lo tape cuando está en él
        const m = new Marker({ element: el, anchor: d.tipo === 'dest' ? 'bottom' : 'center', offset: d.tipo === 'rest' && modo !== 'flota' ? [18, -18] : [0, 0] });
        let ll: LonLat = CENTRO_BOGOTA;
        let x = 0, y = 0;
        if (d.tipo === 'rest') ll = [rest!.lon, rest!.lat];
        else if (d.tipo === 'dest') {
          const p = sim.pedidos.get(d.id);
          if (p) ll = aLonLat(p.destino);
        } else {
          const r = sim.repartidor(d.id);
          if (r) {
            const v = sim.posicionVisual(r);
            ll = aLonLat(v);
            x = v.x;
            y = v.y;
          }
        }
        m.setLngLat(ll).addTo(map);
        e = { ...d, m, el, x, y };
        marcadores.current.set(clave, e);
      }
      // textos y estado (cambian con la simulación)
      if (d.tipo === 'rep') {
        const r = sim.repartidor(d.id);
        if (!r) continue;
        const quieto = detenidos.has(r.id);
        const estado = quieto ? 'detenido' : r.pedidoId ? 'ocupado' : 'libre';
        clasesMk(e.el, `mk mk-rep mk-${estado}${modo === 'flota' ? ' mk-chico' : ''}${selRef.current?.tipo === 'rep' && selRef.current.id === r.id ? ' mk-sel' : ''}`);
        e.el.style.zIndex = quieto ? '5' : r.pedidoId ? '4' : '3';
        e.el.setAttribute('aria-label', `Repartidor ${r.nombre} ${r.id}, ${quieto ? 'detenido, alerta abierta' : r.pedidoId ? `con el pedido ${r.pedidoId}` : 'libre'}`);
      } else if (d.tipo === 'rest') {
        const r = RESTAURANTES[Number(d.id)];
        clasesMk(e.el, `mk mk-rest${modo === 'flota' ? ' mk-chico' : ''}${selRef.current?.tipo === 'rest' && selRef.current.id === d.id ? ' mk-sel' : ''}`);
        e.el.style.zIndex = '2';
        e.el.setAttribute('aria-label', `Restaurante ${r.nombre}, ${r.direccion}`);
      } else {
        const p = sim.pedidos.get(d.id);
        e.el.style.zIndex = '2';
        e.el.setAttribute('aria-label', p ? `Destino del pedido ${p.id}: ${p.direccion}` : 'Destino del pedido');
        clasesMk(e.el, `mk mk-dest${selRef.current?.tipo === 'dest' ? ' mk-sel' : ''}`);
      }
    }
  };

  const sincronizarZonas = () => {
    const map = mapa.current;
    if (!map) return;
    const { sim, modo, pedido, repartidor } = prop.current;
    const r = pedido?.repartidorId ? sim.repartidor(pedido.repartidorId) : repartidor;
    const visibles = new Set<number>();
    if (modo === 'flota') ZONAS.forEach((_, i) => visibles.add(i));
    else {
      if (pedido) {
        visibles.add(pedido.zonaDestino);
        visibles.add(RESTAURANTES[pedido.restauranteId].zona);
      }
      if (r) visibles.add(r.zona);
    }
    for (const [i, m] of etiquetasZona.current) {
      if (!visibles.has(i)) {
        m.remove();
        etiquetasZona.current.delete(i);
      }
    }
    for (const i of visibles) {
      if (etiquetasZona.current.has(i)) continue;
      const el = document.createElement('div');
      el.className = 'mapa-zona-nombre';
      el.textContent = ZONAS[i].nombre;
      etiquetasZona.current.set(i, new Marker({ element: el, anchor: 'top' }).setLngLat(rotuloZona(i)).addTo(map));
    }
  };

  // ---- creación y limpieza del mapa ----
  useEffect(() => {
    const cont = contGL.current;
    if (!cont) return;
    const reducido = reducirMovimiento();
    const map = new MapaGL({
      container: cont,
      style: estiloLocal(oscuroRef.current),
      center: CENTRO_BOGOTA,
      zoom: 10.5,
      minZoom: 9,
      maxZoom: 18,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      renderWorldCopies: false,
      fadeDuration: reducido ? 0 : 200,
    });
    mapa.current = map;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.on('style.load', ponerCapas);
    map.on('movestart', (e) => {
      if (caja.current) caja.current.dataset.idle = 'false';
      if ((e as { originalEvent?: unknown }).originalEvent) setSiguiendo(false);
    });
    map.on('idle', () => {
      if (caja.current) caja.current.dataset.idle = 'true';
    });
    map.on('error', (e) => {
      const ev = e as { sourceId?: string; tile?: unknown };
      if (ev.sourceId || ev.tile) setBaseFallo(true);
    });
    map.on('sourcedata', (e) => {
      const ev = e as { sourceId?: string; tile?: unknown; isSourceLoaded?: boolean };
      if (ev.sourceId === 'openmaptiles' && ev.tile && ev.isSourceLoaded) setBaseFallo(false);
    });

    const observador = new ResizeObserver(() => {
      map.resize();
      if (siguiendoRef.current) encuadrar(false); // al cambiar el tamaño (o al terminar de montarse) se vuelve a encuadrar
    });
    if (caja.current) observador.observe(caja.current);
    const cambioTema = new MutationObserver(() => setOscuro(leerOscuro()));
    cambioTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

    // Cada cuadro: mueve los repartidores (interpolando entre pasos) y, si hace falta, la cámara.
    let raf = 0;
    const cuadro = () => {
      raf = requestAnimationFrame(cuadro);
      const { sim } = prop.current;
      for (const e of marcadores.current.values()) {
        if (e.tipo !== 'rep') continue;
        const r = sim.repartidor(e.id);
        if (!r) continue;
        const v = sim.posicionVisual(r);
        if (v.x === e.x && v.y === e.y) continue;
        e.x = v.x;
        e.y = v.y;
        e.m.setLngLat(aLonLat(v));
      }
      const { modo, pedido, repartidor } = prop.current;
      const id = modo === 'flota' ? null : pedido?.repartidorId ?? repartidor?.id ?? null;
      const seguido = id ? marcadores.current.get(`rep:${id}`) : undefined;
      if (seguido && siguiendoRef.current && !map.isMoving() && caja.current) {
        const ll = seguido.m.getLngLat();
        const p = map.project(ll);
        const w = caja.current.clientWidth;
        const h = caja.current.clientHeight;
        if (p.x < w * 0.05 || p.x > w * 0.95 || p.y < h * 0.08 || p.y > h * 0.92) {
          if (reducirMovimiento()) map.jumpTo({ center: ll });
          else map.easeTo({ center: ll, duration: 500 });
        }
      }
    };
    raf = requestAnimationFrame(cuadro);

    return () => {
      cancelAnimationFrame(raf);
      observador.disconnect();
      cambioTema.disconnect();
      for (const e of marcadores.current.values()) e.m.remove();
      marcadores.current.clear();
      for (const m of etiquetasZona.current.values()) m.remove();
      etiquetasZona.current.clear();
      map.remove();
      mapa.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- estilo base según el tema (claro: positron, oscuro: dark) ----
  useEffect(() => {
    const map = mapa.current;
    if (!map) return;
    let cancelado = false;
    const ctl = new AbortController();
    const limite = setTimeout(() => ctl.abort(), 6000);
    fetch(`${URL_ESTILOS}${oscuro ? 'dark' : 'positron'}`, { signal: ctl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<StyleSpecification>;
      })
      .then((json) => {
        if (cancelado) return;
        setBaseFallo(false);
        map.setStyle(json, { diff: false });
      })
      .catch(() => {
        if (cancelado) return;
        setBaseFallo(true);
        if (map.getLayer('fondo')) map.setPaintProperty('fondo', 'background-color', oscuro ? '#1F1612' : '#EFE6DC');
      })
      .finally(() => clearTimeout(limite));
    return () => {
      cancelado = true;
      ctl.abort();
      clearTimeout(limite);
    };
  }, [oscuro]);

  // ---- cámara por vista: al cambiar pedido, fase, zona o repartidor ----
  const claveVista = `${modo}|${pedido?.id ?? ''}|${pedido?.fase ?? ''}|${zonaFoco ?? ''}|${repartidor?.id ?? ''}`;
  const claveRuta = `${rep?.tramo?.ruta.puntos.length ?? 0}|${pedido?.ruta?.puntos.length ?? 0}`;
  const ultimaVista = useRef('');
  useEffect(() => {
    const primera = ultimaVista.current === '';
    const cambioVista = ultimaVista.current !== claveVista;
    if (!cambioVista && !siguiendoRef.current) return; // si dejó de seguir, una ruta nueva no le mueve el mapa
    ultimaVista.current = claveVista;
    if (cambioVista) setSiguiendo(true);
    encuadrar(!primera);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveVista, claveRuta]);

  // ---- cada actualización de la simulación: marcadores, zonas y rutas ----
  useEffect(() => {
    sincronizar();
    sincronizarZonas();
    actualizarRutas();
  });

  // Pistas para pruebas y capturas: cuántos puntos tiene la ruta actual (2 = línea recta de respaldo).
  useEffect(() => {
    if (caja.current) caja.current.dataset.puntos = String(rep?.tramo?.ruta.puntos.length ?? pedido?.ruta?.puntos.length ?? 0);
  });

  // Esc cierra la tarjeta
  useEffect(() => {
    if (!sel) return;
    const alTecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSel(null);
    };
    document.addEventListener('keydown', alTecla);
    return () => document.removeEventListener('keydown', alTecla);
  }, [sel]);

  const resumen =
    descripcion ??
    (modo === 'flota'
      ? `Mapa real de Bogotá con las seis zonas: ${sim.ocupados()} de ${sim.repartidores.length} repartidores con pedido y ${detenidos.size} detenidos.`
      : pedido
        ? `Mapa del pedido ${pedido.id}: comercio, repartidor y punto de entrega.`
        : 'Mapa con la posición del repartidor.');

  return (
    <div className="mapa-vivo" ref={caja} role="region" aria-label={resumen} data-idle="false">
      <div className="mapa-gl" ref={contGL} />
      {baseFallo && <div className="mapa-aviso" role="status">Mapa base no disponible</div>}
      {modo !== 'flota' && rep && (
        <div className="mapa-controles">
          <button
            type="button" className="btn icono mapa-btn" aria-pressed={siguiendo}
            aria-label={siguiendo ? 'Dejar de seguir al repartidor' : 'Volver a centrar y seguir al repartidor'}
            title={siguiendo ? 'Dejar de seguir' : 'Volver a centrar'}
            onClick={() => {
              if (siguiendo) setSiguiendo(false);
              else {
                setSiguiendo(true);
                const v = sim.posicionVisual(rep);
                if (reducirMovimiento()) mapa.current?.jumpTo({ center: aLonLat(v) });
                else mapa.current?.easeTo({ center: aLonLat(v), duration: 400 });
              }
            }}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="6.5" fill={siguiendo ? 'currentColor' : 'none'} fillOpacity=".25" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
              {!siguiendo && <path d="M5 5l14 14" />}
            </svg>
          </button>
          <button
            type="button" className="btn icono mapa-btn" aria-label="Ver la ruta completa" title="Ver ruta completa"
            onClick={() => encuadrar(true)}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          </button>
        </div>
      )}
      {sel && <Tarjeta sim={sim} sel={sel} cerrar={() => setSel(null)} />}
      <p className="mapa-atrib">
        © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">colaboradores de OpenStreetMap</a> ·{' '}
        <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> ·{' '}
        <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a>
      </p>
    </div>
  );
}

function Tarjeta({ sim, sel, cerrar }: { sim: PropsMapa['sim']; sel: Seleccion; cerrar: () => void }) {
  let titulo = '';
  const filas: string[] = [];
  if (sel.tipo === 'rep') {
    const r = sim.repartidor(sel.id);
    if (!r) return null;
    const p = sim.pedidoDe(r);
    const quieto = p ? sim.procesador.alertaAbiertaDePedido(p.id) !== undefined : false;
    titulo = `${r.nombre} · ${r.id}`;
    filas.push(`${r.vehiculo} · ★ ${r.calificacion.toFixed(1).replace('.', ',')}`);
    if (!p) filas.push('Libre, sin pedido asignado');
    else {
      filas.push(`Pedido ${p.id} · ${FASE[p.fase]}${quieto ? ' · detenido' : ''}`);
      const eta = sim.procesador.etaRestante(p.id, sim.t);
      const dist = sim.procesador.distanciaRestante(p.id);
      filas.push(`ETA: ${eta !== null ? `${minutosEta(eta)} min` : 'aún sin calcular'}${dist !== null ? ` · faltan ${formatoKm(dist)}` : ''}`);
    }
  } else if (sel.tipo === 'rest') {
    const r = RESTAURANTES[Number(sel.id)];
    titulo = r.nombre;
    filas.push(`${r.categoria} · ${ZONAS[r.zona].nombre}`, r.direccion);
    const n = [...sim.activos].filter((p) => p.restauranteId === r.id).length;
    filas.push(`${n} ${n === 1 ? 'pedido activo' : 'pedidos activos'}`);
  } else {
    const p = sim.pedidos.get(sel.id);
    if (!p) return null;
    titulo = `Entrega del pedido ${p.id}`;
    filas.push(`Para ${p.clienteNombre}`, p.direccion, FASE[p.fase]);
  }
  return (
    <div className="mapa-tarjeta caja" role="dialog" aria-label={`Detalle: ${titulo}`}>
      <div className="fila entre">
        <b>{titulo}</b>
        <button type="button" className="btn icono peque" aria-label="Cerrar detalle del mapa" onClick={cerrar}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {filas.map((f) => <span key={f} className="peq">{f}</span>)}
    </div>
  );
}
