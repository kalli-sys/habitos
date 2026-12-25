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
- Sin proyecto de Supabase elegido, el acceso con cuenta (correo, Apple, Google y dos pasos) está escrito en la web, pero no se ha probado contra un servidor real. Se activa con las variables de `apps/web/.env.example`.
- Falta la sincronización entre dispositivos y las secciones marcadas con `phase` en `packages/core/src/nav.ts`.
