import { autorizado, cifras } from "../../../lib/cifras";
import { reportarError } from "../../../lib/errores";
import { supabaseServicio } from "../../../lib/supabase";

// Los totales del directorio, para el tablero de operadores de SoltecCPU. Lo
// llama su servidor con el secreto; sin `CIFRAS_SECRET`, la ruta está cerrada.
//
// Usa la llave de servicio porque la lista de espera y los eventos no los lee
// nadie con la publicable, y por eso solo contesta conteos (`lib/cifras.js`).
export const dynamic = "force-dynamic";

const SIN_GUARDAR = { "Cache-Control": "no-store" };

export async function GET(request) {
  if (!autorizado(request.headers.get("authorization"), process.env.CIFRAS_SECRET)) {
    return new Response(null, { status: 401, headers: SIN_GUARDAR });
  }
  try {
    return Response.json({ ok: true, cifras: await cifras(supabaseServicio()) }, { headers: SIN_GUARDAR });
  } catch (error) {
    await reportarError(error, { ruta: "/api/cifras", metodo: "GET" });
    return Response.json({ ok: false }, { status: 503, headers: SIN_GUARDAR });
  }
}
