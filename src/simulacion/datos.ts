import { LOCALIDADES } from './localidades';
import { aLonLat, aUnidades } from './proyeccion';
import type { Lugar, Plato, Punto, Restaurante, SeccionMenu, Vehiculo, Zona } from './tipos';

/** [dirección, lat, lon]: puntos reales sobre calles (ajustados con OSRM "nearest"), lejos de parques y humedales. */
type LugarCrudo = [string, number, number];

function lugar([direccion, lat, lon]: LugarCrudo): Lugar {
  return { direccion, lat, lon, punto: aUnidades(lat, lon) };
}

interface ZonaCruda {
  nombre: string;
  destinos: LugarCrudo[];
}

const ZONAS_CRUDAS: ZonaCruda[] = [
  {
    nombre: 'Suba',
    destinos: [
      ['Cra. 91 #146-18', 4.74104, -74.08421], ['Cra. 95 #141-40', 4.73290, -74.09081], ['Cl. 156B #92-10', 4.75608, -74.08696],
      ['Cl. 128B #84-22', 4.72021, -74.07919], ['Av. Calle 153 #60-35', 4.74225, -74.06433], ['Cra. 80 #150-12', 4.74770, -74.07516],
    ],
  },
  {
    nombre: 'Usaquén',
    destinos: [
      ['Cra. 11B Bis #121-18', 4.70304, -74.03513], ['Av. Cra. 19 #139-24', 4.72096, -74.04672], ['Cl. 138 #6-40', 4.71494, -74.02902],
      ['Cl. 150 #9-12', 4.72807, -74.03297], ['Cra. 22 #165-30', 4.74972, -74.04487], ['Cl. 163 #16-50', 4.74318, -74.04496],
      ['Cl. 144 #12-20', 4.72482, -74.04008],
    ],
  },
  {
    nombre: 'Chapinero',
    destinos: [
      ['Cra. 13 #93-20', 4.67706, -74.04910], ['Cra. 12 #82-14', 4.66666, -74.05395], ['Cl. 73 #9-30', 4.65884, -74.05876],
      ['Cl. 77 #10-25', 4.65998, -74.05302], ['Av. Cra. 3 #52-18', 4.63898, -74.05973], ['Cra. 10 #53-40', 4.64098, -74.06387],
    ],
  },
  {
    nombre: 'Engativá',
    destinos: [
      ['Cl. 66A #101-30', 4.69282, -74.11411], ['Cra. 107 Bis #76-40', 4.70799, -74.12297], ['Cl. 64C #92-15', 4.67983, -74.10515],
      ['Cl. 71A Bis #104-20', 4.69986, -74.11495], ['Cl. 86A #92-30', 4.70999, -74.10001], ['Cra. 76 #66-12', 4.68821, -74.10032],
    ],
  },
  {
    nombre: 'Teusaquillo',
    destinos: [
      ['Dg. 48 #20-12', 4.63692, -74.07205], ['Cl. 59 #28-30', 4.65022, -74.08192], ['Cl. 38 #36-20', 4.62638, -74.08000],
      ['Cra. 51 #52-18', 4.64591, -74.08787], ['Cra. 42 #36-30', 4.62728, -74.08703], ['Av. Cra. 30 #49-30', 4.64969, -74.07823],
    ],
  },
  {
    nombre: 'Kennedy',
    destinos: [
      ['Av. Américas #68-30', 4.62977, -74.12802], ['Cl. 39B Sur #79-20', 4.61897, -74.15219], ['Cra. 72J #38-40', 4.60502, -74.15003],
      ['Cra. 68G Bis #38-12', 4.61004, -74.13305], ['Dg. 38 Sur #80-14', 4.63296, -74.15496], ['Av. Cra. 80 #8-35', 4.64187, -74.14480],
      ['Cl. 2A #74-20', 4.62458, -74.14004], ['Cl. 41F Bis Sur #81-12', 4.61498, -74.15803],
    ],
  },
];

export const ZONAS: Zona[] = ZONAS_CRUDAS.map((z) => {
  const destinos = z.destinos.map(lugar);
  // el polígono es el límite real de la localidad (OpenStreetMap)
  const loc = LOCALIDADES.find((l) => l.nombre === z.nombre)!;
  return { nombre: z.nombre, poligono: loc.poligono, direccion: destinos[0].direccion, casa: destinos[0].punto, destinos };
});

