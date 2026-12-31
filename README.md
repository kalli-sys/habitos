# Habitos

App de hábitos y crecimiento personal para iPhone, iPad, Android y computadora.

| Carpeta | Contenido |
|---|---|
| `packages/core` | Paleta, navegación, reglas de hábitos y rachas, validación y almacén local. Lo usan web y móvil. |
| `apps/web` | Next.js. `preview/` genera la misma interfaz en un solo archivo HTML con datos ficticios. |
| `apps/mobile` | Expo. |
| `supabase` | Migraciones (tablas, RLS y archivos privados) y sus pruebas. |

```
npm install
npm run web          # http://localhost:3000
npm run mobile       # Expo
npm test             # reglas de hábitos, almacén y contraste
npm run test:db      # migraciones y aislamiento entre cuentas (requiere PostgreSQL instalado)
npm run typecheck
```

## Estado

Web y móvil comparten estas secciones, y todo se guarda en el dispositivo:

- Desde cualquier pantalla, el botón **+** registra agua, ánimo o texto libre y crea hábitos, metas y entradas. En Inicio y Hábitos se elige uno de los últimos siete días para marcarlo.
- Inicio: una sola pantalla. «Editar vista», al final, permite arrastrar los cuadros, cambiar su tamaño desde la esquina, agregarlos y quitarlos. El acomodo está en `packages/core/src/board.ts`: doce columnas, y cada cuadro cae en el primer hueco donde cabe según su orden. Los registros por día están en Hábitos, Estadísticas.
- Hábitos: Hoy, Todos, Rutinas (orden, horario y temporizador) y Estadísticas.
- Metas: objetivos vinculados con hábitos, cada uno con un calendario de un punto por día al tocarlo («Editar meta» abre su ficha), y mapa de metas: el enfoque al centro, las áreas en círculo con el avance de su meta y las ideas del área elegida; el orden y la rama se cambian al editar cada idea. Vision Board: tableros por año con fotos, frases, notas y dibujo, vinculados con metas y exportables como imagen.
- Bienestar: agua, sueño, ejercicio, ánimo, energía y rueda de la vida.
- Diario: entradas con formato, fotos, notas de voz, ánimo, lugar escrito a mano, canción y etiquetas; búsqueda, calendario, versiones anteriores, fotografías y favoritos. Al escribir se puede marcar un hábito vinculado.

Las fotos (copias reducidas y sin ubicación) y los audios se guardan aparte del estado: IndexedDB en la web, archivos privados en el móvil. La copia de seguridad de la web los incluye; la del móvil todavía no.

Sin probar o pendiente:

- La app móvil se comprobó con `tsc`, su compilación y su versión de navegador, no en un iPhone o Android.
- El PIN protege los cuadernos privados, no todo el diario.
- El horario de una rutina ordena la lista; todavía no envía recordatorios.
- Las cuentas y la nube están escritas en web y móvil, pero apagadas: el proyecto de Supabase todavía no existe. Se probaron con un servidor simulado sobre PostgreSQL, no con Supabase real. En móvil faltan Apple y Google; solo hay correo.
- Faltan las secciones marcadas con `phase` en `packages/core/src/nav.ts`.

## Recuerdos, resumen, asistente y cartas

- **Recuerdos** (`core/src/memories.ts`): Diario › Recuerdos reúne «Un día como hoy», los meses, las salidas y el resumen de cada año. Los cuadernos privados nunca entran.
- **Asistente** (`core/src/assistant.ts`): reglas propias que corren en el dispositivo, sin servicio externo. `interpret` devuelve lo entendido y nada se guarda hasta confirmarlo.
- **Cartas** (`core/src/letters.ts`): una carta sellada no se puede leer hasta su fecha. No pasa a Obsidian.
- **Mapa de metas** (`GoalMap.tsx` en web y móvil): el enfoque al centro, las áreas alrededor y una ficha con las ideas del área elegida. Diez áreas por vuelta.

## Diseño

