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

- Funciona: navegación, Inicio, Hábitos (Hoy, Todos, Estadísticas), Actividad y Ajustes. Todo se guarda en el dispositivo.
- Sin proyecto de Supabase elegido: el acceso con cuenta (correo, Apple, Google y verificación en dos pasos) está escrito en la web, pero no se ha probado contra un servidor real. Se activa con las variables de `apps/web/.env.example`.
- Pendiente: sincronización entre dispositivos y las secciones marcadas con `phase` en `packages/core/src/nav.ts`.
