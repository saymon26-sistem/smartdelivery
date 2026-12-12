# SmartDelivery · app web

App de domicilios en Bogotá con **datos sintéticos**, hecha con Vite + React + TypeScript. Tiene tres vistas que comparten un solo estado en la misma pestaña:

- **Cliente** (`#cliente`): inicio con categorías y restaurantes, restaurante con menú, carrito y pago simulado, seguimiento del pedido con mapa.
- **Repartidor** (`#repartidor`): pedido asignado, ruta, y botones de "Recogido" y "Entregado".
- **Operaciones** (`#operaciones`): consola con KPIs, mapa de la flota, alertas, pedidos, eventos por partición y detalle.

Un pedido creado en Cliente aparece en Operaciones (origen "App cliente") y en la vista del repartidor asignado. No hay llaves de API ni cobros: el mapa es un mapa real de Bogotá con servicios públicos gratuitos (ver «El mapa») y el pago es una simulación sin campos de tarjeta.

## Cómo correrla

Requiere Node 20.19 o más nuevo (probada con Node 24).

```bash
npm install        # instala las dependencias en esta carpeta (nada global)
npm run dev        # servidor de desarrollo (http://localhost:5173)
npm run build      # revisa los tipos (tsc) y genera la carpeta dist/
npm run preview    # sirve dist/ para probar la versión compilada
npm test           # pruebas del motor y de las pantallas (vitest)
```

Rutas por hash: `#cliente`, `#cliente/restaurante/3`, `#cliente/carrito`, `#cliente/pedido/P0012`, `#repartidor`, `#operaciones`.

## Variable `VITE_API_URL` (opcional)

Si defines `VITE_API_URL`, Operaciones lee `GET ${VITE_API_URL}/pedidos` (API de pedidos del contenedor) cada 15 s, con un tiempo límite de 3 s. Esperado: `[{id, restaurante, total_cop, estado}]` con `estado` en `recibido | preparando | en_camino | entregado`. Esos pedidos se muestran aparte, marcados como **API**.

- Sin la variable, la app usa solo datos sintéticos.
- Si la API no responde, Operaciones muestra "API sin respuesta · datos sintéticos" y todo lo demás sigue funcionando.

```bash
cp .env.example .env   # y escribe la URL, por ejemplo VITE_API_URL=http://localhost:8080
```

Dos cosas a tener en cuenta:

- Vite incrusta la variable **al compilar** y queda visible en el JavaScript público. Pon solo una URL, nunca llaves ni secretos.
- Si la app se publica en HTTPS (Azure o GitHub Pages), la API también debe tener URL `https://`; el navegador bloquea las llamadas a `http://` desde una página segura (y se verá el aviso de "sin respuesta"). La API del contenedor ya responde con CORS abierto para `GET`.

## Desplegar gratis

La app es estática y usa rutas por hash, así que **no necesita reglas de reescritura** en ningún hosting.

### GitHub Pages (publicación actual)

La app está publicada en **https://saymon26-sistem.github.io/smartdelivery/**.

- `vite.config.ts` usa `base: '/smartdelivery/'`, la subruta del repositorio en Pages. Si cambias el nombre del repositorio, cambia también la base.
- El workflow [`.github/workflows/pages.yml`](.github/workflows/pages.yml) corre las pruebas, compila y publica en cada push a `main`. Pages está configurado con **Source: GitHub Actions**.
- La versión publicada funciona **sin API**, solo con datos sintéticos. La API de pedidos (carpeta `contenedor/` del proyecto) no está publicada: Hugging Face exige un plan de pago para Spaces Docker y en producción iría en Azure Container Apps.
- Para conectarla cuando exista una URL `https://`, crea la variable `VITE_API_URL` en **Settings → Secrets and variables → Actions → Variables** y vuelve a correr el workflow desde la pestaña **Actions** (botón *Run workflow*).

## Licencia de los datos

`src/simulacion/localidades.ts` es una base de datos derivada de OpenStreetMap y se distribuye bajo la **Open Database License (ODbL) 1.0**, © colaboradores de OpenStreetMap.

### Azure Static Web Apps (plan Free)