Dos juegos de colores en `packages/core/src/tokens.ts`, que se eligen en Ajustes › Colores: «Verde» (negro verdoso, marfil, jade y champaña; el de fábrica) y «Blanco y negro» (grises fríos con acento lima). Cada uno tiene modo oscuro y claro; la app abre en oscuro. Outfit para el texto y Geist Mono para etiquetas y datos, incluidas en la app. Las gráficas comunes (puntos por día, rayitas y arco de sueño) están en `apps/web/src/ui/charts.tsx` y `apps/mobile/src/marks.tsx`. Después de cambiar colores o estilos hay que regenerar las páginas que usa la app móvil: `npm run ink -w @habitos/web` y `npm run page -w @habitos/map`.

## Mapa y ubicación

En Diario › Mapa se ven las entradas que tienen lugar. Las de la app de familia y las etiquetadas «salida», «viaje», «paseo» o «excursión» cuentan como salidas (ver `packages/core/src/places.ts`).

- La posición se pide una sola vez: al tocar «Usar mi ubicación» o «Ver dónde estoy», y al empezar una entrada de hoy si «Guardar dónde escribo» está encendido (apagado de fábrica). No hay seguimiento ni permiso en segundo plano. Se guarda con cuatro decimales, unos diez metros.
- `packages/map` tiene el mapa (MapLibre). Las calles vienen de OpenFreeMap, sin clave; ese servicio recibe la zona que se mira. Sin internet se usa un mapa general incluido en la app (Natural Earth, dominio público).
- La app móvil muestra el mismo mapa en un WebView. Tras cambiar `packages/map`, corre `npm run page -w @habitos/map` para crear de nuevo `apps/mobile/src/map-page.ts`.
- La vista previa no puede pedir la ubicación ni descargar calles: ahí se usa el mapa general y el lugar se elige tocando.
- Sin probar: las calles reales de OpenFreeMap (se simularon), el mapa y el permiso en teléfonos reales, y los nombres de lugar que da el teléfono.

### Registro en Obsidian

La conexión con una bóveda lleva el diario en los dos sentidos (`packages/core/src/obsidian.ts`) y, si «Incluir todo mi registro» está encendido, el resto en uno solo, de la app a la carpeta (`packages/core/src/record.ts`), dentro de `Habitos/Registro`: `Resumen`, una nota por día en `Días/<año>`, una por hábito y por meta, `Bienestar` y el mapa como nota y como lienzo (`.canvas`).

- La app escribe entre dos marcas. Lo que se agregue debajo, y las propiedades propias, se conservan. Una nota sin la marca ya no se toca.
- En el lienzo se respeta lo que se movió, coloreó o agregó en Obsidian.
- Las entradas de cuadernos privados no salen, ni su título. Nada se borra en la bóveda.
- Los hábitos no se sincronizan entre dispositivos sin cuenta: el registro debe activarse en uno solo.
- La vista previa instalada como app desde Claude en la computadora usa el disco (`apps/web/src/ui/desktop.ts`): encuentra las bóvedas de Obsidian y solo escribe en `Habitos`. Fuera de ahí se entrega un ZIP.

Sin probar con una bóveda real ni con la app instalada: se simularon.

### Cuadernos

Los cuadernos separan las entradas dentro del Diario. Cada uno tiene nombre, icono, la plantilla con la que empiezan sus entradas y el papel para escribir a mano. Una entrada está en un solo cuaderno o en ninguno. Al eliminar un cuaderno, sus entradas se conservan. Papeles: en blanco, rayado, cuadriculado, punteado, Cornell, gratitud, reflexión, viaje y creativo (`paperPath` y `paperText` en `packages/core/src/ink.ts`). La portada lleva un color o una foto.

El papel se cambia por hoja: color, espacio entre líneas, tamaño (A4, carta, cuadrada) y orientación. «Guardar esta hoja como papel» la agrega a «Mis papeles», con todo lo que tenga, para usarla de nuevo.

Un cuaderno privado pide un PIN de cuatro números (`packages/core/src/lock.ts`); en el teléfono también abre con Face ID o huella. Sus entradas solo se ven dentro del cuaderno y no pasan a Obsidian; las notas que ya estaban allá se quedan. El PIN oculta las entradas, no las cifra, y la copia de seguridad las incluye. Quien olvida el PIN puede pedir uno nuevo y esperar 24 horas.

