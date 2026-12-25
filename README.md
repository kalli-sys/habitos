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
- Inicio: una sola pantalla. «Editar vista», al final, agrega, quita, ordena y cambia de tamaño lo que se ve. Los registros por día están en Hábitos, Estadísticas.
- Hábitos: Hoy, Todos, Rutinas (orden, horario y temporizador) y Estadísticas.
- Metas: objetivos vinculados con hábitos y mapa de objetivos. En la web las burbujas se mueven libremente; en el móvil las ramas se ven como lista. Vision Board: tableros por año con fotos, frases, notas y dibujo, vinculados con metas y exportables como imagen.
- Bienestar: agua, sueño, ejercicio, ánimo, energía y rueda de la vida.
- Diario: entradas con formato, fotos, notas de voz, ánimo, lugar escrito a mano, canción y etiquetas; búsqueda, calendario, versiones anteriores, fotografías y favoritos. Al escribir se puede marcar un hábito vinculado.

Las fotos (copias reducidas y sin ubicación) y los audios se guardan aparte del estado: IndexedDB en la web, archivos privados en el móvil. La copia de seguridad de la web los incluye; la del móvil todavía no.

Sin probar o pendiente:

- La app móvil se comprobó con `tsc`, su compilación y su versión de navegador, no en un iPhone o Android.
- El diario todavía no tiene bloqueo con PIN o biometría, ni admite videos o documentos.
- El horario de una rutina ordena la lista; todavía no envía recordatorios.
- Las cuentas y la nube están escritas en web y móvil, pero apagadas: el proyecto de Supabase todavía no existe. Se probaron con un servidor simulado sobre PostgreSQL, no con Supabase real. En móvil faltan Apple y Google; solo hay correo.
- Faltan las secciones marcadas con `phase` en `packages/core/src/nav.ts`.

## Cuentas, nube y app de familia

Habitos compartirá el proyecto de Supabase y la cuenta con la app de familia. Para encenderlo:

1. Aplicar `supabase/migrations`. Todo queda en el esquema `habitos` y en el espacio de archivos `habitos`; no toca lo de la otra app.
2. En la API del proyecto, agregar `habitos` a los esquemas expuestos.
3. Llenar `.env.local` en `apps/web` y `apps/mobile` a partir de sus `.env.example`. Solo la clave publicable, nunca la secreta.
4. Cuando existan las tablas de la app de familia, adaptar `supabase/familia/viajes.sql` y convertirlo en migración.

`habitos.records` guarda un registro por hábito, entrada, meta, etcétera, tal como lo valida la app. Sustituye las tablas separadas del plan original, que no seguían el modelo actual. La lógica está en `packages/core/src/cloud.ts`: guarda primero en el dispositivo, sube y baja cambios, y si dos dispositivos cambian la misma entrada conserva las dos versiones. Un viaje terminado crea una sola entrada en el Diario; eliminarla no la trae de vuelta.