/** Índice de la zona que contiene el punto (por su polígono), o -1 si está en una vía fuera de las zonas. */
export function zonaDePunto(p: Punto): number {
  const [lon, lat] = aLonLat(p);
  return ZONAS.findIndex((z) => dentroDe(z.poligono, lat, lon));
}

export function dentroDe(poligono: [number, number][], lat: number, lon: number): boolean {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const [la, lo] = poligono[i];
    const [lb, lp] = poligono[j];
    if (la > lat !== lb > lat && lon < ((lp - lo) * (lat - la)) / (lb - la) + lo) dentro = !dentro;
  }
  return dentro;
}

/** Ubicación real de cada restaurante (aparte de los destinos de su zona). */
const UBICACION_RESTAURANTE: Record<string, LugarCrudo> = {
  'Arepas La 80': ['Cl. 62 #13-20', 4.64895, -74.06398],
  'Pizzería Toscana': ['Av. Cra. 9 #119-35', 4.69900, -74.03310],
  'Sushi Kenzo': ['Av. Cra. 15 #116-40', 4.69850, -74.04298],
  'Corrientazo Doña Rosa': ['Cra. 78K #38-10', 4.62791, -74.14989],
  'Burger Patio': ['Cl. 120 #72-15', 4.70607, -74.07600],
  'Panadería El Trigal': ['Cl. 82 #100-12', 4.71384, -74.11016],
  'Wok Express': ['Cl. 42 #24-18', 4.63303, -74.07899],
  'Frutería Tropical': ['Av. Transversal 76 #131-20', 4.72799, -74.07481],
  'Pollo Dorado': ['Cra. 89B #74-25', 4.70201, -74.10602],
  'Café Montaña': ['Cra. 7A #64-50', 4.65201, -74.05802],
  'Tacos Chilangos': ['Cl. 38B Sur #72-15', 4.61197, -74.14505],
  'Ensaladas Verde': ['Cl. 53B Bis #24-40', 4.64408, -74.07495],
};

export const CATEGORIAS = [
  'Almuerzo', 'Pizza', 'Sushi', 'Hamburguesas', 'Arepas', 'Saludable',
  'Café', 'Pollo', 'Postres', 'Mercado', 'Mexicana', 'Asiática',
] as const;

/** [nombre, descripción, precio COP, popular] */
type PlatoCrudo = [string, string, number, boolean?];
type MenuCrudo = [string, PlatoCrudo[]][];

function armarMenu(restId: number, crudo: MenuCrudo): SeccionMenu[] {
  let n = 0;
  return crudo.map(([titulo, platos]) => ({
    titulo,
    platos: platos.map(([nombre, descripcion, precio, popular]): Plato => ({
      id: restId * 100 + n++,
      nombre,
      descripcion,
      precio,
      popular: popular === true,
    })),
  }));
}

interface RestauranteCrudo {
  nombre: string;
  categoria: string;
  carrusel: string;
  zona: number;
  minutos: [number, number];
  envio: number;
  calificacion: number;
  resenas: number;
  precioNivel: 1 | 2 | 3;
  menu: MenuCrudo;
}