1. En el portal de Azure: **Crear un recurso → Static Web App**. Plan de hospedaje: **Free**. Elige suscripción, grupo de recursos y nombre.
2. En "Detalles de implementación" elige **GitHub**, inicia sesión y selecciona organización, repositorio y rama `main`.
3. En "Detalles de compilación" usa **Custom** con:
   - Ubicación de la aplicación: `app_web/app` (o `/` si la app está en la raíz del repositorio)
   - Ubicación de la API: vacío
   - Ubicación de salida: `dist`
4. Crea el recurso. Azure agrega un workflow a `.github/workflows/` y despliega con cada push. La URL (`https://….azurestaticapps.net`) sale en la página del recurso.
5. Para usar la API: en el workflow generado, dentro del paso `Azure/static-web-apps-deploy@v1`, agrega `env:` con `VITE_API_URL: https://tu-api...` (o `${{ vars.VITE_API_URL }}`).
6. Si el portal no ofrece alguna región por las restricciones de Azure for Students, elige otra de la lista: el contenido se sirve desde la red global de todas formas.

Sin GitHub Actions, también se puede subir `dist/` con la CLI de Static Web Apps: `npm run build` y luego `npx @azure/static-web-apps-cli deploy ./dist --deployment-token <token del recurso>` (el token está en el recurso, en "Administrar token de implementación"; no lo subas al repositorio).

## El mapa

Mapa real de calles de Bogotá, sin llaves ni tarjeta. Está en `src/componentes/` (`Mapa.tsx` es la envoltura y `MapaVivo.tsx` el mapa).

**Tecnología**
- **MapLibre GL JS** (`maplibre-gl`) dibuja el mapa con los estilos vectoriales gratuitos de **OpenFreeMap**: `positron` en modo claro y `dark` en modo oscuro (cambian solos con el tema, conservando zonas, rutas y marcadores).
- Se carga con `import()` dinámico: es un chunk aparte (~1,1 MB, ~306 kB gzip, más su worker de ~524 kB) que no pesa en la carga inicial.
- **Rutas por calles** con el servidor público de demostración de **OSRM** (`router.project-osrm.org`, perfil `driving`).
- **Atribución**: el mapa muestra siempre «© colaboradores de OpenStreetMap · OpenFreeMap · © OpenMapTiles» (con enlaces) en la esquina. Los datos son de OpenStreetMap contributors (ODbL), los teselados de OpenFreeMap/OpenMapTiles y las rutas de OSRM sobre datos de OpenStreetMap.

**Qué se ve**
- Las 6 **localidades reales completas** (Suba, Usaquén, Chapinero, Engativá, Teusaquillo y Kennedy), con su límite administrativo de OpenStreetMap, cada una de un color propio (relleno semitransparente y borde más fuerte) y con su nombre. Suba, Usaquén y Chapinero incluyen su parte rural de los cerros; los restaurantes y destinos siguen en calles urbanas.
- 12 restaurantes (círculo verde con la inicial) y destinos de entrega en coordenadas reales **sobre calles**: 6 a 8 destinos fijos por zona, con direcciones verosímiles; cada pedido elige uno con la semilla, así sigue siendo reproducible.
- Repartidores con una moto propia en SVG: naranja con pedido, gris cálido libre y rojo con pulso, borde discontinuo y un «!» si están detenidos (así no se confunde con el naranja aunque no se distinga bien rojo de naranja). El restaurante es un círculo verde `#15803d` con su inicial en blanco (5,0:1, AA). Los marcadores son botones enfocables con teclado; el pin del destino usa la tinta oscura.
- Ruta activa de 4 px: lo recorrido va tenue, lo que falta sólido y el tramo del comercio al cliente punteado.
- **Seguimiento** y **Repartidor**: encuadran la ruta (`fitBounds`) y siguen al repartidor; hay un botón para dejar de seguir / volver a centrar y otro para ver la ruta completa. **Operaciones**: toda Bogotá con zonas, repartidores y alertas resaltadas; el filtro por zona encuadra esa zona.

**Cómo se conecta con el motor**
- El motor sigue en **metros** (`src/simulacion/proyeccion.ts`): una proyección equirectangular local centrada en Bogotá (4,65°N, 74,09°O) convierte lat/lon a metros y de vuelta (error de ida y vuelta < 1 m, con prueba). El procesador recibe metros, igual que antes, y las reglas no cambian (GPS cada 15 s, `event_id`, 30 m en 10 min, EMA 0,8/0,2 desde 5 m/s, `crc32 % 6`).
- Cada repartidor avanza por la **polilínea** de su tramo según su velocidad. El mapa **interpola** su posición en cada cuadro (`requestAnimationFrame`) entre los dos últimos pasos simulados, por eso se ve fluido incluso a 1×.

