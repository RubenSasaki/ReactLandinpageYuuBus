# yuubus.com

Sitio oficial de YuuBus. Astro genera el sitio estático desde el catálogo de rutas aprobado y Cloudflare lo sirve. Un Worker pequeño atiende solo la agenda de eventos.

Estado: **C19 — candidata a producción** (rama `claude/astro-base`). Todo el sitio usa el Sistema C de la app: portada, rutas, paradas, «cómo llegar», eventos, negocios, Anúnciate, Colabora, legales y 404. Cabecera, pie y metadatos salen de una sola fuente (`src/lib/chrome.mjs`) para Astro y para el Worker de eventos.

## Qué genera el build

| URL | Origen | Notas |
| --- | --- | --- |
| `/` | Astro | Portada: red de rutas dibujada con los recorridos reales, buscador, rutas, paradas, lugares, agenda y app |
| `/rutas/` y `/rutas/rc01-dugue/`… | Astro, desde el feed | Una página por ruta visible: código y nombre, origen y destino, sentidos, paradas, mapa, rutas que comparten paradas, lugares cerca y fecha de actualización. Las URLs anteriores (`/rutas/rc-01/`) redirigen con 301 |
| `/paradas/` y `/paradas/cuauhtemoc/`… | Astro, derivado del feed | Solo paradas donde coinciden 3 o más rutas (227). Rutas con sentido, lugares y paradas cercanas |
| `/como-llegar/` y `/como-llegar/zocalo/`… | Astro, `places/lugares.geojson` | 62 lugares con parada registrada a menos de 500 m. Los 4 restantes (Monte Albán, aeropuerto, Cerro del Fortín, zona militar) tienen una ficha informativa `noindex` que explica que no hay ruta registrada, sin conexiones inventadas |
| `/anunciate/`, `/colabora/` | Astro | Textos, planes y precios vigentes del sitio publicado (`src/data/planes.json`). Cambiar precios o prestaciones requiere autorización |
| `/og/rutas/<ruta>.png` | Astro + sharp | Imagen para compartir (1200×630) con el recorrido real de cada ruta |
| `/datos/paradas-fisicas.json` | Astro | Trazabilidad: qué registros del catálogo forman cada parada física |
| `/negocios/` | Astro, `src/data/negocios.json` | Estructura lista; sin fichas no se indexa. Patrocinados siempre etiquetados y con `rel="sponsored"` |
| `/buscar.json`, `/paradas-index.json` | Astro | Índices ligeros para el buscador de la portada y para el Worker de eventos |
| `/privacy/`, `/terminos/` | Astro | HTML estático. Texto vigente sin notas internas, hasta que se apruebe la versión 1.1 |
| `/404.html` | Astro | Cloudflare la sirve con estado 404 para cualquier URL inexistente |
| `/sitemap.xml` | Astro | Índice: `/sitemap-paginas.xml` (build) + `/sitemap-eventos.xml` (Worker) |
| `/route-stats.json`, `/routes-preview.json` | Astro | Los consume la portada actual |
| `/routes-index.json` | Astro | Lo usa el Worker para enlazar eventos con rutas |
| `/eventos/…`, `/events-preview.json`, `/sitemap-eventos.xml` | Worker (`worker/index.mjs`) | Supabase RPC `eventos_publicos` compartida 5 min con la Cache API; respuestas de máx. 60 s. Indexación según `worker/event-policy.mjs` |
| `/negocios/rancho-mijangos-preview/`, `/assets/…` | `public/` | Vista previa de negocio y recursos de la web anterior (no enlazados desde el sitio nuevo) |

## Producción actual: Vercel (21 dic 2026)

`www.yuubus.com` sigue en Vercel; el DNS no cambió. En Vercel (`VERCEL=1`), `npm run build` termina con `scripts/vercel-output.mjs`, que genera `.vercel/output` (Build Output API v3, el mismo método de la producción anterior):

- `static/`: el sitio de `dist/`.
- `functions/api/eventos.func`: la agenda, con el mismo código del Worker (`worker/vercel-node.mjs`). Lee `EVENTS_SUPABASE_URL` y `EVENTS_SUPABASE_PUBLISHABLE_KEY` (o `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`, como antes) de las variables del proyecto en Vercel.
- `config.json`: `yuubus.com` → `www`, barra final, las redirecciones de `_redirects`, las cabeceras de `_headers`, la agenda y 404 real.