const CRUDOS: RestauranteCrudo[] = [
  {
    nombre: 'Arepas La 80', categoria: 'Colombiana', carrusel: 'Arepas', zona: 2,
    minutos: [25, 35], envio: 3900, calificacion: 4.7, resenas: 320, precioNivel: 2,
    menu: [
      ['Arepas', [
        ['Arepa de pollo y queso', 'Pollo desmechado, queso doble crema y guacamole.', 14500, true],
        ['Arepa reina pepiada', 'Pollo, aguacate y mayonesa de la casa.', 13900, true],
        ['Arepa de chicharrón', 'Chicharrón crocante, hogao y aguacate.', 12900],
      ]],
      ['Combos', [['Combo arepa + jugo', 'Arepa a elección y jugo natural en agua.', 18900]]],
      ['Para picar', [['Patacón con hogao', 'Patacón grande, hogao casero y queso costeño.', 13500, true]]],
      ['Bebidas', [['Jugo natural', 'Mora, lulo o maracuyá, en agua.', 5500]]],
    ],
  },
  {
    nombre: 'Pizzería Toscana', categoria: 'Pizza', carrusel: 'Pizza', zona: 1,
    minutos: [30, 40], envio: 0, calificacion: 4.5, resenas: 210, precioNivel: 2,
    menu: [
      ['Pizzas', [
        ['Margarita mediana', 'Salsa de tomate, mozzarella y albahaca.', 29900, true],
        ['Pepperoni mediana', 'Mozzarella y pepperoni artesanal.', 34900, true],
        ['Hawaiana mediana', 'Jamón y piña caramelizada.', 33900],
        ['Cuatro quesos mediana', 'Mozzarella, parmesano, azul y doble crema.', 36900],
      ]],
      ['Entradas', [['Palitos de ajo', 'Ocho palitos con salsa de la casa.', 12500]]],
      ['Bebidas', [
        ['Limonada de coco', 'Cremosa y bien fría.', 8900],
        ['Gaseosa personal', 'Del sabor que prefieras.', 4500],
      ]],
    ],
  },
  {
    nombre: 'Sushi Kenzo', categoria: 'Japonesa', carrusel: 'Sushi', zona: 1,
    minutos: [35, 45], envio: 4900, calificacion: 4.8, resenas: 410, precioNivel: 3,
    menu: [
      ['Rollos', [
        ['Rollo California', 'Cangrejo, aguacate y pepino. 8 piezas.', 24900, true],
        ['Rollo Philadelphia', 'Salmón, queso crema y cebollín. 8 piezas.', 27900, true],
        ['Rollo tempura', 'Camarón apanado, aguacate y salsa acevichada.', 29900],
      ]],
      ['Combos', [['Combo sushi 20 piezas', 'Rollos surtidos para compartir.', 59900]]],
      ['Entradas', [
        ['Gyozas de cerdo', 'Seis empanadillas a la plancha.', 16900],
        ['Edamame', 'Vainas al vapor con sal marina.', 11900],
      ]],
      ['Bebidas', [['Té verde frío', 'Sin azúcar.', 7500]]],
    ],
  },
  {
    nombre: 'Corrientazo Doña Rosa', categoria: 'Almuerzo', carrusel: 'Almuerzo', zona: 5,
    minutos: [20, 30], envio: 2900, calificacion: 4.6, resenas: 530, precioNivel: 1,
    menu: [
      ['Almuerzos', [
        ['Bandeja de pollo guisado', 'Con arroz, frijoles, plátano y ensalada.', 15000, true],
        ['Almuerzo ejecutivo', 'Sopa, seco del día, jugo y postre.', 13000, true],
        ['Sobrebarriga en salsa', 'Con papa criolla, arroz y ensalada.', 17500],
        ['Sopa del día', 'Porción grande con arepa.', 6500],
      ]],
      ['Bebidas', [
        ['Jugo de mora', 'En agua o en leche.', 4000],
        ['Limonada', 'Natural, con panela.', 3500],
      ]],
    ],
  },
  {
    nombre: 'Burger Patio', categoria: 'Hamburguesas', carrusel: 'Hamburguesas', zona: 0,
    minutos: [25, 35], envio: 0, calificacion: 4.4, resenas: 380, precioNivel: 2,
    menu: [
      ['Hamburguesas', [
        ['Hamburguesa doble', 'Doble carne, queso cheddar y salsa de la casa.', 26900, true],
        ['Hamburguesa clásica', 'Carne, lechuga, tomate y queso.', 21900],
        ['Hamburguesa BBQ', 'Carne, tocineta y salsa BBQ ahumada.', 28900, true],
      ]],
      ['Acompañantes', [
        ['Papas criollas', 'Porción grande con salsa rosada.', 9900],
        ['Aros de cebolla', 'Apanados, con salsa de ajo.', 10900],
      ]],
      ['Bebidas', [['Malteada de vainilla', 'Con helado artesanal.', 12900]]],
    ],
  },
  {
    nombre: 'Panadería El Trigal', categoria: 'Panadería', carrusel: 'Postres', zona: 3,
    minutos: [15, 25], envio: 2500, calificacion: 4.7, resenas: 260, precioNivel: 1,
    menu: [
      ['Del horno', [
        ['Pan de bono x4', 'Recién horneado, con queso costeño.', 6000, true],
        ['Croissant de almendras', 'Hojaldre con crema de almendras.', 6500],
        ['Pandebono relleno', 'Con bocadillo y queso.', 5000],
      ]],
      ['Desayunos', [
        ['Desayuno completo', 'Huevos, arepa, pan, chocolate y fruta.', 17900, true],
        ['Sándwich de pavo', 'Pan artesanal, pavo, queso y vegetales.', 12900],
      ]],
      ['Postres', [
        ['Torta de zanahoria', 'Porción con crema de queso.', 8900],
        ['Tres leches', 'Porción individual.', 8500],
      ]],
    ],
  },
  {
    nombre: 'Wok Express', categoria: 'Asiática', carrusel: 'Asiática', zona: 4,
    minutos: [30, 40], envio: 3900, calificacion: 4.3, resenas: 190, precioNivel: 2,
    menu: [
      ['Woks', [
        ['Wok de pollo', 'Pollo salteado con vegetales y salsa de soya.', 24900, true],
        ['Wok de res', 'Res en tiras, pimentón y cebolla.', 27900],
        ['Wok vegetariano', 'Tofu, brócoli y zanahoria.', 22900],
      ]],
      ['Entradas', [
        ['Rollitos primavera', 'Cuatro rollitos con salsa agridulce.', 11900, true],
        ['Arroz frito', 'Con huevo y cebollín.', 12900],
      ]],
      ['Bebidas', [['Té helado', 'De durazno.', 6000]]],
    ],
  },
  {
    nombre: 'Frutería Tropical', categoria: 'Saludable', carrusel: 'Saludable', zona: 0,
    minutos: [15, 25], envio: 2900, calificacion: 4.9, resenas: 290, precioNivel: 1,
    menu: [
      ['Jugos y batidos', [
        ['Jugo de mango', 'Mango maduro, sin azúcar añadida.', 7500, true],
        ['Jugo verde', 'Piña, apio, espinaca y limón.', 8500],
        ['Batido de fresa', 'Fresa, yogur y miel.', 9500],
      ]],
      ['Bowls', [
        ['Bowl de frutas', 'Frutas de temporada con granola.', 14900, true],
        ['Bowl de açaí', 'Açaí, banano, coco y semillas.', 19900],
      ]],
      ['Para llevar', [['Ensalada de frutas', 'Con queso rallado y crema.', 9900]]],
    ],
  },
  {
    nombre: 'Pollo Dorado', categoria: 'Pollo', carrusel: 'Pollo', zona: 3,
    minutos: [25, 35], envio: 3500, calificacion: 4.5, resenas: 340, precioNivel: 2,
    menu: [
      ['Pollo asado', [
        ['Pollo asado entero', 'Con papas y arepas.', 49900],
        ['Medio pollo asado', 'Con papas y ensalada.', 27900, true],
        ['Cuarto de pollo con papas', 'Pierna o pechuga.', 19900, true],
      ]],
      ['Acompañamientos', [
        ['Papa criolla', 'Porción mediana.', 7900],
        ['Ensalada fresca', 'Lechuga, tomate y zanahoria.', 6900],
      ]],
      ['Bebidas', [['Gaseosa 1,5 L', 'Para compartir.', 8900]]],
    ],
  },
  {
    nombre: 'Café Montaña', categoria: 'Café', carrusel: 'Café', zona: 2,
    minutos: [15, 20], envio: 0, calificacion: 4.8, resenas: 450, precioNivel: 2,
    menu: [
      ['Cafés', [
        ['Café filtrado', 'Grano de origen, tostión media.', 5900],
        ['Capuchino', 'Doble espresso y leche espumada.', 7500, true],
        ['Latte de vainilla', 'Con jarabe artesanal.', 8500, true],
      ]],
      ['Para comer', [
        ['Sándwich de pollo', 'Pan de masa madre, pollo y pesto.', 14900],
        ['Brownie', 'Con nueces y salsa de chocolate.', 7900],
        ['Tostada con aguacate', 'Con huevo pochado.', 13900],
      ]],
    ],
  },
  {
    nombre: 'Tacos Chilangos', categoria: 'Mexicana', carrusel: 'Mexicana', zona: 5,
    minutos: [30, 40], envio: 4500, calificacion: 4.6, resenas: 220, precioNivel: 2,
    menu: [
      ['Tacos', [
        ['Tacos al pastor x3', 'Cerdo marinado, piña y cilantro.', 18900, true],
        ['Tacos de pollo x3', 'Pollo asado, cebolla y salsa verde.', 17900],
        ['Tacos de res x3', 'Res a la plancha y guacamole.', 19900],
      ]],
      ['Antojitos', [
        ['Quesadilla', 'Tortilla de maíz con queso fundido.', 14900, true],
        ['Nachos con guacamole', 'Totopos, frijol y queso.', 15900],
      ]],
      ['Bebidas', [['Agua de jamaica', 'Fría, sin azúcar añadida.', 6500]]],
    ],
  },
  {
    nombre: 'Ensaladas Verde', categoria: 'Saludable', carrusel: 'Saludable', zona: 4,
    minutos: [20, 30], envio: 3200, calificacion: 4.7, resenas: 175, precioNivel: 2,
    menu: [
      ['Ensaladas', [
        ['Ensalada César', 'Lechuga, pollo, crutones y parmesano.', 19900, true],
        ['Ensalada mediterránea', 'Tomate, pepino, aceitunas y queso feta.', 21900],
        ['Bowl de pollo y quinoa', 'Quinoa, pollo, aguacate y garbanzos.', 23900, true],
      ]],
      ['Sopas y wraps', [
        ['Wrap de falafel', 'Falafel, hummus y vegetales.', 16900],
        ['Crema de zapallo', 'Con semillas tostadas.', 11900],
      ]],
      ['Bebidas', [['Limonada de hierbabuena', 'Natural.', 7900]]],
    ],
  },
];

