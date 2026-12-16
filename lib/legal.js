// El aviso de privacidad y los términos (#81, criterio 10 del tablero #83).
//
// El texto vive aquí y no en las páginas por lo mismo que la ayuda vive en
// `lib/soporte.js`: cita datos que tienen dueño en otro lado —el nombre de la
// cookie del visitante y sus días, el correo de soporte, lo que dura el chat
// del asistente— y un aviso que dice "180 días" cuando la cookie dura 365 es
// un aviso falso. Por eso esas cifras se leen de donde se usan.
//
// La identidad del responsable (razón social, domicilio, RFC) se prende con
// variables, no en el código, como el WhatsApp de soporte: son datos de una
// persona o empresa, no viven en un repositorio público y no se inventan.
// Como toda variable de Vercel, cambiarlas pide un despliegue. Sin ellas el
// aviso sale igual, con el nombre comercial y el correo, y dice que la
// identidad completa se da a quien la pida.

import { CORREO_DE_SOPORTE } from "./soporte";
import { COOKIE_VISITANTE, DIAS_COOKIE } from "./eventos";

// La fecha que el aviso y los términos dicen como "última actualización". Se
// cambia a mano cuando cambia el contenido: es la fecha que la ley pide que
// el titular pueda ver.
export const ACTUALIZADO = "2026-12-14";

// El chat del asistente de WhatsApp caduca a las tres horas (README, sección
// del asistente; `lib/asistente.js`).
export const HORAS_DEL_CHAT = 3;

function limpio(valor) {
  const texto = String(valor ?? "").trim();
  return texto.length ? texto : null;
}

/**
 * Quién es el responsable de los datos. Lee `LEGAL_RAZON_SOCIAL`,
 * `LEGAL_DOMICILIO`, `LEGAL_RFC` y `LEGAL_CIUDAD_TRIBUNALES` (la ciudad cuyos
 * tribunales resuelven una controversia, para los términos); lo que falte
 * queda en null y la página no lo inventa.
 */
export function responsable(entorno = process.env) {
  const razonSocial = limpio(entorno.LEGAL_RAZON_SOCIAL);
  const domicilio = limpio(entorno.LEGAL_DOMICILIO);
  const rfc = limpio(entorno.LEGAL_RFC);
  const ciudadTribunales = limpio(entorno.LEGAL_CIUDAD_TRIBUNALES);
  return {
    nombreComercial: "Menú Abierto",
    razonSocial,
    domicilio,
    rfc,
    ciudadTribunales,
    correo: CORREO_DE_SOPORTE,
    completo: Boolean(razonSocial && domicilio),
  };
}

/** "Menú Abierto (Razón Social, S.A. de C.V.)" o solo "Menú Abierto". */
export function nombreDelResponsable(r = responsable()) {
  return r.razonSocial ? `${r.razonSocial}, que opera Menú Abierto` : r.nombreComercial;
}

