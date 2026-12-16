import Link from "next/link";
import Nav from "../nav";
import Pie from "../pie";
import { ACTUALIZADO, apartadosDeTerminos, fechaLegible, nombreDelResponsable, responsable } from "../../lib/legal";

export const metadata = {
  title: "Términos y condiciones — Menú Abierto",
  description:
    "Las reglas para usar Menú Abierto: cuentas, fichas de restaurantes, reseñas, pedidos por WhatsApp, planes y cobros.",
  alternates: { canonical: "/terminos" },
};

// Los términos y condiciones (#81, criterio 10 del tablero #83). El texto sale
// de `lib/legal.js`; aquí solo se pinta.

// "/planes" dentro de un párrafo se vuelve un enlace; el resto es texto.
function Parrafo({ texto }) {
  const partes = texto.split(/(\/planes)/);
  return (
    <p>
      {partes.map((p, i) =>
        p === "/planes" ? (
          <Link key={i} href="/planes">
            /planes
          </Link>
        ) : (
          p
        ),
      )}
    </p>
  );
}

export default function Terminos() {
  const r = responsable();
  const apartados = apartadosDeTerminos(r);

  return (
    <>
      <Nav />
      <main className="wrap panel-main ayuda legal">
        <header className="ayuda-encabezado">
          <h1>Términos y condiciones</h1>
          <p className="panel-lead">Última actualización: {fechaLegible(ACTUALIZADO)}.</p>
          <p>
            Estos términos son el acuerdo entre tú y {nombreDelResponsable(r)} para usar menuabierto.com.
            Al crear una cuenta o publicar un restaurante los aceptas. El tratamiento de tus datos se explica
            en el <Link href="/privacidad">aviso de privacidad</Link>.
          </p>
          <nav className="ayuda-indice" aria-label="Apartados">
            {apartados.map((a) => (
              <a key={a.id} href={`#${a.id}`}>
                {a.titulo}
              </a>
            ))}
          </nav>
        </header>

        {apartados.map((a, i) => (
          <section key={a.id} id={a.id} className="ayuda-grupo" aria-labelledby={`${a.id}-titulo`}>
            <h2 id={`${a.id}-titulo`}>
              {i + 1}. {a.titulo}
            </h2>
            {a.parrafos.map((p) => (
              <Parrafo key={p} texto={p} />
            ))}
          </section>
        ))}

        <section id="contacto" className="ayuda-grupo" aria-labelledby="contacto-titulo">
          <h2 id="contacto-titulo">Contacto</h2>
          <p>
            Dudas sobre estos términos: <a href={`mailto:${r.correo}`}>{r.correo}</a>. También puedes ver la{" "}
            <Link href="/ayuda">ayuda y preguntas frecuentes</Link>.
          </p>
        </section>
      </main>
      <Pie />
    </>
  );
}