**Distancia y ETA coherentes en todas las vistas**
- El GPS del generador lleva un campo opcional `restante_m`: los metros que faltan **por la polilínea de la ruta**, como los conocería la app del repartidor. El procesador usa `restante_m` si viene y, si no, la recta hasta el destino (como `processor.py`). La fórmula no cambia: **ETA = restante ÷ velocidad EMA** (0,8·anterior + 0,2·nueva, desde 5 m/s). Está documentado en un comentario de `procesador.ts`.
- Seguimiento («a X km»), Repartidor («X km · Y min», con el pedido en camino) y la tarjeta del mapa leen el mismo número del procesador (`distanciaRestante` y `etaRestante`), así que coinciden a la misma hora. Antes de recoger, Repartidor muestra la ruta hasta el comercio más la del comercio al cliente.

**Cobertura de OSRM a 30× (medida)**
- Medición: 10 minutos de reloj a 30× con el servidor público real (`MEDIR_OSRM=1 npx vitest run src/simulacion/cobertura.medicion.test.ts`; no corre con `npm test`). Se cuenta el porcentaje de tramos (repartidor → comercio y comercio → cliente) que **terminan con la ruta por calles ya cargada**; un pedido del cliente nuevo cada 90 s.
- **Antes** de compartir rutas: 99,1 % (426 de 430 tramos), 334 peticiones. **Después**: 99,3 % (407 de 410), 263 peticiones (−21 %). Los pedidos del cliente: 100 % en las dos mediciones (van primero en la cola).
- Cómo se comparte: la caché por par comercio → destino ya servía a todos los pedidos repetidos (los destinos son una lista fija); ahora, además, el tramo destino → comercio reutiliza esa ruta **al revés** (ojo: puede ignorar un sentido único) y el origen del tramo hacia el comercio se redondea a una rejilla de ~150 m para compartir rutas entre repartidores cercanos; la ruta se empalma desde la posición exacta del repartidor.
- Límite: el servidor demo da 1 petición por segundo. Con 30× la simulación pide ≈0,5 rutas/s, así que alcanza; a 60× o con muchos más pedidos habría tramos en línea recta (la medición solo vale para 30×).

**Límites de OSRM y respaldo en línea recta**
- El servidor de demostración es compartido y pide uso moderado, así que la app: hace **como máximo 1 petición por segundo**, de una en una y en cola (el pedido del cliente va primero); guarda una **caché en memoria** por par origen-destino (redondeado a ~11 m); usa un **timeout de 4 s**; y salta las peticiones que ya no hacen falta. No hay peticiones por cuadro ni por render: solo una por tramo.
- Ante un 429, un 5xx o un timeout se **pausa toda la cola 45 s** (además de recordar el fallo de ese par 60 s). Se descarta la respuesta entera si alguna coordenada no es numérica.
- En desarrollo, React StrictMode desmonta y vuelve a montar; la cola de OSRM solo se cancela en el desmontaje real, no en ese remontaje.
- Si OSRM falla, tarda o no hay red, el repartidor sigue en **línea recta** sin romperse, y el fallo se recuerda 60 s para no insistir. Si la ruta llega con el viaje en marcha, se empalma desde donde está el repartidor, sin saltos. Para uso real habría que desplegar un OSRM propio.
- Si los teselados no cargan (sin red), el mapa no se rompe: se ven zonas, rutas y marcadores sobre un fondo liso con el aviso «Mapa base no disponible». Si MapLibre falla del todo (por ejemplo, sin WebGL), un *error boundary* oculta solo el mapa y deja funcionando el resto de la pantalla.

## Localidades (datos de OpenStreetMap)

