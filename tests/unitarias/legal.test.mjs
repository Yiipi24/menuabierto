import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACTUALIZADO,
  apartadosDeTerminos,
  conservacion,
  datosQueRecabamos,
  fechaLegible,
  nombreDelResponsable,
  responsable,
  terceros,
} from "../../lib/legal.js";
import { CORREO_DE_SOPORTE } from "../../lib/soporte.js";
import { COOKIE_VISITANTE, DIAS_COOKIE } from "../../lib/eventos.js";

test("sin variables, el responsable es el nombre comercial y el correo, sin datos inventados", () => {
  const r = responsable({});
  assert.equal(r.nombreComercial, "Menú Abierto");
  assert.equal(r.razonSocial, null);
  assert.equal(r.domicilio, null);
  assert.equal(r.rfc, null);
  assert.equal(r.correo, CORREO_DE_SOPORTE);
  assert.equal(r.completo, false);
  assert.equal(nombreDelResponsable(r), "Menú Abierto");
});

test("con las variables, el responsable queda completo y se nombra con su razón social", () => {
  const r = responsable({
    LEGAL_RAZON_SOCIAL: "  Ejemplo Comercial, S.A. de C.V. ",
    LEGAL_DOMICILIO: "Calle 1, Monterrey, N.L.",
    LEGAL_RFC: "ECO010101AAA",
  });
  assert.equal(r.razonSocial, "Ejemplo Comercial, S.A. de C.V.");
  assert.equal(r.completo, true);
  assert.equal(nombreDelResponsable(r), "Ejemplo Comercial, S.A. de C.V., que opera Menú Abierto");
});

test("la ciudad de los tribunales solo sale en los términos si está puesta", () => {
  const ley = (r) => apartadosDeTerminos(r).find((a) => a.id === "ley").parrafos;
  assert.equal(responsable({}).ciudadTribunales, null);
  assert.equal(ley(responsable({})).length, 1);
  const conCiudad = ley(responsable({ LEGAL_CIUDAD_TRIBUNALES: " Monterrey, Nuevo León " }));
  assert.equal(conCiudad.length, 2);
  assert.match(conCiudad[1], /tribunales competentes de Monterrey, Nuevo León\.$/);
});

test("una variable vacía cuenta como ausente", () => {
  const r = responsable({ LEGAL_RAZON_SOCIAL: "   ", LEGAL_DOMICILIO: "" });
  assert.equal(r.razonSocial, null);
  assert.equal(r.completo, false);
});

test("la fecha de actualización se lee en español", () => {
  assert.equal(fechaLegible("2026-12-14"), "14 de diciembre de 2026");
  assert.match(fechaLegible(ACTUALIZADO), /^\d{1,2} de [a-z]+ de \d{4}$/);
});

test("el aviso cita la cookie del visitante y sus días tal como los usa el código", () => {
  const texto = JSON.stringify(datosQueRecabamos()) + JSON.stringify(conservacion());
  assert.ok(texto.includes(COOKIE_VISITANTE));
  assert.ok(texto.includes(`${DIAS_COOKIE} días`));
});

test("el inventario cubre cada lugar donde se recaban datos", () => {
  const ids = datosQueRecabamos().map((d) => d.id);
  for (const id of ["cuenta", "restaurante", "pedidos", "resenas", "visita", "avisos", "pagos", "contacto"]) {
    assert.ok(ids.includes(id), `falta ${id}`);
  }
  for (const d of datosQueRecabamos()) {
    assert.ok(d.datos.length > 0 && d.para.length > 0, d.id);
  }
});

test("los terceros nombran a cada proveedor que recibe datos y al restaurante del pedido", () => {
  const { encargados, transferencias } = terceros();
  const nombres = encargados.map((e) => e.nombre).join(" ");
  for (const p of ["Supabase", "Vercel", "Meta", "Mercado Pago", "Anthropic"]) {
    assert.ok(nombres.includes(p), `falta ${p}`);
  }
  assert.ok(transferencias.some((t) => /restaurante/i.test(t.a)));
});

test("los términos explican los cobros recurrentes y cómo cancelar", () => {
  const planes = apartadosDeTerminos().find((a) => a.id === "planes");
  const texto = planes.parrafos.join(" ");
  assert.match(texto, /cada mes/);
  assert.match(texto, /cancelas en cualquier momento/i);
  assert.match(texto, /IVA/);
  assert.match(texto, /CFDI/);
});

test("los apartados de los términos tienen ids únicos", () => {
  const ids = apartadosDeTerminos().map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
});
