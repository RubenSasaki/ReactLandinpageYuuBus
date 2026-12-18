# yuubus.com

Sitio oficial de YuuBus. Astro genera el sitio estático desde el catálogo de rutas aprobado y Cloudflare lo sirve. Un Worker pequeño atiende solo la agenda de eventos.

Estado: **base técnica** (rama `claude/astro-base`). La portada, Anúnciate y Colabora todavía son la web actual compilada (en `public/`). Se reemplazan en la etapa de diseño de +42.

## Qué genera el build

| URL | Origen | Notas |
| --- | --- | --- |
| `/rutas/` y `/rutas/ra-07/`… | Astro, desde el feed | Una página por ruta visible. Título con código, nombre y sistema. Mapa interactivo solo al tocar |
| `/privacy/`, `/terminos/` | Astro | HTML estático. Texto vigente sin notas internas, hasta que se apruebe la versión 1.1 |
| `/404.html` | Astro | Cloudflare la sirve con estado 404 para cualquier URL inexistente |
| `/sitemap.xml` | Astro | Índice: `/sitemap-paginas.xml` (build) + `/sitemap-eventos.xml` (Worker) |
| `/route-stats.json`, `/routes-preview.json` | Astro | Los consume la portada actual |
| `/routes-index.json` | Astro | Lo usa el Worker para enlazar eventos con rutas |
| `/eventos/…`, `/events-preview.json`, `/sitemap-eventos.xml` | Worker (`worker/index.mjs`) | Supabase RPC `eventos_publicos`, caché de 60 s, 410 para eventos terminados |
| `/`, `/anunciate/`, `/colabora/`, `/negocios/…`, `/assets/…` | `public/` | Web actual compilada (recuperada en oct 2026) |

## Comandos

```bash
npm ci
npm test              # catálogo, Worker de eventos y mapa
npm run build         # descarga el feed y genera dist/
npm run check:build   # revisa sitemap, títulos, canonical, notas internas, peso
npm run verify        # las tres cosas anteriores
npm run deploy:dry    # empaqueta el Worker sin desplegar
```

Variables de build (opcionales):

- `ROUTES_FEED_REF`: rama del feed a leer (por defecto `main`). Sirve para que un Preview pruebe una publicación candidata de PAPU PRO sin tocar `main`.
- `ROUTES_FEED_BASE`: URL o carpeta local con `indice.json` (pruebas sin red).

Si el feed no valida, **el build falla** y Cloudflare mantiene la versión publicada anterior.

Variables del Worker (públicas, en el panel de Cloudflare): `EVENTS_SUPABASE_URL`, `EVENTS_SUPABASE_PUBLISHABLE_KEY` (solo clave `sb_publishable_…`, nunca `service_role`).

## Mapa de ruta

- Vista previa: SVG generado en el build, sin red ni JavaScript.
- «Ver en mapa interactivo» descarga MapLibre (~270 KB comprimidos) solo al tocarlo.
- Sin WebGL2 no se ofrece el botón; si el mapa no está listo en 10 s, vuelve el esquema con un mensaje. Nunca se queda en «Cargando».
- Mapa base: OpenFreeMap (pendiente de decidir Mapbox Standard o PMTiles propio).

## Publicar en Cloudflare (requiere autorización del propietario)

1. Crear el Worker `yuubus-web` en la cuenta de Cloudflare donde está `yuubus.com` y conectar este repositorio (Workers Builds) con `npm run build` como comando.
2. Configurar las dos variables de eventos.
3. Probar la URL `*.workers.dev`: `/rutas/`, una ruta, `/eventos/`, `/privacy/`, una URL inexistente (debe dar 404).
4. El día del cambio: asignar `www.yuubus.com` y `yuubus.com` como dominios personalizados del Worker y redirigir el dominio raíz a `www`. Esto sustituye los registros DNS que hoy apuntan a Vercel.
5. Verificar y mantener el proyecto de Vercel sin borrar unos días, como vuelta atrás.
6. Disparador de publicación: un *Deploy Hook* que llame el feed al aprobar una publicación (pendiente de autorizar y coordinar con PAPU PRO).

## Pendiente

- Diseño de +42 (portada, rutas, legales) tras aprobar la maqueta.
- Aviso de privacidad 1.1, términos 1.1 y `/eliminar-cuenta/` tras aprobación (borradores en Claude Docs).
- Confirmar con el propietario si los nombres de sistema del feed (`citibus` → «CityBus») deben mostrarse como «BinniBus».
- Consentimiento de cookies propio en las páginas estáticas (hoy solo lo tiene la portada; estas páginas no cargan herramientas de medición).