En Cloudflare el script no hace nada; `wrangler.jsonc` sigue listo para la mudanza.

Rollback: en Vercel, *Deployments* → el despliegue de producción anterior → *Instant Rollback*. No revertir `main` a `10f1872` para volver atrás: ese commit es de agosto y no es lo que estaba publicado.

## Comandos

```bash
npm ci
npm test              # catálogo, red de paradas, negocios, capturas, Worker de eventos, preview y mapa (38 pruebas)
npm run build         # descarga el feed y genera dist/
npm run check:build   # sitemap, títulos, canonical, enlaces internos, redirecciones, peso, notas internas
npm run verify        # las tres cosas anteriores
npm run deploy:dry    # empaqueta el Worker sin desplegar
npm run capturas      # prepara capturas auténticas (ver «Capturas de la app»)
npm run preview:deploy  # preview privado en workers.dev (requiere autorización)
```

Variables de build (opcionales):

- `ROUTES_FEED_REF`: rama del feed a leer (por defecto `main`). Sirve para que un Preview pruebe una publicación candidata de PAPU PRO sin tocar `main`.
- `ROUTES_FEED_BASE`: URL o carpeta local con `indice.json` (pruebas sin red).

Si el feed no valida, **el build falla** y Cloudflare mantiene la versión publicada anterior.

Variables del Worker: `EVENTS_SUPABASE_URL`, `EVENTS_SUPABASE_PUBLISHABLE_KEY` (solo clave `sb_publishable_…`, nunca `service_role`). Se guardan con `npx wrangler secret put <NOMBRE>`, no en `vars`: un deploy reemplazaría con vacío lo que esté en el panel.

## Mapa de ruta

- Vista previa: SVG generado en el build, sin red ni JavaScript.
- «Ver en mapa interactivo» descarga MapLibre (~270 KB comprimidos) solo al tocarlo.
- Sin WebGL2 no se ofrece el botón; si el mapa no está listo en 10 s, vuelve el esquema con un mensaje. Nunca se queda en «Cargando».
- Mapa base: OpenFreeMap (pendiente de decidir Mapbox Standard o PMTiles propio).

## Preview privado para iPhone y Samsung (requiere autorización)

Un Worker aparte, `yuubus-web-preview`, en `https://yuubus-web-preview.<cuenta>.workers.dev`. No usa el dominio, no cambia DNS ni toca producción ni Vercel.

```bash
npx wrangler login                                                     # una vez, con la cuenta de yuubus.com
npx wrangler secret put PREVIEW_TOKEN --config wrangler.preview.jsonc  # contraseña de 12+ caracteres
npx wrangler secret put EVENTS_SUPABASE_URL --config wrangler.preview.jsonc
npx wrangler secret put EVENTS_SUPABASE_PUBLISHABLE_KEY --config wrangler.preview.jsonc
npm run preview:deploy
```

- Todo pasa por el Worker: pide usuario y contraseña (cualquier usuario + `PREVIEW_TOKEN`) y responde con `X-Robots-Tag: noindex, nofollow` y sin caché. Sin contraseña configurada no sirve nada.
- Las canónicas siguen apuntando a `www.yuubus.com`; el preview no compite en Google.
- Para retirarlo: `npx wrangler delete --config wrangler.preview.jsonc`.
- Alternativa sin contraseña compartida: Cloudflare Access (Zero Trust, gratis hasta 50 usuarios) sobre el subdominio `workers.dev`.

Revisión física sugerida en cada teléfono: portada en claro y oscuro, `/rutas/ra07-uxacha/` con «Ver en mapa interactivo», una parada, `/como-llegar/monte-alban/`, `/eventos/`, Anúnciate (enlaces de WhatsApp), compartir una ruta por WhatsApp (imagen de vista previa) y una URL inexistente.

## Publicar en Cloudflare (requiere autorización del propietario)

1. Crear el Worker `yuubus-web` en la cuenta de Cloudflare donde está `yuubus.com` y conectar este repositorio (Workers Builds) con `npm run build` como comando.
2. Guardar las dos variables de eventos con `wrangler secret put`.
3. Probar la URL `*.workers.dev`: `/rutas/`, una ruta, `/eventos/`, `/privacy/`, una URL inexistente (debe dar 404).
4. El día del cambio: asignar `www.yuubus.com` y `yuubus.com` como dominios personalizados del Worker y redirigir el dominio raíz a `www`. Esto sustituye los registros DNS que hoy apuntan a Vercel.
5. Verificar y mantener el proyecto de Vercel sin borrar unos días, como vuelta atrás.
6. Disparador de publicación: un *Deploy Hook* que llame el feed al aprobar una publicación (pendiente de autorizar y coordinar con PAPU PRO).

