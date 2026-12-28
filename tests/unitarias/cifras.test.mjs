// Los totales que Menú Abierto le contesta a SoltecCPU. El cliente de Supabase
// es el de verdad con un fetch de mentira: lo que se comprueba es la consulta
// que sale por la red, no una copia de ella.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { autorizado, cifras } from "../../lib/cifras.js";

const SECRETO = "s".repeat(40);
const AHORA = new Date("2026-12-28T12:00:00Z");

function base(contestar) {
  const pedidas = [];
  const supabase = createClient("https://base.test", "llave", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (url, { method }) => {
        const { pathname, searchParams } = new URL(url);
        const pedida = `${method} ${pathname.replace("/rest/v1/", "")} ${[...searchParams].map((p) => p.join("=")).join(" ")}`;
        pedidas.push(pedida);
        return contestar(pedida);
      },
    },
  });
  return { supabase, pedidas };
}
const con = (n) => new Response(null, { status: 200, headers: { "content-range": `*/${n}` } });

test("solo entra quien trae el secreto completo", () => {
  assert.equal(autorizado(`Bearer ${SECRETO}`, SECRETO), true);
  assert.equal(autorizado(`Bearer ${SECRETO}`, `${SECRETO}\n`), true);
  for (const mala of [null, undefined, "", "Bearer ", SECRETO, `bearer ${SECRETO}`, `Bearer ${SECRETO}x`, `Bearer ${SECRETO.slice(1)}`, `Bearer ${"t".repeat(40)}`]) {
    assert.equal(autorizado(mala, SECRETO), false, String(mala));
  }
});

test("sin secreto, o con uno corto, la ruta está cerrada para todos", () => {
  for (const secreto of [undefined, "", "corto", "s".repeat(31), " ".repeat(40)]) {
    for (const cabecera of [null, "Bearer ", "Bearer undefined", `Bearer ${secreto}`]) {
      assert.equal(autorizado(cabecera, secreto), false, `${secreto} / ${cabecera}`);
    }
  }
});

test("cada cifra es un conteo de la base, y ninguna consulta pide filas", async () => {
  const numeros = {
    "HEAD waitlist select=id role=eq.restaurante": 12,
    "HEAD restaurants select=id status=eq.publicado": 5,
    "HEAD restaurants select=id status=eq.publicado owner_id=not.is.null": 2,
    "HEAD restaurant_claims select=id status=eq.aprobada": 1,
    "HEAD restaurants select=id plan=neq.basico premium_until=gt.2026-12-28T12:00:00.000Z": 0,
    "HEAD restaurant_events select=id event=eq.restaurant_view created_at=gte.2026-11-28T12:00:00.000Z": 1295,
  };
  const { supabase, pedidas } = base((pedida) => con(numeros[pedida] ?? 999999));
  assert.deepEqual(await cifras(supabase, AHORA), {
    lista_de_espera: 12, publicadas: 5, con_dueno: 2, reclamadas: 1, de_paga: 0, visitas: 1295,
  });
  assert.deepEqual(pedidas.sort(), Object.keys(numeros).sort());
});

test("si un conteo falla, falla todo: nadie lee un cero que no se contó", async () => {
  const rota = base((pedida) => (pedida.includes("waitlist") ? new Response(null, { status: 500 }) : con(3)));
  await assert.rejects(cifras(rota.supabase, AHORA));
  const sinConteo = base((pedida) => (pedida.includes("claims") ? new Response(null, { status: 200 }) : con(3)));
  await assert.rejects(cifras(sinConteo.supabase, AHORA), /conteo/);
});