### Hoja libre

En cualquier hoja se pueden pegar fotos y stickers (`packages/core/src/stickers.ts`, dibujos propios). Con la herramienta de seleccionar se mueven, giran y cambian de tamaño, igual que el texto y los trazos; también con dos dedos. Las fotos y los stickers van debajo de la tinta, para escribir encima. Teclado: flechas para mover, `+` y `-` para el tamaño, `[` y `]` para girar. Cada foto se guarda aparte y la hoja anota sus fotos en `pages[].photos`. En el mismo botón, «Mapa» pega en la hoja la parte del mapa que se elija, como imagen y con el crédito de OpenStreetMap, para dibujar encima.

## Escritura a mano

La pantalla para escribir es `apps/web/src/ui/Ink.tsx`. La app móvil muestra la misma dentro de un WebView y guarda las hojas en el teléfono; fuera de ella las dibuja con SVG (`apps/mobile/src/Ink.tsx`). Tras cambiar `Ink.tsx`, `ink-surface.ts`, `globals.css` o `packages/core/src/ink.ts`, corre `npm run ink -w @habitos/web` para crear de nuevo `apps/mobile/src/ink-page.ts`.

En móvil, Obsidian recibe la imagen de las hojas que se escriban con la conexión encendida, no la de las anteriores. Sin probar con un Apple Pencil ni en teléfonos o tabletas reales.

## Amigos y notas

Cada cuenta tiene un ID de ocho caracteres. Con él se envía una solicitud; al aceptarla, cada quien elige qué puede ver el otro (constancia y racha, promedio de sueño, hábitos y metas uno por uno) y puede escribirle una nota que se abre al recibirla o en una fecha. Los amigos se agregan en Ajustes › Amigos; las cartas y notas se abren con el botón Cartas, arriba del Diario.

- Lógica en `packages/core/src/friends.ts`; reglas en `supabase/migrations/20261231000100_amigos.sql`. Nadie lee esas tablas directamente: todo pasa por funciones que revisan quién pregunta. El servidor no entrega el texto ni el título de una nota antes de su fecha.
- Un amigo recibe una copia con resultados, preparada en el dispositivo del dueño; nunca los registros, el diario ni el ánimo.
- Competencias (`races` en la misma migración), de racha o de metas. En las de metas cada quien elige una suya desde Metas y se compara qué parte avanzó de lo que le faltaba al entrar. En las de racha, cada quien elige qué hábito cuenta y gana la mejor racha dentro de las fechas. Descansos y pausas no la rompen. Cada dispositivo calcula y manda la suya, con dos días de margen al terminar. También se ven en Hábitos › Estadísticas.
- Necesita la nube encendida. La vista previa usa amigos de ejemplo (`friends-demo.ts`); en móvil, `EXPO_PUBLIC_DEMO_FRIENDS=1` hace lo mismo solo para revisar pantallas.
- No hay notificaciones: la nota aparece en Inicio y en Cartas al abrir la app.

## Cuentas, nube y app de familia

Habitos compartirá el proyecto de Supabase y la cuenta con la app de familia. Para encenderlo:

1. Aplicar `supabase/migrations`. Todo queda en el esquema `habitos` y en el espacio de archivos `habitos`; no toca lo de la otra app.
2. En la API del proyecto, agregar `habitos` a los esquemas expuestos.
3. Llenar `.env.local` en `apps/web` y `apps/mobile` a partir de sus `.env.example`. Solo la clave publicable, nunca la secreta.
4. Cuando existan las tablas de la app de familia, adaptar `supabase/familia/viajes.sql` y convertirlo en migración.

`habitos.records` guarda un registro por hábito, entrada, meta, etcétera, tal como lo valida la app. Sustituye las tablas separadas del plan original, que no seguían el modelo actual. La lógica está en `packages/core/src/cloud.ts`: guarda primero en el dispositivo, sube y baja cambios, y si dos dispositivos cambian la misma entrada conserva las dos versiones. Un viaje terminado crea una sola entrada en el Diario; eliminarla no la trae de vuelta.
