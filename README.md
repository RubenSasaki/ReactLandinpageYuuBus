# yuubus.com

Sitio oficial de YuuBus. Astro genera el sitio estático desde el catálogo de rutas aprobado y Cloudflare lo sirve. Un Worker pequeño atiende solo la agenda de eventos.

Estado: **C19 — web y SEO** (rama `claude/astro-base`). Portada, rutas, paradas, «cómo llegar», negocios, legales y 404 ya son Astro con el Sistema C de la app. Anúnciate, Colabora y las páginas de eventos conservan todavía el diseño anterior.

## Qué genera el build

| URL | Origen | Notas |
| --- | --- | --- |
| `/` | Astro | Portada: red de rutas dibujada con los recorridos reales, buscador, rutas, paradas, lugares, agenda y app |
| `/rutas/` y `/rutas/rc01-dugue/`… | Astro, desde el feed | Una página por ruta visible: código y nombre, origen y destino, sentidos, paradas, mapa, rutas que comparten paradas, lugares cerca y fecha de actualización. Las URLs anteriores (`/rutas/rc-01/`) redirigen con 301 |
| `/paradas/` y `/paradas/cuauhtemoc/`… | Astro, derivado del feed | Solo paradas donde coinciden 3 o más rutas (227). Rutas con sentido, lugares y paradas cercanas |
| `/como-llegar/` y `/como-llegar/zocalo/`… | Astro, `places/lugares.geojson` | Solo lugares con una parada registrada a menos de 500 m (62 de 66) |
| `/negocios/` | Astro, `src/data/negocios.json` | Estructura lista; sin fichas no se indexa. Patrocinados siempre etiquetados y con `rel="sponsored"` |
| `/buscar.json`, `/paradas-index.json` | Astro | Índices ligeros para el buscador de la portada y para el Worker de eventos |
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
npm test              # catálogo, red de paradas, negocios, Worker de eventos y mapa (33 pruebas)
npm run build         # descarga el feed y genera dist/
npm run check:build   # sitemap, títulos, canonical, enlaces internos, redirecciones, peso, notas internas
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

## Reglas de contenido

- Nada se inventa: rutas, paradas, lugares y eventos salen del feed editorial y de Supabase (`eventos_publicos`).
- Horarios: el feed los marca como «referenciales, sujetos a validación en campo». No se publican.
- Paradas: el feed identifica cada parada dentro de su ruta; `src/lib/network.mjs` las agrupa (mismo nombre a menos de 120 m o cualquier nombre a menos de 25 m). Cuando PAPU PRO publique identificadores permanentes, se usan esos.
- Negocios: solo fichas autorizadas en `src/data/negocios.json`; nunca POI de Mapbox.

## Pendiente

- Capturas reales de QA42: colocarlas en `public/capturas/qa42/` (webp, 360×780); la portada las muestra solas.
- Rediseñar Anúnciate, Colabora y las páginas de eventos con el Sistema C.
- Aviso de privacidad 1.1, términos 1.1 y `/eliminar-cuenta/` tras aprobación (borradores en Claude Docs).
- Confirmar con el propietario si los nombres de sistema del feed (`citibus` → «CityBus») deben mostrarse como «BinniBus».
- Consentimiento de cookies propio en las páginas estáticas (hoy solo lo tiene la portada; estas páginas no cargan herramientas de medición).
