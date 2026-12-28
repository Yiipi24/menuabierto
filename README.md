# Menú Abierto

Landing de lanzamiento de [menuabierto.com](https://menuabierto.com) — cartas
digitales por QR para restaurantes.

Next.js 15 (App Router), sin dependencias externas. Se despliega en Vercel en
cada push a `main`.

## Desarrollo

```bash
npm install
npm run dev
```

## Pruebas, CI y monitoreo

```bash
npm test          # unitarias, con node:test; no necesitan red ni llaves
npm run lint      # eslint con las reglas de Next y de React
npm run test:e2e  # Playwright contra el sitio construido (npm run build antes)
```

Las unitarias cubren la lógica que decide dinero y direcciones: `lib/precios`,
`lib/slug`, `lib/planes`, `lib/cobro`, `lib/cupones`, `lib/whatsapp`, los
catálogos y las métricas, y la conversación entera del asistente de WhatsApp
(`lib/asistente`, `lib/pedidos`, `lib/whatsapp-cloud`). Viven en `tests/unitarias/` y corren con el `node
--test` de Node 22, sin framework: el único truco es `_resolver.mjs`, que le
agrega la extensión a los `import "./precios"` que Next resuelve solo.

Las de extremo a extremo (`tests/e2e/`) visitan lo que no puede romperse:
portada y búsqueda, una ficha publicada tomada del sitemap y su carta, el
panel mandando a `/entrar`, las páginas de `/comida`, y que el webhook de cobro
rechace lo que no viene firmado. Necesitan `SUPABASE_URL` y
`SUPABASE_PUBLISHABLE_KEY` porque las fichas son reales; con `BASE_URL` apuntan
a un despliegue en vez de levantar uno.

El workflow `ci.yml` corre lint, unitarias y build en cada push y pull request.
Las de extremo a extremo corren después, solo si el repo tiene esas dos llaves
como secretos; si no, el job avisa y se salta en vez de fallar.

Los errores de producción salen por `instrumentation.js` (`onRequestError`,
todo lo que revienta en el servidor) y por `app/error.js` (lo que revienta en
el navegador, vía `POST /api/errores`). Los dos pasan por `lib/errores.js`, que
los deja en el log de Vercel y, si existe `ERRORES_WEBHOOK_URL`, los manda a
un webhook de Slack o Discord, que es el lugar donde alguien los lee. Del lado
del comensal, `@vercel/analytics` en el layout cuenta páginas y orígenes sin
cookies; hay que encender Web Analytics en el proyecto de Vercel para que
empiece a guardar.

## Inteligencia de precios

Guardamos precios estructurados por platillo, en centavos. Nadie más tiene ese
dato —Google Maps guarda el menú como PDF— y hasta ahora no se usaba para
nada. La migración `inteligencia_de_precios` lo convierte en tres cosas:

- **Historial.** `menu_item_price_history` guarda cada cambio de precio con
  su fecha (trigger `menu_items_registrar_precio`); lo que ya existía entró
  como primer punto. El dueño ve el suyo.
- **Para el comensal**, `/precios`: quién vende qué, a cuánto y a qué
  distancia (`platillos_cerca`, un platillo por restaurante, con tope de
  precio opcional y "cerca de mí"), y cuánto cuesta comer en una zona
  (`precios_de_zona`: la mediana de las medianas por restaurante, con su
  rango típico). Aquí sí salen nombres: son los precios que cada carta ya
  publica.
- **Para el dueño, dentro de Premium (y de Pedidos)**, la tarjeta "Tu posición de precio"
  del tablero (`posicion_de_precio`): la mediana de su carta contra la de su
  colonia (o su ciudad, si la colonia no llega) y contra la de su cocina en la
  ciudad, y un aviso cuando queda a más de un cuarto por encima o por debajo
  (`UMBRAL_AVISO` en `lib/inteligencia-precios.js`). Solo cifras agregadas:
  nunca el precio de un competidor con nombre.

Ninguna agregación sale con menos de tres restaurantes detrás
(`minimo_para_agregar()`): con menos, "la mediana de la colonia" es el precio
de alguien identificable. No hay rankings de restaurantes más caros o más
baratos por nombre, a propósito. `precios` es un segmento reservado.

## Reseñas verificadas por escaneo del QR

Contra Google no se gana por volumen de reseñas sino por confianza, y el QR de
la mesa es la única prueba de visita que tenemos (el asistente de WhatsApp manda
el mismo enlace a quien recibió su pedido, que es la prueba de compra): nadie la copia sin pegar un
QR en cada mesa. Al escanear, `/q/<codigo>` —ahora una ruta y no una página,
porque tiene que poder poner la cookie del visitante— registra un **pase de
visita** (`visit_passes`) ligado a esa cookie y, si había sesión, a la
cuenta. Dura siete días (`dias_de_pase()`); volver a escanear renueva el
pase libre en vez de acumular otro.

Al guardar una reseña, `canjear_pase()` busca un pase vigente, sin usar y del
mismo local que sea de esa cookie o de esa cuenta; si lo hay, la reseña queda
con `verified_at` y el pase con `used_review_id`: un pase, una reseña. Sin
pase la reseña se guarda igual, solo sin marca. Editarla no se la quita, y
borrarla libera el pase mientras no haya caducado. Un trigger impide que el
autor ponga `verified_at` desde su propia política de update: la marca solo la
escribe la función.

En la ficha, las verificadas llevan la marca "✓ Verificada" junto al nombre, y
si hay alguna aparece su promedio aparte y dos controles: "Solo verificadas" y
"Verificadas primero" (`lib/pases.js`, con pruebas). Las no verificadas se
muestran siempre: se distinguen, no se bloquean. Los pases viejos se barren
con `limpiar_pases()`.

## Aplicación instalable y avisos por push

Historias de 24 horas, seguir y una bandeja de avisos son mecánicas de
aplicación, y ahora el sitio se instala como una: `app/manifest.js` genera el
manifest, `public/iconos/` trae los PNG (se regeneran desde `app/icon.svg` con
`node scripts/generar-iconos.mjs`), el layout lleva las etiquetas que iOS
exige, y `public/sw.js` es el service worker. Ese worker hace dos cosas y
nada más: enseña los avisos que llegan por push y guarda `/sin-conexion` para
cuando no hay red. No cachea fichas ni cartas a propósito: un precio viejo
servido desde caché es peor que un "sin conexión" honesto.

`/instalar` es la pantalla de instalación: en Android dispara el evento del
navegador con un botón; en iPhone explica los tres toques de Safari, porque
ahí no hay evento que disparar.

Los avisos por push reusan la bandeja: cada fila de `notifications` que aún no
salió (`pushed_at` nulo) se manda a las suscripciones de esa persona
(`push_subscriptions`, una por navegador) si su `profiles.push_prefs` no tiene
ese tipo apagado. Lo hace `repartirPush()` en `lib/push.js` con `web-push` y
llaves VAPID; se llama de aventón desde las acciones que crean avisos
(reseña nueva, respuesta del dueño, historia publicada, reparto de
programadas) y, como red de seguridad, desde `/api/push/repartir` cada cinco
minutos por el cron de `vercel.json`, protegido con `CRON_SECRET`. Un envío
que responde 404 o 410 borra esa suscripción.

Tipos: `historia`, `resena`, `respuesta` e `insignia` (nuevo: ganar una al
reseñar deja aviso). Las preferencias por tipo y el interruptor del
dispositivo viven en `/panel/cuenta#avisos`. Apagar el interruptor borra la
suscripción: no guardamos a dónde mandar nada, que es lo que "desactivar"
tiene que significar.

Variables: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
(`mailto:`), `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (la misma pública, para el
navegador) y `CRON_SECRET`. Se generan una vez con `npx web-push
generate-vapid-keys`. Sin ellas la cuenta lo dice y no ofrece encender nada.

iOS solo entrega push a una aplicación instalada y con iOS 16.4 o más nuevo;
la pantalla de cuenta lo explica cuando el navegador no lo admite.

## Respuesta del dueño y reportes de reseñas

Cualquiera con cuenta reseña, y ahora el dueño contesta: una respuesta por
reseña, pública y editable, que se ve bajo la reseña en la ficha y se escribe
desde `/panel/<id>/resenas` (o desde la propia ficha, si quien mira es el
dueño). La escribe `responder_resena()`, una función que comprueba que quien
responde es el dueño: la columna no se abre por RLS, cuya política de update
sigue siendo solo del autor. Vaciar la respuesta la retira.

Reportar una reseña lo puede hacer el dueño o cualquier comensal con cuenta
—no el autor, que la borra— con un motivo (falsa, ofensiva, publicidad, otra)
y un detalle opcional. Va a `review_reports` y queda **pendiente**: la reseña
sigue visible, y solo el dueño ve la marca "en revisión". No hay moderación
automática a propósito: la cola se resuelve a mano con `npm run reportes`
(lista, `conservar <id>`, `retirar <id>`). Retirar borra la reseña, y el
promedio se recalcula con el trigger de siempre.

Los avisos reusan la bandeja de `/avisos`, que ya admitía más tipos: al dueño
le llega `resena` cuando alguien califica su ficha (trigger
`reviews_avisar_al_dueno`), y al autor `respuesta` cuando el dueño contesta.
`mis_avisos` trae de qué reseña se trata para escribir "Ana te dejó 5
estrellas" sin otra consulta.

## Cargar la carta desde una foto

Capturar sesenta platillos a mano es la fricción número uno del alta. Desde el
editor de cada menú, "Cargar desde una foto" abre
`/panel/<id>/menus/<menuId>/importar`: el dueño sube una foto o un PDF de su
carta (o usa el archivo que el menú ya tiene), un modelo de visión la lee, y
lo que leyó aparece en una **pantalla de revisión obligatoria**: cada sección y
cada platillo se puede corregir, desmarcar o agregar, y nada entra al menú
hasta que el dueño confirma. Lo que se guarda es lo que él dejó, no lo que
devolvió el modelo.

- **Modelo y salida.** `lib/vision.js` llama a `claude-opus-5` con esfuerzo
  medio y salida estructurada contra el esquema JSON de `lib/extraccion.js`
  (secciones → platillos con nombre, descripción y precio). Los precios viajan
  como texto tal como están en la carta y pasan por `aCentavos`, así "1,250"
  no se vuelve $1.25. Una carta ilegible vuelve como `legible=false` con el
  motivo, no como platillos inventados. Los reintentos por negativa del
  clasificador (`fallbacks: "default"`) están encendidos.
- **Cupo y costo.** Cada lectura queda en `menu_extractions` con su modelo y
  sus tokens, y `extracciones_del_mes()` la cuenta contra el cupo del plan:
  3 al mes en Básico, 15 en Plus, 50 en Premium, 200 en Pedidos (`LECTURAS_POR_MES`). Una
  lectura ilegible cuenta; un error nuestro o de la API no. No hay política
  de borrado: el contador no se reinicia a mano.
- **Entrada.** JPG, PNG, WebP, GIF o PDF hasta 10 MB. AVIF no lo acepta la
  API y se rechaza antes de gastar la petición. La página declara
  `maxDuration = 120` porque una foto grande tarda más de los quince segundos
  que Vercel da por defecto.
- **Un menú de archivo** que se importa pasa a ser digital; el archivo se
  queda guardado. Las secciones nuevas van después de las que ya había.

Necesita `ANTHROPIC_API_KEY` en el servidor; sin ella el botón se deshabilita
y lo dice. La lógica que no habla con la API (esquema, limpieza, cupos,
lectura de la revisión) tiene pruebas en `tests/unitarias/extraccion.test.mjs`.

## Fichas sembradas del DENUE (no reclamadas)

Un buscador sin restaurantes no sirve, y ningún dueño publica donde no hay
comensales. Para arrancar, el directorio se siembra con fichas del **DENUE del
INEGI**, el directorio público de negocios de México: nombre, dirección,
colonia, municipio, coordenadas, teléfono y clase de actividad. Nada más: una
ficha sembrada no tiene menú, ni precios, ni horarios, y no se inventan.

```bash
# El CSV se descarga de https://www.inegi.org.mx/app/descarga/?ti=6 (por entidad).
SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
  npm run sembrar-denue -- --archivo denue_19.csv --municipio Monterrey --simular
# Sin --simular escribe. --limite N corta; --codificacion latin1 si el CSV no es UTF-8.
```

- **Idempotente.** Cada ficha lleva `source = 'denue'` y `source_id` (el id
  del INEGI) con índice único: correr el script dos veces no crea dos fichas.
  Además, `ficha_duplicada()` busca un nombre parecido (trigramas, sin acentos)
  a menos de 150 m antes de insertar: si el DENUE trae el mismo local con dos
  razones sociales, o si su dueño ya lo publicó, gana la ficha que ya está.
- **Se distinguen a la vista.** En las tarjetas llevan la insignia "Sin
  verificar" y no ofrecen "Ver menú"; la ficha abre con un aviso que dice de
  dónde salieron los datos y enlaza a `/reclamar?ficha=<id>`. En relevancia,
  la búsqueda pone las reclamadas antes que las sembradas.
- **Reclamar.** El flujo de `/reclamar` es el mismo. Si el correo de la cuenta
  es del dominio del sitio web que la ficha tiene registrado
  (`pedro@tacoselgordo.mx` para `tacoselgordo.mx`), se aprueba al instante:
  `aprobar_reclamo()` asigna `owner_id` sin tocar el id, el slug, el QR ni las
  reseñas, así que la URL y el historial se conservan. Los demás quedan
  pendientes y se resuelven con `npm run reclamos` (lista,
  `aprobar <id>`, `rechazar <id>`). Los correos de proveedores públicos nunca
  cuentan como prueba.
- **Quién escribe.** El script y la aprobación usan la llave de servicio:
  ninguna de las dos es una acción de un usuario. La política de reclamos solo
  deja abrir solicitudes sobre fichas sin dueño.

- **No todo lo que el INEGI llama restaurante lo es.** En las clases 7225xx
  caen la bodega y el estacionamiento de otro negocio, el club de nutrición que
  vende batidos de multinivel y la cooperativa de una escuela. `lib/denue.js`
  las deja fuera por el nombre y la corrida dice cuántas y por qué. El patrón
  va anclado al principio: "La Bodega" es un bar, "Bodega de Tacos El Cuate" es
  una bodega. Un nombre ambiguo pasa: es peor esconder un local real que dejar
  una ficha de más.
- **Las cadenas traen el número de sucursal delante.** "38224 STARBUCKS
  REVOLUCION" se siembra como "Starbucks Revolucion". Hacen falta cuatro
  dígitos o más y que queden al menos dos palabras, para no romper los nombres
  que sí empiezan con un número ("100 Montaditos", "1000 Sabores").

La traducción del CSV (nombres en mayúsculas, la cola "SA DE CV", el número de
sucursal, la vialidad abreviada, la cocina a partir del nombre y de la clase
SCIAN, y qué se descarta) vive en `lib/denue.js` y tiene pruebas. El mapa del
INEGI y su API no son alcanzables desde el entorno de Claude, así que el script
parte del archivo descargado.

## Cobro de los planes

Plus, Premium y Pedidos se cobran con **Mercado Pago**, por restaurante y no por
cuenta, de dos maneras: una **suscripción mensual**, que se cobra sola pero
solo a tarjeta de crédito o de débito, y el **pago por adelantado**, de uno a
doce meses en un solo pago, que acepta OXXO, SPEI, saldo de Mercado Pago y
tarjeta. Se eligió Mercado Pago por eso: muchos de los restaurantes a los que
va esto no tienen tarjeta, y en México Mercado Pago no cobra en automático ni
a OXXO ni a SPEI, pero sí acepta los dos en un pago suelto. Stripe queda como
alternativa y por eso `subscriptions.provider` y `payments.provider` existen
como columnas.

En `/panel/planes`, cada ficha tiene su selector (`elegir-plan.js`): el dueño
elige un plan, luego cómo pagarlo —"cada mes con tarjeta" o "por adelantado"
con los meses—, ve el total en el resumen y toca "Continuar con el pago". Ese
formulario va a `continuarConElPago`, que lo pasa a una de las dos acciones de
abajo sin cambiar lo que comprueban. Lo que no se puede (por ejemplo, el cobro
automático con meses ya pagados por adelantado) se dice en el selector con la
misma razón que daría la acción, y no se preselecciona ningún plan:
"Recomendado" en la tabla es una sugerencia, no una elección.

El flujo de la suscripción:

1. El dueño elige un plan y "cada mes con tarjeta". La acción
   (`contratarPlan` en `app/panel/planes/actions.js`) crea la suscripción en Mercado Pago
   (`/preapproval`) con `external_reference = <restaurante>:<plan>`, guarda la
   fila en `subscriptions` como pendiente y lo manda al `init_point` a pagar.
2. Al pagar vuelve a `/panel/planes/volver?preapproval_id=…`, que sincroniza en
   el momento para que vea su plan sin esperar al webhook.
3. Mercado Pago avisa por webhook a `POST /api/cobro/webhook` cada vez que la
   suscripción cambia (`subscription_preapproval`,
   `subscription_authorized_payment`). Se verifica la firma `x-signature`
   (HMAC-SHA256 sobre `id:…;request-id:…;ts:…;`, con tolerancia de cinco
   minutos), y el aviso solo sirve de timbre: el estado se le pide a la API y
   se escribe con `lib/suscripciones.js`. Procesarlo dos veces deja la base
   igual que una.
4. La regla del plan está en `estadoDesdeSuscripcion` (`lib/cobro.js`) y tiene
   pruebas: `authorized` sube el plan hasta el siguiente cobro más siete días
   de gracia; `paused` (cobro rechazado) conserva la vigencia que ya había y
   la base degrada sola al vencer; `cancelled` respeta lo pagado y nada más.
   Nunca se borra nada: los menús de más quedan guardados y ocultos.

### Pago por adelantado (OXXO y SPEI)

1. El dueño elige un plan, "por adelantado" y los meses ("3 meses · $597";
   los que pasan del tope de OXXO dicen "sin OXXO"). La acción
   (`pagarPorAdelantado` en `app/panel/planes/actions.js`) crea una preferencia
   de Checkout Pro por el total, con `external_reference =
   adelanto:<restaurante>:<plan>:<meses>`, y lo manda a pagar. El prefijo
   existe porque los cargos de las suscripciones también llegan como `payment`.
2. Con tarjeta o saldo vuelve aprobado a `/panel/planes/volver?payment_id=…`.
   Con OXXO o SPEI vuelve pendiente: el plan sube cuando paga en la tienda o
   en su banco, y de eso solo avisa el webhook.
3. `POST /api/cobro/webhook` recibe el aviso `payment`, le pide el pago a la
   API (`lib/adelantos.js`) y llama a `registrar_pago_por_adelantado()`, que
   en una transacción guarda el pago en `payments` y, si está aprobado y no
   se había aplicado, suma los meses. Los meses corren desde que se aprobó el
   pago, al final del plan si ya tenía ese mismo vigente. Mercado Pago avisa
   varias veces del mismo pago; se aplica una sola. Si sincronizar un pago
   falla, el webhook contesta 500 para que Mercado Pago reintente: el aviso
   del pago en OXXO es el único que llega.

Las dos maneras no se juntan, porque juntas cobrarían dos veces el mismo mes:
con la suscripción cobrando no se ofrece el adelanto, y con meses pagados por
adelantado, o con una ficha de OXXO por pagar, no se ofrece la suscripción.
Con un plan vigente se pagan más meses de ese mismo plan o se sube a uno más
alto; con una ficha de OXXO por pagar, solo del plan de la ficha. **Al subir**,
lo que queda de los pagos por adelantado del plan anterior se convierte en días
del nuevo: la parte sin usar de cada pago aplicado y no devuelto, a lo que se
pagó por él, al precio por día del pago nuevo (veinte días de un Premium de
$399 son $266, unos 3.7 días de Pedidos). Lo calcula
`registrar_pago_por_adelantado()`, lo guarda en `payments.credit_cents` del
pago nuevo —para revisar a mano una devolución posterior— y cierra los pagos
del plan anterior. Lo que viene de una suscripción no se convierte. Bajar a
medio periodo no se ofrece.

Los dos caminos escriben el plan de la ficha, y lo hacen en la base con la
fila de la ficha bloqueada: `registrar_pago_por_adelantado()` y
`aplicar_plan_de_suscripcion()`. El segundo es el que usa ahora la
sincronización de la suscripción en vez de un `update` directo, y es donde se
respeta lo pagado por adelantado: un aviso tardío de una suscripción ya
cancelada no recorta esos meses.

Red de seguridad: al abrir `/panel/planes` se vuelven a pedir a la pasarela
los pagos del dueño que siguen pendientes (a lo más cada diez minutos por
pago, y solo los del último mes), por si el aviso de un pago en OXXO se
perdió. Lo que no cubre: si se pierde el primer aviso de un pago, no queda
fila que revisar. Si un dueño pagó y su plan no sube, el pago está en el panel
de Mercado Pago con su referencia `adelanto:…`, y se registra llamando a
`registrar_pago_por_adelantado()` con la llave de servicio.

Lo pagado por adelantado no se renueva solo: al vencer, la ficha vuelve a
Básico como cualquier plan vencido. Todavía no hay un aviso antes de que
venza. Una devolución o un contracargo quedan registrados en `payments`, ya no
bloquean el cobro automático y dejan un aviso en el log, pero no le quitan los
meses a la ficha: eso se decide a mano.

En Mercado Pago, el webhook de la aplicación tiene que tener encendido el
tema **Pagos** (`payment`), además de los de suscripciones; sin él, un pago en
OXXO nunca llega.

El plan solo lo escribe la llave de servicio. Un trigger
(`plan_solo_desde_el_cobro`) rechaza cualquier cambio de `plan` o
`premium_until` que venga de `anon` o `authenticated`: antes bastaba un PATCH
con la llave publicable para ponerse Premium.

Variables de entorno: `MP_ACCESS_TOKEN` (de la aplicación de Mercado Pago; el
de prueba sirve para el sandbox), `MP_WEBHOOK_SECRET` (el secreto que da el
panel de webhooks al registrar la URL), `SUPABASE_SERVICE_ROLE_KEY` (solo en el
servidor), y opcionalmente `PRECIO_PLUS_MXN`, `PRECIO_PREMIUM_MXN` y
`PRECIO_PEDIDOS_MXN` para mover los precios sin desplegar (por defecto 199, 399
y 2,200). Sin `MP_ACCESS_TOKEN` la
página de planes enseña los botones deshabilitados y no se puede contratar.

### IVA

Los precios de arriba son **antes de IVA**, y así se anuncian: "$199 MXN al mes
+ IVA", con el total debajo. Lo que se le manda a Mercado Pago es **con IVA**
(`TASA_IVA` = 16% en `lib/cobro.js`): `precioConIva()` en la suscripción de
cada mes y `totalPorAdelantado()` en el pago por adelantado, que calcula el IVA
sobre el total de los meses (`subtotalPorAdelantado()` es el de antes de IVA).
El tope de OXXO se compara contra el total con IVA, que es lo que la tienda
cobra. La conversión de lo pagado al subir de plan usa los montos que
registró la pasarela, así que ya va con IVA sin cambiar nada en la base.

Una suscripción creada antes de este cambio conserva el monto que se le dio
al crearla: Mercado Pago no lo actualiza solo.

### La página pública de planes

`/planes` enseña los planes, sus precios y las formas de pago a quien todavía
no tiene cuenta. El catálogo y las formas de pago son los mismos componentes
que usa `/panel/planes` (`app/planes/catalogo.js`), para que las dos no puedan
anunciar precios distintos. Contratar sigue pasando por el panel, con la ficha
elegida. `planes` es un segmento reservado.

Queda fuera, a propósito: la factura fiscal (CFDI), que Mercado Pago no emite
por nosotros, y un panel de cobranza propio. La página lo dice.

## Lista de espera

El formulario hace `POST /api/waitlist`. Hoy la ruta valida el correo y lo
registra en los logs de Vercel; cuando exista la base de datos hay que
sustituir ese punto por la escritura real.

## Cifras para SoltecCPU

`GET /api/cifras` contesta los totales que enseña el tablero de operadores de
SoltecCPU: dueños en la lista de espera, fichas publicadas, cuántas de esas
tienen dueño, reclamos aprobados, fichas con un plan de paga vigente y vistas
de ficha de los últimos 30 días. Qué cuenta cada una está en `lib/cifras.js`.

```json
{ "ok": true, "cifras": { "lista_de_espera": 12, "publicadas": 40, "con_dueno": 6, "reclamadas": 3, "de_paga": 2, "visitas": 1280 } }
```

- **Solo conteos.** No sale ningún nombre, correo ni fila, y SoltecCPU no tiene
  ninguna llave de esta base.
- **Solo con el secreto.** Pide `Authorization: Bearer <CIFRAS_SECRET>`, y sin
  él contesta 401. `CIFRAS_SECRET` es de 32 caracteres o más; sin la variable, o
  con una más corta, la ruta está cerrada para todos. En SoltecCPU el mismo
  valor es `MENU_ABIERTO_FIGURES_KEY`. Para cambiarlo se cambian los dos y se
  vuelven a desplegar: entre uno y otro, el tablero dice que no pudo leerlas.
- **Todas o ninguna.** Si un conteo falla contesta 503, y el tablero dice que
  no hay dato en vez de enseñar un cero.

## Indexación

`/robots.txt` y `/sitemap.xml` se generan desde la app (`app/robots.js` y
`app/sitemap.js`). El sitemap se arma con las fichas publicadas, sus cartas
visibles y las páginas por tipo de comida y por zona, y se recalcula cada
hora. Una carta entra solo si tiene algo que enseñar (`menuPublicable` en
`lib/menus-publicos.js`): la de archivo, con su archivo; la digital, con al
menos un platillo. Es la regla con la que la ficha esconde las vacías, y sin
ella el sitemap anunciaba URLs que respondían "Menú no encontrado". Las
páginas con contenido propio (`/precios`, `/instalar`, las de `/comida`)
llevan su canonical; `/precios` lo lleva sin la query, para que cada búsqueda
no cuente como una página distinta.

### Páginas por tipo de comida y por zona

Nadie busca "Menú Abierto": busca "tacos en Coyoacán". Esa búsqueda ya existía
—`/?cocina=tacos&lugar=Coyoacán`— pero vivía en la query, y una dirección con
query no es una página que un buscador indexe ni que alguien comparta. Ahora
tiene la suya:

- `/comida` — el índice: los tipos de comida que tienen restaurante y las zonas
  con más.
- `/comida/[cocina]` — `/comida/tacos`.
- `/comida/[cocina]/[zona]` — `/comida/tacos/coyoacan`.

Cada una reusa `search_restaurants`, tiene su `<h1>`, su texto, su metadata, su
JSON-LD de `ItemList` con migas, y enlaces cruzados a las zonas vecinas y a las
otras cocinas de la zona, que es por donde un rastreador recorre el directorio
sin depender del sitemap.

**Solo existen las que tienen contenido.** El catálogo (`lib/zonas.js`) se arma
con los restaurantes publicados: una combinación con menos de
`MINIMO_POR_PAGINA` restaurantes ni se genera —devuelve 404— ni entra en el
sitemap. Publicar todas las combinaciones posibles de cocina por colonia son
miles de páginas vacías, y eso tiene nombre (*doorway pages*) y castigo.

La zona se escribe con guiones (`gral-escobedo`), al revés que el slug de una
ficha, que va pegado porque el dueño lo dicta por teléfono. `comida` es desde
ahora un segmento reservado, en `lib/slug.js` y en la base.

La portada filtrada, en cambio, lleva `noindex, follow`: enseña lo mismo que la
página de zona, y las dos compitiendo por la misma búsqueda es el sitio
partiéndose la fuerza en dos. La portada sin filtros se indexa igual, y los
enlaces de la búsqueda se siguen.

Solo el despliegue de producción se deja rastrear: en una vista previa de
Vercel el `robots.txt` cierra el sitio entero para que no compita con
producción con el mismo contenido. El dominio sale de `SITIO_URL`, con
`https://menuabierto.com` por defecto.

## Caché e invalidación

Las páginas públicas ya no se declaran `force-dynamic`. La ficha y la carta se
siguen resolviendo en cada visita —leen la sesión para saber si quien mira es
el dueño—, pero lo caro dejó de viajar con ellas: todo lo que la ficha enseña y
solo cambia cuando el dueño lo cambia se guarda en la caché de datos, por slug,
con una vigencia de una hora (`lib/cache.js`).

Una hora es el techo, no la espera. Cada ficha guardada lleva su etiqueta
(`ficha:<slug>`) y quien escribe la tira: guardar el restaurante, subir o
borrar una foto, tocar una carta, publicar una reseña. El dueño que sube el
precio del ribeye recarga y lo ve.

Dos cosas se quedan fuera a propósito:

- **"Abierto ahora"** se pregunta en cada visita. Es lo único de la ficha que
  cambia sin que nadie la toque, y guardarlo una hora mandaría a alguien a un
  local cerrado.
- **Historias, publicaciones y seguidores** salen de `_social/datos`, que
  depende de quién esté mirando y por eso no se guarda. El número de seguidores
  que enseña la ficha sí viaja en lo guardado, así que puede ir hasta una hora
  por detrás: es el único dato de la página al que se le permite ese retraso.

Las páginas de `/comida` van por el mismo camino: el catálogo de cocinas y
zonas se guarda un día y la lista de cada página una hora, las dos bajo la
etiqueta `rutas`, así que un rastreador recorriendo doscientas zonas no cuesta
doscientas búsquedas. Ahí las tarjetas no enseñan "Abierto ahora": es lo único
que cambia sin que nadie lo toque, y guardado una hora mandaría a alguien a un
local cerrado. La búsqueda de la portada, que se resuelve en cada visita, lo
sigue enseñando.

Las traducciones de dirección —el código del QR y los slugs viejos de `/r/`—
se guardan un día bajo la etiqueta `rutas`, junto con el sitemap. Publicar,
ocultar o borrar una ficha las tira: un restaurante que se publica quiere estar
en Google hoy.

## Pedir por WhatsApp

El restaurante ya toma pedidos por ahí. Lo que no tenía era forma de decirlo en
su ficha ni de recibir la lista escrita, así que el pedido llegaba como
"quiero dos hamburguesas de las que vi" y el dueño preguntaba tres veces qué
eran.

El dueño lo prende en su panel con un número —casi nunca es el teléfono de la
ficha, que suele ser el fijo del local— y una línea de letra chica: el mínimo,
hasta dónde entregan, a qué hora cierra la cocina. Es lo que se pregunta por
chat, y preguntarlo es donde se cae un pedido.

Con eso, la ficha enseña un botón junto a "Abierto ahora" y la carta se vuelve
tocable: cada platillo tiene su `+`, abajo aparece una barra con la cuenta, y
"Enviar por WhatsApp" abre el chat con el mensaje ya escrito —los platillos,
sus cantidades, el total y el enlace de la carta—. La barra pregunta también
cómo lo quiere: para comer aquí, para llevar o a domicilio. Esas opciones no
se inventan: salen del modo de servicio y del servicio a domicilio que la
ficha ya declara (`opcionesDeEntrega` en `lib/whatsapp.js`), así que un local
que solo vende para llevar nunca ofrece mesa, y la respuesta va en el mensaje
para que el dueño no tenga que preguntarla. Una carta de archivo (un PDF
o una foto) no se puede tocar platillo por platillo, así que ahí el botón abre
el chat a secas.

**Aquí no se cobra nada.** No hay carrito guardado ni pasarela: lo que sale es
texto, y quien confirma, prepara y cobra sigue siendo el restaurante. El total
viaja diciendo que es aproximado, porque los precios de la carta pueden ir hasta
una hora por detrás de la cocina y un número que el local no confirmó no puede
presentarse como la cuenta. Sin asistente, el pedido a medias que nadie
contestó no queda "pendiente" en ningún lado, porque no existe en ningún lado.
Con el asistente conectado (abajo), ese mismo mensaje lo lee el asistente, y el
pedido sí queda guardado y llega al panel.

El tablero cuenta dos cosas distintas: `whatsapp_click`, tocar el botón, y
`whatsapp_order`, mandar el pedido armado desde la carta. La distancia entre
las dos es lo único que dice si la carta digital está vendiendo o solo
consultándose. La tarjeta del panel enseña la segunda.

El número se guarda normalizado —solo dígitos y con lada, como lo quiere
`wa.me`— en `lib/whatsapp.js`, que es donde el panel lo valida, la ficha arma
el enlace y la carta arma el mensaje. Diez dígitos son mexicanos y se les pone
el 52; el `1` viejo de los celulares se quita solo. Apagar el interruptor no
borra el número: apagarlo un martes no debería costar volver a teclearlo el
miércoles.

## Asistente de WhatsApp

"Pedir por WhatsApp" terminaba en el chat del restaurante, y ahí nadie contesta
el horario a las once de la noche. Con el número del restaurante conectado a
la **Cloud API de WhatsApp**, el sitio contesta solo, con lo que la ficha ya
publica:

- **"¿A qué hora abren?"** — la semana de `restaurant_hours` dicha corta
  ("Lunes a sábado: 1 pm a 11 pm") y si está abierto ahora, en la hora del
  local, con el mismo `restaurant_abierto` de la ficha.
- **"¿Tienen página?"** — su sitio, su ficha en Menú Abierto y sus redes.
- **"Me pasas el menú"** — el enlace de la carta digital (con fotos, precios y
  el botón de pedir) y, si la carta es un PDF o una foto, el archivo tal cual.
- **"¿Dónde están?", "¿aceptan tarjeta?", "¿tienen servicio a domicilio?",
  "¿cuánto cuestan los de pastor?"** — dirección con mapa, formas de pago,
  domicilio con la letra chica del dueño, y precios de la carta.
- **"Quiero 2 de trompo y una coca"** — un pedido.

Contesta con reglas y los datos de la ficha, **sin un modelo de lenguaje**: una
hora de cierre inventada manda a alguien a un local cerrado, y un precio
inventado es una promesa que el restaurante no hizo. Lo que no entiende lo
dice y ofrece las opciones. Toda la conversación es una función pura
(`responder` en `lib/asistente.js`) con pruebas de principio a fin.

### El pedido

Se arma de tres maneras, y las tres terminan en la misma confirmación:

1. **En el chat**, con las listas de WhatsApp: sección, platillo, cantidad.
   Las listas se paginan dentro del tope de diez filas de la API.
2. **Escrito de corrido**: `interpretarPedido` en `lib/pedidos.js` entiende
   cantidades ("2", "dos", "media docena", "x3"), plurales, acentos y una
   letra de más o de menos, y compara contra la carta de ahora. Si un trozo
   puede ser dos platillos ("2 de pastor": taco o gringa), pregunta cuál con
   una lista; lo que no está en la carta lo dice, no lo inventa.
3. **Desde la carta de la ficha**: el botón "Enviar por WhatsApp" manda el
   mensaje ya escrito al número del restaurante, que ahora es el asistente.
   El asistente lo lee renglón por renglón (`leerMensajeDeLaCarta`) y va
   directo a la confirmación.

Luego pregunta cómo lo quiere —las opciones de `opcionesDeEntrega`, las
mismas de la carta—, la dirección si es a domicilio (escrita o con la
ubicación del clip), y enseña el pedido con su total aproximado y la letra
chica del dueño. Lo que el cliente escribe en ese paso es la nota ("sin
cebolla"). Al confirmar, el pedido se guarda en `orders` con los precios del
momento y un código corto sin letras que se confundan ("K7M2").

No se toma pedido si la ficha tiene los pedidos apagados, si el local está
cerrado según su horario, ni de una carta que no se sirve a esa hora. Un
restaurante con la carta solo en PDF recibe el pedido como texto libre.

### Del lado del dueño

- **`/panel/<id>/pedidos`**: los pedidos abiertos del más viejo al más nuevo,
  con el cliente (y un enlace a su chat), la entrega, el mapa, los platillos y
  la nota. Se refresca sola cada veinte segundos y pone la cuenta de nuevos en
  la pestaña: está pensada para quedarse abierta en el mostrador.
- **Aceptar, "Ya está listo", Entregado, Cancelar.** Cada cambio pasa por
  `cambiar_estado_pedido()` —solo el dueño, solo hacia adelante— y le escribe
  al cliente en el mismo chat ("Aceptamos tu pedido K7M2…", "ya va en
  camino"). Entregado le pide la reseña con un enlace de un solo uso
  (`/q/pedido/<token>`, `token_de_resena()`): abrirlo le deja un pase de visita
  como el del QR de la mesa, así que su reseña sale verificada, y lo lleva a
  las reseñas de la ficha sin contar como escaneo. El token se gasta la
  primera vez (`pase_de_pedido()`), caduca a los 30 días y el mensaje va sin
  vista previa, para que el robot de la vista previa no lo gaste. Si el aviso
  no sale, al dueño no se le pide nada. Si pasaron más de 24 horas desde el
  último mensaje del cliente, WhatsApp ya no deja escribirle sin plantilla, y
  la pantalla lo dice.
- **El aviso**: un pedido nuevo deja una fila `pedido` en la bandeja (trigger
  `avisar_de_pedido`) y sale por push en ese momento, urgente y con una hora
  de vida. Se apaga en `/panel/cuenta#avisos` como los demás.

### Cómo funciona por dentro

- `POST /api/whatsapp` comprueba la firma `X-Hub-Signature-256` sobre el
  cuerpo tal cual llegó y contesta 200 de inmediato; el mensaje se atiende
  después, con `after()` (`app/api/whatsapp/atender.js`). `GET` es la
  verificación del webhook con `WHATSAPP_VERIFY_TOKEN`.
- **Qué número es de qué ficha** lo dice `whatsapp_lines`, que solo escribe la
  llave de servicio: quien pudiera apuntar un número a su ficha podría
  quedarse con los mensajes de otro.
- **Meta reintenta**, así que cada mensaje se registra en `whatsapp_inbound`
  (`whatsapp_mensaje_nuevo()`) y el repetido no se atiende: un "Confirmar"
  atendido dos veces serían dos pedidos. Las filas se barren solas a los siete
  días.
- **El estado del chat** (paso, carrito, entrega) vive en `whatsapp_chats` y
  caduca a las tres horas. Los mensajes de un aviso se atienden en orden y de
  uno en uno.
- **Si alguien del restaurante contesta a mano** desde la app de WhatsApp
  Business (coexistencia), Meta manda un eco (`smb_message_echoes`) y el
  asistente se calla dos horas en ese chat. "Hablar con alguien" hace lo mismo,
  pero solo si el restaurante contesta en la app (`answers_in_app`); si no,
  da el teléfono de la ficha en vez de dejar al cliente hablándole a la pared.
- **El cliente se identifica por su teléfono y por su BSUID**, el id que
  WhatsApp da desde 2026 y que es lo único que llega de quien esconde su
  número. Se contesta al teléfono cuando se tiene.
- **Un mensaje por mensaje.** La respuesta y sus botones van juntos: desde el 1
  de octubre de 2026 Meta cobra las respuestas pasadas las primeras mil del mes
  por número, a la tarifa de utilidad del país.

### Envío, mínimo y tiempos

En el editor, dentro de "Pedidos por WhatsApp", el dueño pone sus reglas de
envío (#97). Viven en `restaurants` (`delivery_min_cents`,
`delivery_free_from_cents`, `delivery_zones`, `pickup_minutes`) y las aplica
`lib/envio.js`, que es puro y tiene pruebas:

- **Pedido mínimo a domicilio** y **envío gratis desde** un monto.
- **Hasta tres zonas por radio** desde el punto del local, cada una con su
  costo y su tiempo (`[{ max_km, fee_cents, minutes }]`). La última puede ir sin
  distancia ("más lejos"); una sola sin distancia es un envío fijo.
- **Tiempo para llevar.**

El asistente:

- No pregunta la dirección de un pedido a domicilio por debajo del mínimo:
  dice cuánto falta y ofrece agregar más o pedir para llevar.
- Con zonas por radio, pide primero la ubicación del clip. La distancia la
  mide la base, en línea recta (`distancia_de_entrega`, solo para
  `service_role`), así que las coordenadas del local no salen de ella.
- Más lejos de la última zona, lo dice y ofrece llevar u otra ubicación.
- Con la dirección escrita y sin ubicación, cobra la zona más cara como
  estimado ("Lo confirmamos con tu dirección") e invita a mandar la
  ubicación; si llega en el resumen, el envío se vuelve exacto.
- El resumen suma "Envío: $30 (2.4 km)" al total y dice cuánto tarda. Al
  confirmar se vuelven a aplicar las reglas, por si cambiaron.

El pedido guarda lo prometido (`orders.delivery_fee_cents`, `eta_minutes`,
`distance_m`); el panel de pedidos lo enseña, y el aviso de "aceptado" dice
"llega en unos 35 minutos". `total_cents` sigue siendo solo de los platillos:
las estadísticas de ventas no cuentan envíos. Las reglas también salen, en una
oración, junto al botón de pedir de la ficha y de la carta, para todos los
planes. Sin reglas, todo funciona como antes.

### Conectar un restaurante

Una vez, para el sitio:

1. Una app de Meta con el producto WhatsApp, en el portafolio de negocio de
   Menú Abierto, y un usuario del sistema con token permanente y los permisos
   `whatsapp_business_messaging` y `whatsapp_business_management`.
2. El webhook de la app apuntando a `https://menuabierto.com/api/whatsapp`, con
   el token de verificación, suscrito a `messages` (y a `smb_message_echoes`
   si hay restaurantes en coexistencia).
3. Las variables en Vercel: `WHATSAPP_TOKEN` (el del usuario del sistema),
   `WHATSAPP_APP_SECRET` (el secreto de la app, para la firma),
   `WHATSAPP_VERIFY_TOKEN` (cualquier cadena larga, la misma del paso 2) y,
   opcional, `WHATSAPP_GRAPH_VERSION` (por defecto `v24.0`).
4. Un método de pago en la cuenta de WhatsApp: sin él, desde octubre de 2026
   Meta deja de entregar las respuestas.

Por restaurante: su número entra a la Cloud API —con el registro insertado
(Embedded Signup) y coexistencia, sigue usando su app de WhatsApp Business en
el mismo número— y se conecta con

```bash
SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… WHATSAPP_TOKEN=… \
  npm run whatsapp -- conectar <slug> <phone_number_id> <número> --waba <id> [--app]
# npm run whatsapp            lista los conectados
# npm run whatsapp -- pausar|reanudar|desconectar <slug>
```

El script comprueba el id contra Meta, suscribe la app a esa cuenta y pone el
número como el de pedidos de la ficha, para que la carta mande ahí. El dueño
prende "Recibir pedidos por WhatsApp" en su panel, como siempre; sin eso el
asistente contesta preguntas pero no toma pedidos.

**El asistente es del plan Pedidos** ($2,200 al mes): Premium más el asistente,
100 menús, 200 lecturas de carta por foto y la alta asistida, que es esta
conexión hecha con el dueño. Sin el plan vigente, el número conectado se trata
como pausado (`asistenteIncluido` en `lib/planes.js`, que filtra
`lineasActivas` en `app/api/whatsapp/atender.js`): no contesta ni toma
pedidos, y el panel le dice al dueño por qué. Los pedidos que ya tenía los
sigue atendiendo. El script avisa si se conecta una ficha sin el plan. Los
demás planes conservan el botón "Pedir por WhatsApp", que deja el mensaje en el
chat del restaurante.

En la base, `pedidos` va después de `premium` en `plan_tier`, y hereda lo de
Premium en las dos funciones que preguntaban por él con nombre
(`menus_incluidos` y `posicion_de_precio`). La búsqueda destacada ya tomaba
cualquier plan de paga. En la app, lo que preguntaba "¿es Premium?" pregunta
`premiumIncluido()`.

**Estadísticas de pedidos** (`/panel/<id>/pedidos/estadisticas`): pedidos,
lo vendido y el ticket promedio (de referencia, sin cancelados), lo que más se
pide, a qué hora y cómo, en 7, 30 o 90 días. Las cuenta
`estadisticas_de_pedidos()` en la base —PostgREST corta en mil filas y un local
con movimiento las pasa en un trimestre—, con `security invoker` para que la
RLS de `orders` deje ver solo los propios. Las horas van en la zona del
restaurante (la del centro si la suya no es válida), y los platillos se cuentan
como los pinta el panel: un renglón sin nombre no cuenta y uno sin cantidad
válida vale 1.

En OXXO se paga hasta $10,000 de una vez (`TOPE_OXXO_CENTAVOS`): 6 y 12 meses
de Pedidos por adelantado salen marcados "sin OXXO" y se pagan por SPEI, con
saldo o con tarjeta.

**Queda fuera, a propósito:** cobrar por el chat, escribirle al cliente fuera
de las 24 horas (necesita plantillas aprobadas), avisarle al dueño por
WhatsApp en vez de por push (también plantilla, y se paga), un solo número
para varias sucursales, y entender audios o fotos: a esos contesta que por
ahora solo lee texto. Los pedidos guardan teléfono y dirección del cliente:
el aviso de privacidad del restaurante tiene que decirlo.

## Alta guiada y el embudo del dueño

Arriba del editor de cada ficha (`/panel/<id>`) va la lista **"Para publicar
tu ficha"**, con su avance (`app/panel/[id]/alta-guiada.js`):

1. dirección con su punto en el mapa;
2. horario;
3. al menos una foto visible;
4. la carta: un menú visible con platillos, o con su archivo;
5. el QR descargado;
6. publicada;
7. la carta en Google Maps.

Cada paso se marca solo y lleva a su sección. Quién decide qué está listo es
`pasosDeAlta()` en `lib/alta.js`, una función pura con pruebas. La lista
desaparece cuando todo está listo.

- **La carta primero desde una foto.** Si la ficha no tiene menús, el paso de
  la carta ofrece "Cargar tu carta desde una foto" (`empezarCartaConFoto`):
  crea el menú "Carta" con las reglas de `crearMenu` y abre la pantalla de
  importar. Capturarla a mano queda como segunda opción.
- **Publicar avisa, no bloquea.** Si falta la carta o la dirección, "Publicar"
  abre un diálogo que dice qué falta, con "Completar primero" y "Publicar de
  todos modos" (`app/panel/[id]/boton-publicar.js`).
- **El embudo** vive en `alta_pasos`: una fila por ficha y paso, con la
  primera vez que se dio. Los pasos son `alta_creada`, `menu_creado`,
  `qr_descargado`, `ficha_publicada` y `google_enlazado`. Los anotan las acciones del panel
  (`registrarPaso`, que nunca truena) con la sesión del dueño; la RLS solo deja
  leer y agregar en fichas propias. El QR se anota al bajar el PNG o el SVG,
  porque es lo único de la lista que no se deduce de la ficha. Para contar:

  ```sql
  select paso, count(*) from alta_pasos group by paso;
  ```

  Una ficha sembrada del DENUE que alguien reclama no pasa por
  `crearRestaurante`, así que no anota `alta_creada`; sus otros pasos sí.
- **La carta en Google Maps** (#100). La pantalla del QR (`/panel/<id>/qr#google`)
  da el enlace de la carta para copiar y los tres pasos del Perfil de Negocio:
  Editar perfil, la sección de contacto y el enlace del menú. Es el enlace de
  la carta y no el del QR: el del QR anota una visita y deja un pase para
  reseña verificada, y quien llega desde Maps no estuvo en la mesa. Google no
  avisa cuando el enlace queda puesto, así que el dueño lo marca con "Ya la
  puse en Google" (`marcarCartaEnGoogle`), que anota `google_enlazado`.
  `/ayuda#google` lo explica también.

  El siguiente nivel —que el menú y los precios se actualicen solos en Maps,
  como socio de menús de Google (feeds del Actions Center) o con la API de Mi
  Negocio y permiso del dueño— no se ha solicitado: pasa por una revisión de
  Google y es otro proyecto.

## Ayuda y soporte

`/ayuda` junta por dónde escribirnos y las preguntas frecuentes, en dos grupos:
quien tiene un restaurante y quien busca dónde comer. Se llega desde el pie de
todas las páginas públicas, desde "Publicar toma una tarde" en la portada,
desde "Ayuda" en la barra de arriba del panel y desde el final de la lista
"Para publicar tu ficha".

- **Las respuestas salen de `lib/soporte.js`** (`preguntasFrecuentes()`), y las
  cifras que citan —precios antes y con IVA, el tope de OXXO, los días de
  gracia, las lecturas de carta por foto de cada plan— se leen de `lib/cobro.js`,
  `lib/planes.js` y `lib/extraccion.js`. Cambiar un precio con
  `PRECIO_PLUS_MXN` cambia también la respuesta. Las pruebas
  (`tests/unitarias/soporte.test.mjs`) comprueban que los números de la
  respuesta sean los que se cobran.
- **Los mismos textos van como `FAQPage`** en los datos estructurados
  (`jsonLdPreguntas`). Las respuestas no van en acordeón, para que se busquen
  con Ctrl+F y cada una se enlace con su ancla (`/ayuda#qr`).
- **El WhatsApp de soporte se prende con `SOPORTE_WHATSAPP`** en Vercel (diez
  dígitos o con lada; se normaliza como el de pedidos). Sin la variable, o mal
  escrita, solo se ofrece el correo, `hola@menuabierto.com`
  (`CORREO_DE_SOPORTE`). Como toda variable de Vercel, cambiarla pide un
  despliegue nuevo.
- `ayuda` es una ruta fija (migración `20261121041716_ayuda_es_ruta_fija`):
  ningún restaurante se puede quedar con esa dirección. Una prueba de
  `slug.test.mjs` compara `RESERVADAS` con la lista de la última migración que
  redefine `slug_reservado`, para que las dos no se separen.

## Aviso de privacidad y términos

`/privacidad` (aviso integral, con el aviso corto arriba en `#simplificado`) y
`/terminos` (#81). Se enlazan desde el pie (`app/pie.js`), y cada formulario
que pide datos personales —registro, reclamo de ficha, lista de espera— lleva
junto al botón la línea de `app/aviso-legal.js`.

- **El texto sale de `lib/legal.js`**: qué datos se recaban y para qué
  (`datosQueRecabamos`), los proveedores que los tratan y a quién se transfieren
  (`terceros`), cuánto se guardan (`conservacion`) y los apartados de los
  términos. El nombre y los días de la cookie del visitante se leen de
  `lib/eventos.js`, y el correo, de `lib/soporte.js`. Si se agrega un formulario
  o un proveedor nuevo, va en esa lista; `tests/unitarias/legal.test.mjs` revisa
  que estén los que hay.
- **La identidad del responsable** se prende con `LEGAL_RAZON_SOCIAL`,
  `LEGAL_DOMICILIO` y `LEGAL_RFC` en Vercel (requiere despliegue), y la ciudad
  de los tribunales de los términos con `LEGAL_CIUDAD_TRIBUNALES`; sin ella, ese
  párrafo no sale. Sin las otras el
  aviso nombra a "Menú Abierto", da el correo y dice que la razón social y el
  domicilio se dan a quien los pida. La ley pide la identidad y el domicilio
  del responsable: hay que llenarlas antes de lanzar.
- **El asistente de WhatsApp**, al pedir la dirección de un pedido a domicilio,
  dice quién la recibe y enlaza a `/privacidad#terceros`, donde está la
  transferencia al restaurante: la ley pide el aviso antes de recabar el dato.
- **`ACTUALIZADO`** (en `lib/legal.js`) es la fecha que ven ambas páginas: se
  cambia a mano cuando cambia el contenido.
- El texto lo escribió el equipo a partir de lo que hace el código; conviene
  que lo revise un abogado antes de lanzar.

## Cabeceras de seguridad

`next.config.js` manda a todo el sitio:

- `X-Frame-Options: DENY` y `frame-ancestors 'none'`: nadie más puede meter el
  sitio en un iframe;
- `X-Content-Type-Options: nosniff`;
- `Referrer-Policy: strict-origin-when-cross-origin`;
- `Permissions-Policy`: cámara, micrófono y ubicación solo para el propio
  sitio (las historias, "cerca de mí" y el punto del local), lo demás para
  nadie;
- una `Content-Security-Policy` corta: `base-uri 'self'`, `object-src` que
  deja solo el sitio y el almacenamiento de Supabase (el PDF de una carta de
  archivo va en `<object>`), y `upgrade-insecure-requests`.

La política no restringe scripts todavía: Next mete scripts en línea, y
cerrarlos pide un nonce por respuesta, que vuelve dinámicas todas las páginas.
Un recurso nuevo que el sitio incruste con `<object>` o desde otro dominio en
un iframe propio pide tocar esta lista. En local, `nosniff` hace que la
consola se queje de `/_vercel/insights/script.js`, que solo existe en Vercel;
no es un error del sitio.

## Contraste

El texto tiene que llegar a 4.5:1 contra su fondo (WCAG AA), y axe lo revisa
en las páginas públicas. Los colores base de `globals.css` ya cumplen sobre
blanco, `--paper` y `--paper-warm`: `--accent` (`#bf4121`, también como fondo
de los botones con texto blanco) y `--ink-faint` (`#746a63`). Un color nuevo
para texto se mide antes de entrar.

Las paletas de la carta (`PALETAS` en `lib/plantillas.js`) son del dueño y su
acento va como texto sobre fondos claros y sobre el pizarrón oscuro. Ningún
color sirve para los dos, así que `variablesDeEstilo` manda tres: el acento
tal cual, para adornos y barras, y su versión legible en cada fondo
(`--menu-acento-en-claro` y `--menu-acento-en-oscuro`, de `colorLegible`). La
carta usa la que toca en `--menu-acento-texto`. Una paleta nueva que no se lea
rompe `plantillas-contraste.test.mjs`, no la carta.

## La carta a 360 px: objetivos táctiles y moneda

- **Objetivos de 24 px.** Lo que se toca por sí solo —"Buscar", los "Volver…",
  "Ya tengo cuenta", los enlaces del pie, de la portada y de `/ayuda`— mide al
  menos 24 px de alto a 360 px (WCAG 2.2, 2.5.8). Crecen con relleno vertical
  y no cambiando su `display`, que en `.btn-texto` movería márgenes en medio
  panel. Los enlaces dentro de un párrafo quedan como están: la norma los
  exceptúa. El título de una tarjeta mide menos, pero su `::after` cubre la
  tarjeta entera, que es lo que se toca.
- **La moneda.** Debajo de la última carta, `leyendaDePrecios()`
  (`lib/menus-publicos.js`) dice "Precios en pesos mexicanos (MXN), con IVA
  incluido, como los publica el restaurante." Solo si hay platillos con precio
  en una carta digital: una de archivo trae los suyos dentro del PDF. El
  editor del menú le pide al dueño capturar el precio final, con IVA, que es lo
  que la ley pide enseñar. Los datos estructurados ya llevaban
  `priceCurrency`.
- **`/explorar`** es una redirección permanente (308) en `next.config.js`, con
  la query intacta. Antes era una página con `redirect()`, que respondía 307
  con el cascarón de la portada y su mismo título. Ya no se cierra en
  `robots.js`: así los buscadores siguen la redirección de los enlaces viejos.

## Fotos: tamaño y peso

Las fotos se guardan como las sube cada quien (hasta 5 MB) y se sirven
transformadas: `lib/imagenes.js` cambia `/storage/v1/object/public/` por
`/storage/v1/render/image/public/` y pide ancho y calidad. El almacenamiento de
Supabase redimensiona al vuelo y, si el navegador lo acepta, entrega WebP o
AVIF; no agranda una foto más chica que el ancho pedido. `propsDeFoto(url,
{ anchos, calidad, sizes })` da el `src`, el `srcSet` y el `sizes` de un
`<img>`. Lo que no viene del almacenamiento (las fotos de `/public`, la vista
previa de un archivo recién elegido) pasa sin tocar.

- La portada de la ficha va con `fetchPriority="high"`: React la hoistea como
  `<link rel="preload">`. El layout abre la conexión al almacenamiento desde
  el `<head>` (`preconnect`).
- Lo que queda debajo (favoritos, publicaciones) se pide a 720 como máximo,
  con `loading="lazy"`: en 4G compite por el ancho de banda con la portada.
- La carta de archivo (una foto de la carta impresa) va hasta 2000 de ancho y
  calidad 80, porque es texto que se tiene que leer. "Abrir el menú completo"
  sigue llevando al original.
- El encabezado de la portada sale de `public/portada/hero-<ancho>.webp`, que
  genera `node scripts/generar-portada.mjs`.

Medido con Playwright en un Pixel 7 a 1.6 Mbps y 150 ms (#82): la ficha de
muestra pasó de 26 s de LCP a unos 2.5 s (la portada, de un PNG de 1.2 MB a un
WebP de 70 KB), y la portada del sitio de 5.5 s a unos 2.5 s.

Las transformaciones las cobra Supabase por imagen de origen distinta al mes,
con un cupo incluido en el plan. Si se apagan en el proyecto, `render/image`
deja de responder y las fotos se rompen: se vuelve a servir el original
quitando el cambio de ruta en `urlTransformada`.

## Datos estructurados y enlaces compartidos

Cada ficha y cada carta llevan su bloque `application/ld+json`
(`lib/jsonld.js`): la ficha se declara como `Restaurant` —con su dirección, su
horario, su rango de precio, su calificación y sus últimas reseñas— y la carta
como `Menu`, con sus secciones, sus platillos y sus precios. Las dos apuntan al
mismo `@id`, así que un buscador entiende que hablan del mismo lugar. El marcado
solo dice lo que la página ya enseña.

Un restaurante que toma pedidos declara además su `OrderAction`, que apunta al
mismo chat con el mismo mensaje que el botón: la regla de esa hoja es que el
marcado no diga nada que la página no enseñe.

Las mismas páginas arman sus etiquetas de Open Graph y de Twitter con
`lib/compartir.js`, para que un enlace pegado en WhatsApp llegue con la foto del
restaurante en vez de un recuadro gris. La imagen es la primera foto de la ficha
—la fachada— y, cuando no tiene ninguna, la del sitio: se deja en
`public/compartir/og.jpg` (ver `public/compartir/LEEME.md`) y, si tampoco está,
se usa la del encabezado.
