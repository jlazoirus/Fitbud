// REQ-408 (Jonathan): en el gimnasio la rutina no cambia semana a semana. La
// semana 1 define los ejercicios de cada sesión de fuerza; las semanas 2 a N los
// repiten en el mismo orden con la dosis de su fase. Una sola consulta al coach.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, collectConsoleErrors } from "./helpers.js";

// Semana válida a partir del propio pedido: en fuerza, los ejercicios permitidos
// en un orden propio (invertido para el plan; directo para «Otro entreno»).
function weekFromPrompt(text, pick) {
  const context = JSON.parse(text.split("Contexto estructurado: ")[1]);
  return {
    week: context.week, phase: context.phase, reason: "Semana de prueba",
    sessions: context.expected_sessions.map((s) => ({
      date: s.date, weekday: s.weekday, location: s.location, role: s.role, type: s.type,
      name: `Rutina ${s.role}`, objective: "Fuerza", duration_minutes: Math.min(60, context.session_minutes || 60), intensity: "RPE 6",
      exercises: pick(s.allowed_exercise_ids).map((id) => ({ exercise_id: id, sets: 3, reps: "8-10", rest_seconds: 90, target_rpe: 6, target_rir: 3, tempo: "3-1-1" })),
      blocks: [],
    })),
  };
}
const reversed = (ids) => [...ids].reverse().slice(0, 3);
const direct = (ids) => ids.slice(0, 3);

async function boot(page, context) {
  const mocks = await installMocks(context);
  const coach = [];
  await context.route("**/api/claude", async (route) => {
    const payload = JSON.parse(route.request().postData() || "{}");
    const text = String(payload.userText || "");
    if (!text.includes("Prepara SOLO la semana")) return route.fallback();
    const action = payload.quota && payload.quota.action;
    coach.push(action);
    const week = weekFromPrompt(text, action === "training_replacement" ? direct : reversed);
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: JSON.stringify(week) }) });
  });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await page.evaluate(() => openTrainingPlanGenerator());
  await expect(page.locator("#trainingPlanOut").getByRole("button", { name: "Activar plan" })).toBeVisible({ timeout: 20_000 });
  return { ...mocks, coach, errors };
}
const routine = (page) => page.evaluate(() => {
  const out = {};
  window._trainingDraft.plan.weeks.forEach((week) => week.sessions.filter((s) => s.type === "strength").forEach((s) => {
    (out[s.role] ||= []).push({ week: week.week, phase: week.phase, ids: s.exercises.map((e) => e.exerciseId).join("|"), sets: s.exercises.map((e) => e.sets) });
  }));
  return out;
});

test("cada sesión de fuerza repite ejercicios y orden todo el plan; una consulta al coach", async ({ page, context }) => {
  const { coach, errors } = await boot(page, context);
  expect(coach).toEqual(["training_plan"]);
  const byRole = await routine(page);
  const roles = Object.keys(byRole);
  expect(roles.length).toBeGreaterThan(0);
  const allowed = await page.evaluate(() => Object.fromEntries(window._trainingDraft.expectedWeeks[0].sessions.filter((s) => s.type === "strength").map((s) => [s.role, s.allowedExerciseIds])));
  for (const role of roles) {
    const sessions = byRole[role];
    expect(sessions.length).toBeGreaterThan(1);
    // Lo que eligió la semana 1 (en su orden) vale para todas las semanas.
    expect(new Set(sessions.map((s) => s.ids))).toEqual(new Set([[...allowed[role]].reverse().slice(0, 3).join("|")]));
    // La descarga baja series con los mismos ejercicios.
    const deload = sessions.find((s) => s.phase === "deload");
    const fuller = sessions.find((s) => s.phase === "progression" || s.phase === "build");
    if (deload && fuller) expect(Math.max(...deload.sets)).toBeLessThan(Math.max(...fuller.sets));
  }
  const out = page.locator("#trainingPlanOut");
  const weeks = await page.evaluate(() => window._trainingDraft.plan.weeks.length);
  await expect(out).toContainText(`Tu rutina se mantiene las ${weeks} semanas. Cambian las series, las repeticiones y la carga.`);
  await expect(out.getByRole("button", { name: "Preparar otra semana 1" })).toBeVisible();
  await expect(out.getByRole("button", { name: "Preparar otra semana 2" })).toHaveCount(0);
  await expect(out).not.toContainText("Se usó la alternativa validada");
  expect(errors).toEqual([]);
});

test("«Otro entreno» en fuerza la cambia en todas las semanas y el plan sigue validando", async ({ page, context }) => {
  const { coach, errors } = await boot(page, context);
  const before = await routine(page);
  const role = Object.keys(before)[0];
  const date = await page.evaluate((r) => window._trainingDraft.plan.weeks[2].sessions.find((s) => s.role === r).date, role);
  await page.evaluate((d) => regenerateTrainingDraftSession(d), date);
  await expect.poll(() => coach.length).toBe(2);
  await expect.poll(async () => new Set((await routine(page))[role].map((s) => s.ids)).size).toBe(1);
  const after = await routine(page);
  expect(after[role][0].ids).not.toBe(before[role][0].ids);
  await expect(page.locator(".toast")).toContainText("Cambia en todas las semanas");
  // Las demás sesiones de fuerza no cambian.
  for (const other of Object.keys(before).filter((r) => r !== role)) expect(after[other]).toEqual(before[other]);
  // El borrador se guardó otra vez (persistTrainingDraft exige que valide) y sigue listo para activar.
  expect(await page.evaluate(() => FITBUD_TRAINING_PLAN.validatePlan(window._trainingDraft.plan, { durationWeeks: window._trainingDraft.plan.weeks.length }).ok)).toBe(true);
  await expect(page.locator("#trainingPlanOut").getByRole("button", { name: "Activar plan" })).toBeVisible();
  expect(errors).toEqual([]);
});
