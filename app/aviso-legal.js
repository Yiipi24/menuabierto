import Link from "next/link";

// La línea que va junto a cada botón que manda datos personales: quien los da
// tiene que poder leer el aviso de privacidad antes, y no después (#81). Va
// en un solo lugar para que el texto no se escriba distinto en cada
// formulario. Sin estado: sirve igual dentro de un componente de cliente.
export default function AvisoLegal({ accion = "Al continuar", conTerminos = true }) {
  return (
    <p className="aviso-legal">
      {accion} {conTerminos ? "aceptas los " : "aceptas el "}
      {conTerminos ? (
        <>
          <Link href="/terminos">términos y condiciones</Link> y el{" "}
        </>
      ) : null}
      <Link href="/privacidad">aviso de privacidad</Link>.
    </p>
  );
}
