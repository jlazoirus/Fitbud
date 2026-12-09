// REQ-218: acciones de postulantes beta en api/admin.js (solo admin).
// Con fetch simulado: lista con conteos, aceptar crea un código de 90 días del
// plan quarterly y marca beta_invited con nota, y el estado solo acepta valores válidos.
import fs from "node:fs";

async function importHandler(path) {
  const source = fs.readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const url = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
  return (await import(url)).default;
}
const response = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
function capture() {
  return { statusCode: 0, body: null, status(c) { this.statusCode = c; return this; }, json(d) { this.body = d; return this; } };
}
function assert(condition, message) { if (!condition) throw new Error(message); }

process.env.SUPABASE_URL = "https://test.supabase.co";
process.env.SUPABASE_PUBLISHABLE_KEY = "publishable";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
delete process.env.APP_URL;
const handler = await importHandler("api/admin.js");

const ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
let isAdmin = true;
let codeInserts = [];
let patches = [];
let authUsers = [];
let invites = [];
let inviteFails = false;
let entitlements = [];
let overrides = [];
let profilePrefs = {};
let profilePatches = [];
const ana = { id: 7, name: "Ana Pérez", whatsapp: "+51 999 111 222", status: "new", review_notes: null, goal: "Ganar musculo", stage: "consistent" };

