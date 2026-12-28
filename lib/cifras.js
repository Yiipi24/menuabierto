import { timingSafeEqual } from "node:crypto";

// Los totales del directorio para el tablero de operadores de SoltecCPU
// (`/api/cifras`). Son conteos: de aquí no sale un nombre, un correo ni una
// fila, y quien los pide no recibe ninguna llave de esta base.

export const DIAS_DE_VISITAS = 30;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

// Con menos que esto el secreto se adivina. Uno corto cuenta como si no
// hubiera ninguno: la ruta queda cerrada en vez de mal cerrada.
export const LARGO_MINIMO = 32;

// Si la petición trae el secreto. La comparación tarda lo mismo acierte o no,
// para que el tiempo de respuesta no lo vaya revelando letra por letra.
export function autorizado(cabecera, variable) {
  // Al pegarla en Vercel se cuela un espacio o un salto de línea al final.
  const secreto = String(variable ?? "").trim();
  if (secreto.length < LARGO_MINIMO) return false;
  const dado = Buffer.from(String(cabecera ?? ""));
  const esperado = Buffer.from(`Bearer ${secreto}`);
  return dado.length === esperado.length && timingSafeEqual(dado, esperado);
}

// El conteo lo hace la base. Uno que no llegó es un fallo, no un cero.
async function contar(consulta) {
  const { count, error } = await consulta;
  if (error) throw new Error(error.message || "La base no contestó un conteo.");
  if (!Number.isInteger(count)) throw new Error("La base no devolvió un conteo.");
  return count;
}

/**
 * Los totales de hoy. Todos o ninguno: si uno falla, falla la llamada, para
 * que nadie lea un cero donde no se pudo contar.
 *
 * - `lista_de_espera`: dueños de restaurante en la lista, sin los comensales.
 * - `publicadas`: fichas publicadas, también las sembradas del DENUE.
 * - `con_dueno`: de esas, las que alguien controla.
 * - `reclamadas`: reclamos aprobados. Una ficha que dio de alta su dueño nace
 *   con dueño y no se reclamó: cuenta en `con_dueno` y aquí no.
 * - `de_paga`: fichas con un plan de paga vigente. El plan solo lo mueve el
 *   cobro y vence solo, así que cubre la suscripción mensual y el pago por
 *   adelantado sin contar dos veces a quien tuvo los dos.
 * - `visitas`: vistas de los últimos 30 días, contadas como en el panel. Un
 *   navegador cuenta una vez por hora en cada ficha, y otra en la página de
 *   cada carta suya (el índice `restaurant_events_sin_repetir`). Los robots no
 *   se apartan: `/api/eventos` no los distingue.
 */
export async function cifras(supabase, ahora = new Date()) {
  const total = (tabla) => supabase.from(tabla).select("id", { count: "exact", head: true });
  const publicadas = () => total("restaurants").eq("status", "publicado");
  const desde = new Date(ahora.getTime() - DIAS_DE_VISITAS * MS_POR_DIA).toISOString();

  const [lista_de_espera, todas, con_dueno, reclamadas, de_paga, visitas] = await Promise.all([
    contar(total("waitlist").eq("role", "restaurante")),
    contar(publicadas()),
    contar(publicadas().not("owner_id", "is", null)),
    contar(total("restaurant_claims").eq("status", "aprobada")),
    contar(total("restaurants").neq("plan", "basico").gt("premium_until", ahora.toISOString())),
    contar(total("restaurant_events").eq("event", "restaurant_view").gte("created_at", desde)),
  ]);
  return { lista_de_espera, publicadas: todas, con_dueno, reclamadas, de_paga, visitas };
}
