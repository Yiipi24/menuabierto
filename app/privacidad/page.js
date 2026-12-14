import Link from "next/link";
import Nav from "../nav";
import Pie from "../pie";
import {
  ACTUALIZADO,
  conservacion,
  datosQueRecabamos,
  fechaLegible,
  nombreDelResponsable,
  responsable,
  terceros,
} from "../../lib/legal";
import { COOKIE_VISITANTE, DIAS_COOKIE } from "../../lib/eventos";

export const metadata = {
  title: "Aviso de privacidad — Menú Abierto",
  description:
    "Qué datos personales recaba Menú Abierto, para qué los usa, con quién los comparte, cuánto los guarda y cómo ejercer tus derechos ARCO.",
  alternates: { canonical: "/privacidad" },
};

// El aviso de privacidad integral (LFPDPPP, #81, criterio 10 del tablero #83).
// Arriba va el aviso simplificado, que es el que se enlaza desde los
// formularios; abajo, el integral. El contenido sale de `lib/legal.js`, y la
// identidad del responsable, de variables (`LEGAL_*`) que se leen al compilar.

export default function Privacidad() {
  const r = responsable();
  const quien = nombreDelResponsable(r);
  const datos = datosQueRecabamos();
  const { encargados, transferencias } = terceros();
  const correo = (
    <a href={`mailto:${r.correo}?subject=${encodeURIComponent("Derechos ARCO")}`}>{r.correo}</a>
  );

  return (
    <>
      <Nav />
      <main className="wrap panel-main ayuda legal">
        <header className="ayuda-encabezado">
          <h1>Aviso de privacidad</h1>
          <p className="panel-lead">Última actualización: {fechaLegible(ACTUALIZADO)}.</p>
        </header>

        <section id="simplificado" className="legal-resumen" aria-labelledby="simplificado-titulo">
          <h2 id="simplificado-titulo">En corto</h2>
          <p>
            {quien} es responsable de tus datos personales. Los usamos para darte el servicio que pides:
            tu cuenta, la ficha de tu restaurante, tus reseñas, tus pedidos por WhatsApp y los avisos que
            activas. No los vendemos ni los usamos para publicidad. Para conocerlos, corregirlos, borrarlos
            u oponerte a su uso, escríbenos a {correo}. Abajo está el aviso completo.
          </p>
        </section>

        <section id="responsable" className="ayuda-grupo" aria-labelledby="responsable-titulo">
          <h2 id="responsable-titulo">1. Quién es responsable de tus datos</h2>
          <p>
            {r.razonSocial ? (
              <>
                <strong>{r.razonSocial}</strong>, que opera {r.nombreComercial}
                {r.rfc ? <> (RFC {r.rfc})</> : null}
              </>
            ) : (
              <strong>{r.nombreComercial}</strong>
            )}
            {r.domicilio ? <>, con domicilio en {r.domicilio},</> : null} es responsable del tratamiento de
            tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de
            los Particulares.
          </p>
          <p>
            Contacto para todo lo relacionado con tus datos: {correo}.
            {r.completo
              ? null
              : " Si necesitas la razón social y el domicilio del responsable para un trámite, pídelos a ese correo."}
          </p>
        </section>

        <section id="datos" className="ayuda-grupo" aria-labelledby="datos-titulo">
          <h2 id="datos-titulo">2. Qué datos recabamos y para qué</h2>
          <p>Solo los que hacen falta para cada cosa que haces en Menú Abierto:</p>
          {datos.map((d) => (
            <article key={d.id} id={`datos-${d.id}`} className="ayuda-pregunta">
              <h3>{d.quien}</h3>
              <ul>
                {d.datos.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
              <p>Para: {d.para}.</p>
            </article>
          ))}
          <p>
            Todas estas son <strong>finalidades necesarias</strong> para darte el servicio. No usamos tus
            datos para fines secundarios como publicidad o perfiles comerciales, y no los vendemos.
          </p>
          <p>
            No te pedimos datos personales sensibles (salud, creencias, origen, vida sexual, datos
            biométricos o financieros). Te pedimos que no los escribas en reseñas, reportes o mensajes.
          </p>
        </section>

        <section id="terceros" className="ayuda-grupo" aria-labelledby="terceros-titulo">
          <h2 id="terceros-titulo">3. Con quién los compartimos</h2>
          <p>
            Nos apoyamos en estos proveedores, que tratan los datos por cuenta nuestra y solo para lo que les
            pedimos:
          </p>
          <ul>
            {encargados.map((e) => (
              <li key={e.nombre}>
                <strong>{e.nombre}</strong>: {e.para}.
              </li>
            ))}
          </ul>
          <p>Y transferimos datos en este caso:</p>
          <ul>
            {transferencias.map((t) => (
              <li key={t.a}>
                <strong>{t.a}</strong> recibe {t.que}, para {t.para}.
              </li>
            ))}
          </ul>
          <p>
            Fuera de eso, solo entregamos datos a una autoridad que los pida conforme a la ley. Algunos de
            estos proveedores guardan datos fuera de México.
          </p>
        </section>

        <section id="cookies" className="ayuda-grupo" aria-labelledby="cookies-titulo">
          <h2 id="cookies-titulo">4. Cookies y tecnologías parecidas</h2>
          <ul>
            <li>
              <strong>Sesión</strong>: si entras a tu cuenta, el proveedor de autenticación guarda cookies
              para mantenerte dentro. Sin ellas no puedes iniciar sesión.
            </li>
            <li>
              <strong>
                <code>{COOKIE_VISITANTE}</code>
              </strong>
              : un identificador anónimo, sin tu nombre ni tu correo, que se pone al abrir una ficha y dura{" "}
              {DIAS_COOKIE} días. Sirve para contar las visitas de cada restaurante y para marcar como
              verificada la reseña de quien escaneó el QR.
            </li>
            <li>
              <strong>Analítica de Vercel</strong>: cuenta páginas vistas sin cookies y sin identificarte.
            </li>
          </ul>
          <p>Puedes borrar o bloquear las cookies desde tu navegador; el sitio sigue funcionando sin sesión.</p>
        </section>

        <section id="conservacion" className="ayuda-grupo" aria-labelledby="conservacion-titulo">
          <h2 id="conservacion-titulo">5. Cuánto tiempo los guardamos</h2>
          <ul>
            {conservacion().map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>

        <section id="arco" className="ayuda-grupo" aria-labelledby="arco-titulo">
          <h2 id="arco-titulo">6. Tus derechos ARCO y cómo ejercerlos</h2>
          <p>
            Tienes derecho a <strong>acceder</strong> a tus datos, <strong>rectificarlos</strong>,{" "}
            <strong>cancelarlos</strong> y <strong>oponerte</strong> a su uso, así como a revocar tu
            consentimiento y a limitar su uso o divulgación.
          </p>
          <p>Para hacerlo, escríbenos a {correo} desde el correo de tu cuenta, con:</p>
          <ul>
            <li>tu nombre y el correo o teléfono con el que usas Menú Abierto;</li>
            <li>qué derecho quieres ejercer y sobre qué datos;</li>
            <li>si lo pide alguien en tu nombre, el documento que lo acredite.</li>
          </ul>
          <p>
            Te respondemos en un máximo de 20 días hábiles y, si procede, lo hacemos efectivo dentro de los 15
            días hábiles siguientes. Si no quedas conforme, puedes acudir a la autoridad de protección de
            datos personales (la Secretaría Anticorrupción y Buen Gobierno).
          </p>
        </section>

        <section id="cambios" className="ayuda-grupo" aria-labelledby="cambios-titulo">
          <h2 id="cambios-titulo">7. Cambios a este aviso</h2>
          <p>
            Si cambia, publicamos la nueva versión en esta página con su fecha. Si el cambio es importante y
            tienes cuenta, también te avisamos.
          </p>
          <p>
            Ver también los <Link href="/terminos">términos y condiciones</Link>.
          </p>
        </section>
      </main>
      <Pie />
    </>
  );
}