## Piloto de fichas de evento (C19)

Tres eventos en `src/data/eventos-piloto.json` (clave: id de Supabase): Festival Navideño de Parque Primavera, Noche de Rábanos 2026 y Feria de la Empanada de San Antonino. Solo esas fichas usan `worker/event-piloto.mjs`; el resto de la agenda no cambia.

- Título y descripción de búsqueda propios (≤ 65 y 100–160 caracteres; la prueba lo exige).
- Arriba, la vigencia: «Hasta el 6 de enero» en eventos de varios días ya iniciados; cuándo, dónde y acceso en tres renglones. Los horarios sin confirmar se dicen así.
- Evento → guía del lugar (`/como-llegar/…` a menos de 300 m) → ruta con parada registrada (`/rutas/<ruta>/#<ID>`; IDs del catálogo tal cual). «Parada registrada» no es «servicio confirmado», y la ficha lo dice. Sin parada a menos de 500 m, lo dice y no muestra rutas.
- Guías de lugar y paradas principales → eventos cercanos del piloto (`/eventos-cerca.json`, `public/js/eventos-cerca.js`).
- `og:image`: copia ligera de la portada (900 px, ≤ 250 KB, `/og/eventos/<id>.jpg`) generada en el build; WhatsApp no muestra vistas previas con imágenes pesadas. Si el build no puede descargar la portada, usa la original.
- Schema `Event` con fechas en hora de Oaxaca (`-06:00`); nombre, lugar, fechas y URL concuerdan con lo visible.

Adoptarlo en toda la agenda = quitar la condición `guia.piloto[e.id]` y generar título y descripción por plantilla para el resto.

## Límites del plan gratuito de Cloudflare y costo de la agenda

Fuente: documentación de Cloudflare Workers (límites, precios y facturación de recursos estáticos), consultada el 21 dic 2026.

| Concepto | Workers Free | Uso de yuubus.com |
| --- | --- | --- |
| Peticiones al Worker | 100,000 al día (se reinicia a medianoche UTC, 18:00 en Oaxaca) | Solo `/eventos/…`, `/events-preview.json` (una por visita a la portada) y `/sitemap-eventos.xml` |
| Recursos estáticos | Gratis e ilimitados, no cuentan | Todo lo demás: 335 páginas, imágenes, CSS, JS |
| Archivos por versión | 20,000 (25 MiB por archivo) | ~500 archivos, 21 MB |
| CPU por petición | 10 ms | Render de eventos en pocos ms |
| Subpeticiones | 50 por invocación | Máx. 3 (Supabase + 2 índices propios) |

- Si se pasa de 100,000 en un día, solo las rutas del Worker responden 429 hasta las 18:00 de Oaxaca: rutas, paradas, lugares y legales siguen funcionando; la portada muestra el enlace a la agenda en vez de las tarjetas.
- Plan Workers Paid: US$5 al mes con 10 millones de peticiones incluidas (después US$0.30 por millón). Solo hace falta si la agenda pasa de ~3 millones de peticiones al mes.
- Supabase: el Worker consulta `eventos_publicos` como máximo una vez cada 5 min por centro de datos (Cache API), ~288 al día por centro de datos con tráfico continuo. Con una respuesta de ~100 KB (estimado, a medir en el preview) son ~0.9 GB al mes por centro de datos en el peor caso; la cuota gratuita de Supabase es de 5 GB de egress al mes. Con tráfico real será mucho menos.
- La Cache API no funciona en `workers.dev`; en el preview cada isolate consulta Supabase a lo más una vez por minuto.

## Paradas: web y catálogo

El catálogo (feed de PAPU PRO) tiene **2,604 registros de parada**: uno por ruta, sentido y orden (`RA07_IDA_05`, `RA07_REG_12`), 1,264 de ida y 1,340 de regreso en 31 rutas. Una misma esquina donde pasan 5 rutas en ambos sentidos aparece hasta 10 veces.

