import Pie from "../pie";

// El panel lleva el mismo pie que las páginas públicas: el aviso de
// privacidad y los términos tienen que estar a un clic también para el dueño
// que ya entró (criterio 10 del tablero, #81). Va en el layout y no página por
// página para que una pantalla nueva del panel no se quede sin él. Al imprimir
// el QR no sale: `.footer` ya se oculta en `@media print`.
export default function PanelLayout({ children }) {
  return (
    <>
      {children}
      <Pie />
    </>
  );
}