global.fetch = async (url, options = {}) => {
  const value = String(url);
  const method = options.method || "GET";
  const body = options.body ? JSON.parse(options.body) : null;
  if (value.endsWith("/auth/v1/user")) return response(200, { id: ADMIN_ID });
  if (value.includes("/rest/v1/profiles?id=eq." + ADMIN_ID)) return response(200, [{ id: ADMIN_ID, is_admin: isAdmin, active: true }]);
  if (value.includes("/rest/v1/beta_recruitment_submissions?select=status&limit=")) {
    return response(200, [{ status: "new" }, { status: "shortlisted" }, { status: "beta_invited" }, { status: "rejected" }]);
  }
  if (value.includes("/rest/v1/beta_recruitment_submissions?select=") && method === "GET") {
    assert(value.includes("status=in.(new,shortlisted"), "Por revisar filtra los estados abiertos: " + value);
    return response(200, [ana]);
  }
  if (value.includes("/rest/v1/beta_recruitment_submissions?id=eq.7") && method === "GET") return response(200, [ana]);
  if (value.includes("/rest/v1/beta_recruitment_submissions?id=eq.") && method === "GET") return response(200, []);
  if (value.includes("/rest/v1/beta_recruitment_submissions?id=eq.7") && method === "PATCH") {
    patches.push(body);
    return response(200, [{ ...ana, ...body }]);
  }
  if (value.includes("/auth/v1/admin/users?page=")) return response(200, { users: authUsers });
  if (value.includes("/auth/v1/invite") && method === "POST") {
    if (inviteFails) return response(429, { msg: "Email rate limit exceeded" });
    invites.push({ url: value, body });
    return response(200, { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", email: body.email });
  }
  if (value.includes("/rest/v1/profiles?on_conflict=id") && method === "POST") return response(200, [body]);
  if (/\/rest\/v1\/profiles\?id=eq\.[0-9a-f-]+&select=prefs$/.test(value) && method === "GET") return response(200, [{ prefs: profilePrefs }]);
  if (/\/rest\/v1\/profiles\?id=eq\.[0-9a-f-]+$/.test(value) && method === "PATCH") { profilePatches.push({ url: value, body }); return response(204, null); }
  if (value.endsWith("/rest/v1/user_entitlements") && method === "POST") { entitlements.push(body); return response(201, [body]); }
  if (value.includes("/rest/v1/coach_quota_overrides?user_id=eq.") && method === "GET") return response(200, []);
  if (value.includes("/rest/v1/coach_quota_overrides?on_conflict=user_id,action") && method === "POST") { overrides.push(body); return response(201, null); }
  if (value.endsWith("/rest/v1/redemption_codes") && method === "POST") {
    assert(options.headers.Authorization === "Bearer service", "El código se crea con service role.");
    codeInserts.push(body);
    return response(201, {});
  }
  throw new Error("Ruta no simulada: " + method + " " + value);
};

async function call(body) {
  const res = capture();
  await handler({ method: "POST", headers: { authorization: "Bearer admin-token" }, body }, res);
  return res;
}

let res = await call({ action: "betaApplicants", filter: "pending" });
assert(res.statusCode === 200 && res.body.applicants.length === 1, "Lista postulantes por revisar.");
assert(JSON.stringify(res.body.counts) === JSON.stringify({ pending: 2, invited: 1, closed: 1 }), "Cuenta por grupo: " + JSON.stringify(res.body.counts));

res = await call({ action: "betaAccept", id: 7 });
assert(res.statusCode === 200, "Aceptar responde 200: " + JSON.stringify(res.body));
const insert = codeInserts[0];
assert(insert && /^FIT-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(insert.code) && insert.plan_id === "quarterly" && insert.duration_days === 90, "Crea un código de 90 días del plan quarterly.");
assert(insert.created_by === ADMIN_ID && Date.parse(insert.valid_until) > Date.now() + 29 * 86400000, "El código queda auditado y activable 30 días.");
assert(patches[0].status === "beta_invited" && patches[0].contacted_at && patches[0].review_notes.includes(insert.code), "Marca beta_invited con nota del código.");
assert(res.body.link === "https://evolvapp.club/app?codigo=" + insert.code, "El enlace canjea el código.");
assert(res.body.message.startsWith("Hola Ana,") && res.body.message.includes("3 meses") && res.body.message.includes(insert.code), "Mensaje personalizado con el código.");
assert(res.body.whatsappUrl.startsWith("https://wa.me/51999111222?text="), "Enlace de WhatsApp al número normalizado.");
assert(!/\b(IA|prompt|tokens?|modelo)\b/i.test(res.body.message), "El mensaje no usa vocabulario interno (REQ-31).");

res = await call({ action: "betaAccept", id: 999 });
assert(res.statusCode === 404, "Postulación inexistente: 404.");
res = await call({ action: "betaAccept", id: "7; drop" });
assert(res.statusCode === 400, "Id inválido: 400.");

res = await call({ action: "betaSetStatus", id: 7, status: "rejected" });
assert(res.statusCode === 200 && patches.at(-1).status === "rejected", "Descartar cambia el estado.");
res = await call({ action: "betaSetStatus", id: 7, status: "beta_invited" });
assert(res.statusCode === 400, "beta_invited solo se pone aceptando (con código).");

// REQ-225: con correo, aceptar invita por correo y da 90 días; sin WhatsApp en el flujo
ana.raw_payload = { email: "ana@correo.test" };
codeInserts = []; patches = [];
res = await call({ action: "betaAccept", id: 7 });
assert(res.statusCode === 200 && res.body.mode === "email" && res.body.email === "ana@correo.test", "Con correo: modo email.");
assert(invites.length === 1 && invites[0].body.email === "ana@correo.test", "Envía la invitación de Supabase al correo.");
assert(!new URL(invites[0].url).searchParams.has("redirect_to") || new URL(invites[0].url).searchParams.get("redirect_to").endsWith("/app/?auth=invite"),
  "La invitación beta no vuelve a /admin: " + invites[0].url);
assert(entitlements.length === 1 && entitlements[0].plan_id === "quarterly" && entitlements[0].status === "courtesy", "Da los 90 días de acceso beta.");
assert(codeInserts.length === 0, "Con correo no hace falta código.");
assert(overrides.length === 1 && overrides[0].length === 8 && overrides[0].every((o) => o.daily_limit === 10000 && o.enabled === true && o.expires_at === entitlements[0].expires_at),
  "REQ-248: aceptar deja el coach sin tope hasta que vence el acceso.");
assert(!res.body.betaError, "Sin errores de acceso ni de cuotas.");
assert(res.body.message.startsWith("Hola Ana,") && res.body.message.includes("ana@correo.test") && /spam/.test(res.body.message)
  && res.body.message.includes("https://evolvapp.club") && /escríbeme/.test(res.body.message), "Con correo: mensaje de bienvenida con correo, enlace y contacto.");
assert(res.body.whatsappUrl === "https://wa.me/51999111222?text=" + encodeURIComponent(res.body.message), "Con correo: WhatsApp con el mensaje listo.");
assert(!/\b(IA|prompt|tokens?|modelo)\b/i.test(res.body.message), "El mensaje de bienvenida no usa vocabulario interno (REQ-31).");
// REQ-251: lo que respondió en la postulación queda en su perfil para el onboarding.
assert(profilePatches.length === 1 && profilePatches[0].url.endsWith("id=eq.dddddddd-dddd-4ddd-8ddd-dddddddddddd"), "Rellena el perfil de la cuenta invitada.");
const seeded = profilePatches[0].body.prefs;
assert(seeded.name === "Ana Pérez" && seeded.goal === "volumen" && seeded.trainingExperience === "intermediate", "Nombre, objetivo y experiencia desde la postulación: " + JSON.stringify(seeded));
assert(!seeded.onboardingCompletedAt, "No marca el onboarding como hecho: lo revisa y completa ella.");
assert(patches[0].status === "beta_invited" && /invitación enviada a ana@correo.test/.test(patches[0].review_notes), "Marca aceptada con nota del correo.");
assert(res.body.applicant.email === "ana@correo.test" && !("raw_payload" in res.body.applicant), "Devuelve el correo sin el raw_payload.");

authUsers = [{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", email: "ana@correo.test" }];
invites = []; entitlements = [];
res = await call({ action: "betaAccept", id: 7 });
assert(res.body.mode === "existing" && invites.length === 0 && entitlements[0].user_id === "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", "Si ya tenía cuenta, solo recibe el acceso.");
assert(/ya tenías cuenta/.test(res.body.message) && !/Te acabo de enviar/.test(res.body.message), "Si ya tenía cuenta, el mensaje no le pide buscar un correo.");

// REQ-251: si ya hizo el onboarding no se toca su perfil; si tenía nombre propio, se respeta.
profilePatches = []; profilePrefs = { name: "Anita", goal: "deficit", onboardingCompletedAt: "2026-10-01T00:00:00Z" };
res = await call({ action: "betaAccept", id: 7 });
assert(res.statusCode === 200 && profilePatches.length === 0, "Con el onboarding hecho no reescribe el perfil.");
profilePatches = []; profilePrefs = { name: "Anita", sessionMinutes: 45 };
res = await call({ action: "betaAccept", id: 7 });
assert(profilePatches.length === 1 && profilePatches[0].body.prefs.name === "Anita" && profilePatches[0].body.prefs.sessionMinutes === 45 && profilePatches[0].body.prefs.goal === "volumen",
  "Conserva lo que ya tenía y completa lo que falta.");
profilePrefs = {};

authUsers = []; inviteFails = true; codeInserts = [];
res = await call({ action: "betaAccept", id: 7 });
assert(res.statusCode === 200 && res.body.mode === "link" && /No se pudo enviar el correo/.test(res.body.emailError) && codeInserts.length === 1, "Si el correo no sale, cae al enlace con código.");
inviteFails = false;

res = await call({ action: "betaApplicants", filter: "pending" });
assert(res.body.applicants[0].email === "ana@correo.test", "La lista muestra el correo.");

isAdmin = false;
res = await call({ action: "betaAccept", id: 7 });
assert(res.statusCode === 403, "Un usuario normal no puede aceptar postulantes.");

console.log("API admin beta: lista, aceptar por correo (o enlace de respaldo) con 90 días, estados y permisos verificados con mocks.");