La web agrupa esos registros en **895 paradas físicas** (mismo nombre a menos de 120 m, o cualquier nombre a menos de 25 m) y publica página solo para las **227** donde coinciden 3 o más rutas. 373 paradas físicas tienen un solo registro (una ruta en un solo sentido).

- La web no modifica ni renombra identificadores editoriales; los slugs de `/paradas/…` son solo URLs.
- `/datos/paradas-fisicas.json` lista cada parada física con sus registros del catálogo, para cotejar con el catálogo SQL.
- Si PAPU PRO publica un identificador de parada física, `network.mjs` debe usarlo en lugar de la agrupación por nombre y distancia.

## Eventos: política de indexación

`worker/event-policy.mjs`:

- Próximo o en curso: indexado y en el sitemap.
- Finalizado con contenido propio (descripción de 120+ caracteres): sigue indexado y en el sitemap hasta 365 días después del cierre, con aviso visible «Este evento ya terminó» y enlace a la agenda vigente. La agenda muestra hasta 6 en «Eventos recientes que ya terminaron».
- Finalizado sin contenido propio o con más de 365 días: `noindex, follow`; la página sigue respondiendo.
- Retirado de `eventos_publicos`: 404. Conservarlo requeriría un archivo de eventos fuera de Supabase (pendiente de decisión).
- «Cancelado» no existe en la RPC; no se muestra hasta que Supabase tenga ese dato.

## Capturas de la app

Solo capturas reales de Android o iPhone, registradas en `src/data/capturas.json`. Sin capturas válidas la web no muestra ninguna.

1. Tomar la captura en el dispositivo, sin editar el contenido. Sin datos personales en pantalla.
2. Guardarla en `capturas-originales/android/<id>.png` o `capturas-originales/ios/<id>.png` (carpeta ignorada por git).
3. `npm run capturas`: escala a 720 px, convierte a WebP y quita metadatos (EXIF, ubicación) → `public/capturas/<plataforma>/<id>.webp`.
4. Registrarla en `src/data/capturas.json`:

```json
{ "id": "inicio", "plataforma": "android", "archivo": "android/inicio.webp", "pantalla": "Inicio",
  "alt": "Pantalla de inicio de YuuBus con Planea tu viaje, Cerca de mí y Rutas",
  "version": "1.1.0+42", "dispositivo": "Samsung Galaxy …", "fecha": "2026-12-22", "autentica": true }
```

El build falla si falta la versión, el dispositivo, la fecha, el archivo o `autentica: true`, o si la imagen no es vertical o pesa más de 450 KB. La portada muestra hasta 3; Anúnciate usa `planea-tu-viaje` o `como-llegar`. No hay botón de App Store hasta que exista el enlace público (`APP_STORE_URL` en `chrome.mjs`).

## Nombre del sistema (CityBus / BinniBus)

Pendiente de decisión del CEO y PAPU PRO. Mientras tanto la web no muestra ninguna denominación y no cambia el valor editorial `tipo` del feed. La app 1.1.0 agrupa `citibus` y `binnibus` bajo «Binnibús». Al decidir, basta llenar `SYSTEMS` en `src/lib/catalog.mjs`; las páginas agrupan y etiquetan solas.

## Reglas de contenido

- Nada se inventa: rutas, paradas, lugares y eventos salen del feed editorial y de Supabase (`eventos_publicos`).
- Horarios: el feed los marca como «referenciales, sujetos a validación en campo». No se publican.
- Paradas: el feed identifica cada parada dentro de su ruta; `src/lib/network.mjs` las agrupa (mismo nombre a menos de 120 m o cualquier nombre a menos de 25 m). Cuando PAPU PRO publique identificadores permanentes, se usan esos.
- Negocios: solo fichas autorizadas en `src/data/negocios.json`; nunca POI de Mapbox.

## Pendiente

- Capturas auténticas de Android (QA42 / 1.1.0+42) y de iPhone (ver «Capturas de la app»).
- Aviso de privacidad 1.1, términos 1.1 y `/eliminar-cuenta/` tras aprobación (borradores en Claude Docs).
- Denominación del sistema (CityBus / BinniBus).
- Estado «cancelado» y archivo de eventos retirados (ambos requieren cambios en Supabase).
- El sitio no carga herramientas de medición ni cookies de terceros, así que no necesita aviso de cookies.