export const RESTAURANTES: Restaurante[] = CRUDOS.map((r, id) => ({
  id,
  nombre: r.nombre,
  categoria: r.categoria,
  carrusel: r.carrusel,
  zona: r.zona,
  direccion: UBICACION_RESTAURANTE[r.nombre][0],
  lat: UBICACION_RESTAURANTE[r.nombre][1],
  lon: UBICACION_RESTAURANTE[r.nombre][2],
  minutos: r.minutos,
  envio: r.envio,
  calificacion: r.calificacion,
  resenas: r.resenas,
  precioNivel: r.precioNivel,
  menu: armarMenu(id, r.menu),
}));

export const NOMBRES_REPARTIDORES = [
  'Andrés', 'Camila', 'Julián', 'Valentina', 'Santiago', 'Laura', 'Felipe', 'Daniela', 'Mateo',
  'Sara', 'Nicolás', 'Paula', 'Sebastián', 'Mariana', 'David', 'Natalia', 'Juan', 'Carolina',
  'Diego', 'Isabela', 'Tomás', 'Luisa', 'Esteban', 'Manuela', 'Cristian', 'Alejandra', 'Hernán',
  'Karen', 'Óscar', 'Yurany', 'Brayan', 'Lina', 'Jhon', 'Marcela', 'Wilson', 'Tatiana',
];

export const VEHICULOS: Vehiculo[] = ['Moto', 'Moto', 'Bicicleta', 'Moto', 'Carro', 'Moto'];

export const NOMBRES_CLIENTES = ['Laura', 'Mateo', 'Sofía', 'Camilo', 'Daniela', 'Andrés', 'Paola', 'Jorge', 'Valeria', 'Ricardo'];

export function buscarPlato(restauranteId: number, platoId: number): Plato | undefined {
  for (const s of RESTAURANTES[restauranteId]?.menu ?? []) {
    const p = s.platos.find((x) => x.id === platoId);
    if (p) return p;
  }
  return undefined;
}

export function todosLosPlatos(r: Restaurante): Plato[] {
  return r.menu.flatMap((s) => s.platos);
}
