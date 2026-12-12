import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { Simulacion } from './motor';
import { RutasOsrm } from './rutas';

/**
 * Medición manual (no corre con `npm test`): % de tramos que terminan con ruta real de OSRM.
 * Uso: MEDIR_OSRM=1 [COMPARTIR=0] [SALIDA=archivo.txt] npx vitest run src/simulacion/cobertura.medicion.test.ts   (dura 10 min de reloj, a 30×)
 * Usa el servidor público de demostración respetando 1 petición por segundo.
 */
describe.skipIf(!process.env.MEDIR_OSRM)('cobertura de OSRM a 30×', () => {
  it('mide 10 minutos de reloj', async () => {
    const osrm = new RutasOsrm({ compartirRutas: process.env.COMPARTIR !== '0' });
    const sim = new Simulacion(osrm);
    const MIN = Number(process.env.MINUTOS ?? 10);
    const t0 = Date.now();
    let ultimoCliente = -1e9;
    const zonas = [2, 0, 5];
    let k = 0;
    while (Date.now() - t0 < MIN * 60_000) {
      await new Promise((r) => setTimeout(r, 100));
      sim.avanzar(0.1 * 30);
      if (Date.now() - ultimoCliente > 90_000) {
        ultimoCliente = Date.now();
        const rest = k % 12;
        sim.crearPedidoCliente({ restauranteId: rest, zonaDestino: zonas[k++ % 3], lineas: [{ platoId: rest * 100, nombre: 'x', cantidad: 1, precio: 10000 }], propina: 0, metodoPago: 'tarjeta' });
      }
    }
    const c = sim.cobertura;
    const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : 'n/a');
    const texto = (`COBERTURA tramos=${c.tramos} conRuta=${c.conRuta} (${pct(c.conRuta, c.tramos)} %) | cliente tramos=${c.tramosCliente} conRuta=${c.conRutaCliente} (${pct(c.conRutaCliente, c.tramosCliente)} %) | peticiones OSRM=${osrm.peticiones}`);
    writeFileSync(process.env.SALIDA ?? 'cobertura.txt', texto + '\n');
    osrm.detener();
  }, 12 * 60_000 + 60_000);
});