- Los límites están en `src/simulacion/localidades.ts` (unos 61 kB): relaciones `boundary=administrative` de OpenStreetMap — Suba 2214884, Usaquén 2214885, Chapinero 1379547, Engativá 2214883, Teusaquillo 2216632 y Kennedy 4740229 —, descargadas de Nominatim el 2026-12-11 (una sola consulta `lookup` con `polygon_geojson=1`).
- Se simplificaron con Douglas-Peucker (~2 m) con un script propio, sin dependencias nuevas, conservando los vértices de los bordes compartidos para que las localidades vecinas encajen sin huecos.
- **Atribución (ODbL)**: © colaboradores de OpenStreetMap, datos bajo licencia Open Database License 1.0 (https://www.openstreetmap.org/copyright). Si redistribuyes los datos derivados, mantén esta atribución y la misma licencia.
- Carga inicial: `localidades.ts` (~17 kB gzip) viaja en el chunk inicial porque `datos.ts` lo importa y Operaciones, que se carga junto con la app, calcula la zona de un punto con él. Cargarlo aparte exigiría volver perezosa la vista de Operaciones y cambiar las pruebas de pantallas, así que se dejó así.
- Operaciones calcula la zona de cada punto con estos polígonos. Cuatro destinos que quedaban fuera del límite real se movieron a calles reales dentro de su localidad.

## Paleta (sector domicilios)

| Uso | Claro | Oscuro |
|---|---|---|
| Marca: ruta, marcadores con pedido, barras | `#ea580c` | `#fb8a3c` |
| Botones y chips activos | `#c2410c` (hover `#9a3412`) con texto blanco | `#fb8a3c` con texto `#1a120f` |
| Tinta, encabezados y barra superior | `#2b1b17` | `#fbefe6` (barra `#120c0a`) |
| Fondo / superficie | `#fff8f1` / `#ffffff` | `#1a120f` / `#261a16` |
| Texto suave | `#6b5b53` | `#c9b8ae` |
| Éxito (comercios) | `#15803d` | `#22c55e` |
| Alerta (detenido) | `#c81e1e` | `#dc2626` |
| Destacado (estrellas y etiquetas de promo) | `#f5b700` | igual |
| Libre | `#8a7e78` | `#a89a92` |

- **Nota de contraste**: el blanco sobre `#ea580c` da solo 3,6:1, así que ahí se usa solo para íconos (mínimo 3:1) y para la ruta; los botones con texto usan `#c2410c` con texto blanco (5,2:1). El destacado `#f5b700` nunca lleva texto sobre blanco: se usa con texto `#2b1b17` (9,2:1) o como relleno de estrella.
- Parejas principales (claro): tinta/blanco 16,5:1; suave/blanco 6,5:1; blanco/`#c2410c` 5,2:1; blanco/`#9a3412` 7,3:1; blanco/éxito 5,0:1; blanco/alerta 5,7:1; alerta-fuerte/su fondo 6,7:1; éxito-fuerte/su fondo 6,5:1; texto de la barra `#f3e4da`/`#2b1b17` 13,3:1. Oscuro: tinta/panel 15,0:1; suave/panel 8,8:1; `#1a120f`/`#fb8a3c` 7,7:1; acento-texto/panel 10,0:1.
- Zonas: seis tonos fríos o neutros, separados entre sí y de los estados de los marcadores (naranja, rojo, gris cálido y verde de comercio): Suba azul pizarra `#3e6c9c`, Usaquén violeta `#7e22ce`, Chapinero gris azulado `#64748b`, Engativá rosa `#d13f9a`, Teusaquillo índigo `#4338ca` y Kennedy cian `#0e7490`; en oscuro, versiones más claras (`#7fa6d6`, `#c084fc`, `#94a3b8`, `#f472b6`, `#818cf8`, `#22d3ee`). El borde da 3,5:1 o más contra el mapa claro y 6:1 o más contra el oscuro. Los chips del filtro llevan un punto del mismo color. El marcador de comercio lleva un aro blanco grueso y sombra para destacar sobre cualquier zona; las portadas de restaurante usan 12 degradados cálidos y verdes fijos.

## Cómo encaja en la arquitectura

El **frontend** es esta app estática (Azure Static Web Apps o GitHub Pages). La **API de pedidos** corre aparte en un contenedor (`contenedor/`) y la app la consulta con `GET /pedidos` para mostrar sus pedidos en Operaciones. El **bus de eventos** del prototipo de streaming (generador → bus con 6 particiones → procesador) está reimplementado dentro de la app en TypeScript, para que la demo funcione sola en el navegador: es la misma lógica de `processor.py` y `bus.py`, pero en memoria. En una versión de producción el frontend leería los eventos del procesador real en vez de simularlos.

## Reglas de negocio implementadas

Todo el motor está en `src/simulacion/` (TypeScript puro, sin React, con pruebas).

- **Semilla fija**: PRNG mulberry32 con semilla 42; el mismo arranque da siempre el mismo resultado. El tiempo avanza en pasos de 1 s simulado. El reloj empieza a las 12:00; se puede pausar, reiniciar y cambiar la velocidad (1×, 10×, 30×, 60×; 30× por defecto).
- **Datos**: 12 restaurantes inventados con menú de 4 a 8 platos en COP, 36 repartidores (R01 a R36) y 6 zonas (Suba, Usaquén, Chapinero, Engativá, Teusaquillo, Kennedy). Un pedido nuevo se asigna al repartidor libre y conectado más cercano al comercio.
- **Flujo**: el generador emite eventos `{event_id, tipo: gps | estado, courier_id, order_id, ts_event, ...}`; el bus los reparte en **6 particiones** con `crc32(courier_id) % 6` (igual que `zlib.crc32` en `bus.py`); el procesador los consume en orden.
- **GPS cada 15 s** de tiempo simulado por repartidor.
- **Duplicados**: el generador duplica ~2 % de los eventos a propósito (mismo `event_id`); el procesador los descarta y los cuenta.
- **Velocidad reciente**: media móvil exponencial como `processor.py`. Empieza en 5 m/s y se actualiza con `vel = 0.8·vel + 0.2·clamp(v, 0.5, 12)` solo si `0 < dt ≤ 30` s.
- **Alerta de estancamiento**: hay un punto ancla. Si el repartidor se aleja más de 30 m del ancla, el ancla y la hora de movimiento se reinician. Si el pedido va en camino y pasaron 600 s o más sin moverse, se dispara **una alerta por episodio**. Se cierra cuando el repartidor vuelve a moverse o entrega; en Operaciones también se puede resolver a mano. Una diferencia con `processor.py`: al registrar "recogido" se reinicia el ancla, para que la espera en el comercio no cuente como estar quieto en camino.
- **ETA** = distancia restante ÷ velocidad reciente (con un mínimo de 1 m/s), recalculado con cada GPS. La interfaz muestra el ETA y las alertas que salen **del procesador**, no de la "verdad" del simulador. Antes de ir en camino se muestra el rango de tiempo del restaurante. El **error del ETA** (mediana, en minutos) compara el ETA calculado al pasar la mitad del trayecto con lo que realmente tardó.
- **Viajes con pausa larga**: 8 % de los viajes (y siempre el pedido P0002) se detiene entre 12 y 18 minutos en mitad del trayecto, para que se vea la alerta.
- **Estados del pedido** que ve el cliente: confirmado, preparando, recogido, en camino y entregado, con la hora de cada uno (la registra el procesador).
- **Envío gratis en el primer pedido** del cliente desde $20.000; tarifa de servicio de $1.500; propina elegida por el cliente.
- **Repartidor automático o manual**: cada repartidor avanza solo (va al comercio, espera que el pedido esté listo, lo recoge, lo lleva y lo entrega). Si activas **"Controlar yo este repartidor"**, sigue desplazándose solo, pero espera tus botones: "Recogido" (en celular, deslizar; con teclado, flechas o Intro) y "Entregado", que solo se habilita después de recoger. Si pulsas un botón antes de que llegue, se asume que ya llegó y salta a ese punto. Un repartidor controlado a mano que se queda quieto con el pedido en camino genera una alerta, igual que cualquier otro.

## Estructura

```
src/
  simulacion/   motor puro: prng, crc32, datos, proyeccion, rutas, bus, procesador, motor, precios (+ pruebas)
  api/          lectura opcional de /pedidos con tiempo límite (+ pruebas)
  estado/       contextos de React: simulador, API y estado de la interfaz
  componentes/  mapa real (MapLibre, en un chunk aparte), íconos propios, deslizar para confirmar, piezas comunes
  vistas/       cliente (4 pantallas), repartidor, operaciones
  estilos/      CSS propio con variables, modo claro y oscuro
```

Accesibilidad: objetivos táctiles de 44 px como mínimo, foco visible, contraste AA (los textos de alerta y éxito sobre blanco usan variantes más oscuras que los colores de relleno; el detalle de contrastes está en «Paleta»), `prefers-reduced-motion` respetado y mapa con rol y descripción. El modo oscuro sigue la preferencia del sistema y se puede cambiar con el interruptor de la barra (se guarda en `localStorage`).