// "14 de diciembre de 2026", sin depender de la zona del servidor.
const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
export function fechaLegible(iso = ACTUALIZADO) {
  const [a, m, d] = String(iso).split("-").map(Number);
  if (!a || !m || !d) return String(iso);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

/**
 * Los datos que se recaban, por quién los da y para qué. Es el inventario que
 * pedía #81: cada fila corresponde a algo que hoy existe en el código.
 */
export function datosQueRecabamos() {
  return [
    {
      id: "cuenta",
      quien: "Quien crea una cuenta (comensal o dueño)",
      datos: ["nombre", "correo electrónico", "contraseña (guardada cifrada por el proveedor de autenticación)"],
      para: "abrir y proteger tu cuenta, y escribirte sobre ella",
    },
    {
      id: "restaurante",
      quien: "Quien publica o reclama un restaurante",
      datos: [
        "datos del negocio (nombre, dirección, ubicación, horario, teléfono, redes, fotos, menús y precios)",
        "la evidencia que escribes al reclamar una ficha",
        "el número de WhatsApp que conectas al asistente",
      ],
      para: "publicar la ficha, verificar que el negocio es tuyo y operar los pedidos por WhatsApp",
    },
    {
      id: "pedidos",
      quien: "Quien pide por WhatsApp a un restaurante",
      datos: [
        "nombre y número de WhatsApp (o el identificador que WhatsApp entrega cuando escondes tu número)",
        "lo que pides, la forma de entrega, la dirección y, si la compartes, la ubicación",
        "el costo y el tiempo de envío calculados",
      ],
      para: "armar tu pedido, entregárselo al restaurante y avisarte cuando cambia de estado",
    },
    {
      id: "resenas",
      quien: "Quien escribe, responde o reporta una reseña",
      datos: ["la calificación, el texto y tu nombre visible", "el motivo y el detalle de un reporte"],
      para: "publicar la reseña, marcarla como verificada cuando escaneaste el QR o pediste, y revisar los reportes",
    },
    {
      id: "visita",
      quien: "Cualquier visitante",
      datos: [
        `un identificador anónimo en la cookie \`${COOKIE_VISITANTE}\` (dura ${DIAS_COOKIE} días)`,
        "las fichas y cartas que abres, si llegaste por el QR, y los botones que tocas en ellas (ver menú, llamar, cómo llegar, guardar, pedir por WhatsApp, ver o copiar un cupón)",
        "tu ubicación, solo si tocas \"Cerca de mí\" y la autorizas en tu navegador; se usa para esa búsqueda y no se guarda",
      ],
      para: "dar al restaurante estadísticas de sus visitas, marcar como verificada la reseña de quien escaneó el QR y evitar contar dos veces la misma visita",
    },
    {
      id: "avisos",
      quien: "Quien activa los avisos",
      datos: ["la suscripción de notificaciones de tu navegador"],
      para: "mandarte los avisos que elegiste (pedidos nuevos, reseñas y respuestas, insignias, historias de restaurantes que sigues)",
    },
    {
      id: "pagos",
      quien: "Dueños que contratan un plan",
      datos: ["el plan, el monto y el estado de cada pago"],
      para: "cobrar el plan y saber hasta cuándo está vigente. Los datos de tu tarjeta los recibe Mercado Pago, no nosotros",
    },
    {
      id: "contacto",
      quien: "Quien nos escribe o se apunta en la lista de espera",
      datos: ["correo electrónico y lo que nos escribes"],
      para: "contestarte y avisarte cuando abramos en tu zona",
    },
  ];
}

/**
 * A quién se le entregan datos para que nos preste un servicio (remisiones a
 * encargados) y a quién se le transfieren. No se venden datos a nadie.
 */
export function terceros() {
  return {
    encargados: [
      { nombre: "Supabase", para: "base de datos, autenticación y almacenamiento de fotos" },
      { nombre: "Vercel", para: "alojamiento del sitio y analítica de visitas sin cookies" },
      { nombre: "Meta (WhatsApp Business)", para: "los mensajes del asistente de pedidos" },
      { nombre: "Mercado Pago", para: "el cobro de los planes" },
      { nombre: "Anthropic", para: "leer la foto de una carta y proponer sus platillos, solo cuando el dueño lo pide" },
      { nombre: "El servicio de notificaciones de tu navegador", para: "entregar los avisos que activaste" },
    ],
    transferencias: [
      {
        a: "El restaurante al que le pides",
        que: "tu nombre, tu número de WhatsApp, tu pedido y, si es a domicilio, tu dirección y ubicación",
        para: "preparar y entregar tu pedido. Esta transferencia no necesita tu consentimiento porque es necesaria para cumplir lo que pediste",
      },
    ],
  };
}

/**
 * Cuánto se guarda cada cosa. Lo que no tiene plazo escrito se guarda
 * mientras exista la cuenta, y se borra al pedir la cancelación (#103).
 */
export function conservacion() {
  return [
    `El estado de una conversación con el asistente de WhatsApp caduca a las ${HORAS_DEL_CHAT} horas.`,
    `La cookie \`${COOKIE_VISITANTE}\` se pone la primera vez que abres una ficha y caduca a los ${DIAS_COOKIE} días. La puedes borrar desde tu navegador.`,
    "Los datos de tu cuenta, tus reseñas y los pedidos se guardan mientras exista tu cuenta o la del restaurante. Puedes pedir que se borren en cualquier momento escribiéndonos.",
    "Los registros de pagos se guardan el tiempo que exigen las leyes fiscales.",
  ];
}

/** Los apartados de los términos, en orden. Cada uno: id, título, párrafos. */
export function apartadosDeTerminos(r = responsable()) {
  return [
    {
      id: "servicio",
      titulo: "Qué es Menú Abierto",
      parrafos: [
        "Menú Abierto es un directorio de restaurantes con su carta, sus precios y sus reseñas, y una herramienta para que cada restaurante publique y mantenga su ficha, su código QR y, en el plan Pedidos, un asistente que toma pedidos por WhatsApp.",
        "Menú Abierto no vende comida, no prepara ni entrega pedidos y no cobra los pedidos: eso lo hace cada restaurante, que es el responsable de lo que ofrece.",
      ],
    },
    {
      id: "cuentas",
      titulo: "Tu cuenta",
      parrafos: [
        "Para reseñar, guardar favoritos o publicar un restaurante necesitas una cuenta. Eres responsable de lo que se haga con ella y de mantener tu contraseña en secreto.",
        "Puedes dejar de usarla cuando quieras y pedir que la borremos escribiéndonos.",
      ],
    },
    {
      id: "restaurantes",
      titulo: "Si publicas un restaurante",
      parrafos: [
        "Solo publica o reclama un negocio que sea tuyo o que estés autorizado a administrar. Podemos pedir pruebas y rechazar un reclamo.",
        "Tú eres responsable de que la información de tu ficha sea cierta y esté al día: horarios, dirección, platillos y precios. Los precios se publican como el precio final que paga el cliente, con IVA incluido.",
        "Nos das permiso de mostrar en Menú Abierto, y en los enlaces que se compartan de tu ficha, los textos, fotos y menús que subas. Debes tener derecho a usarlos.",
        "Algunas fichas se crearon con datos públicos del DENUE del INEGI y dicen que no están verificadas. Si el negocio es tuyo, puedes reclamarla.",
      ],
    },
    {
      id: "resenas",
      titulo: "Reseñas",
      parrafos: [
        "Las reseñas son la opinión de quien las escribe. Una reseña \"verificada\" es de alguien que escaneó el QR del local o recibió un pedido.",
        "No se permiten reseñas falsas, ofensivas, con datos personales de otras personas o que promocionen otro negocio. Cualquiera con cuenta puede reportarlas; las revisa una persona y puede retirarlas.",
        "Un restaurante no debe ofrecer descuentos ni regalos a cambio de reseñas.",
      ],
    },
    {
      id: "pedidos",
      titulo: "Pedidos por WhatsApp",
      parrafos: [
        "Cuando pides por WhatsApp, el pedido es entre tú y el restaurante. El asistente ayuda a armarlo y le avisa al restaurante; el total que muestra es de referencia y lo cobra el restaurante.",
        "El restaurante decide si acepta el pedido, cuánto cuesta el envío y en cuánto tiempo llega, según las reglas que publicó.",
      ],
    },
    {
      id: "planes",
      titulo: "Planes y cobros",
      parrafos: [
        "El plan Básico es gratis. Los planes de paga y lo que incluye cada uno se publican en /planes, en pesos mexicanos y antes de IVA; al pagar se agrega el IVA del 16 %.",
        "Con cobro automático, se cobra cada mes a tu tarjeta por medio de Mercado Pago hasta que lo canceles. Lo cancelas en cualquier momento desde tu panel; el plan sigue hasta el fin del periodo que ya pagaste y no se vuelve a cobrar.",
        "Lo pagado por adelantado (OXXO, SPEI, saldo o tarjeta) cubre los meses elegidos y no se renueva solo.",
        "Si un plan vence o se cancela, la ficha vuelve a Básico: tus menús de más se guardan, pero no se ven hasta que renueves o borres los que sobren.",
        "En el plan Pedidos, los mensajes de WhatsApp los cobra Meta aparte, a la tarjeta de tu cuenta de WhatsApp.",
        "Por ahora Menú Abierto no emite factura fiscal (CFDI) desde el sitio.",
      ],
    },
    {
      id: "uso",
      titulo: "Uso aceptable",
      parrafos: [
        "No uses Menú Abierto para publicar contenido ilegal o engañoso, suplantar a otra persona o negocio, enviar mensajes no solicitados, ni para extraer de forma masiva los datos del sitio o saturarlo.",
        "Podemos suspender o retirar una cuenta, una ficha o un contenido que incumpla estos términos.",
      ],
    },
    {
      id: "responsabilidad",
      titulo: "Responsabilidad",
      parrafos: [
        "Hacemos lo posible por que el sitio funcione siempre, pero puede fallar o estar en mantenimiento. No somos responsables de la información que publica cada restaurante, de sus precios ni de la calidad de sus alimentos o de sus entregas.",
      ],
    },
    {
      id: "cambios",
      titulo: "Cambios a estos términos",
      parrafos: [
        "Si cambiamos estos términos, publicamos la nueva versión aquí con su fecha. Si el cambio afecta un plan de paga, te avisamos antes de que aplique.",
      ],
    },
    {
      id: "ley",
      titulo: "Ley aplicable",
      parrafos: [
        "Estos términos se rigen por las leyes de los Estados Unidos Mexicanos. Si eres consumidor, conservas los derechos que te da la Ley Federal de Protección al Consumidor y puedes acudir a la Procuraduría Federal del Consumidor (PROFECO).",
        // Sin la ciudad no se inventa una: el párrafo se omite.
        r.ciudadTribunales
          ? `Para cualquier controversia que no se resuelva ante PROFECO, las partes se someten a los tribunales competentes de ${r.ciudadTribunales}.`
          : null,
      ].filter(Boolean),
    },
  ];
}
