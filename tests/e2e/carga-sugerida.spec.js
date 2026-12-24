// REQ-409 (Jonathan): el sistema sugiere por defecto subir peso o alguna
// repetición. Con historial, cada ejercicio muestra y precarga lo que toca hoy;
// sin historial no se inventa un número; en descarga no sube.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, completePrefs, startGuidedSession, completeTimedBlock } from "./helpers.js";

// La sesión de hoy depende del día de la semana (y algunos días no hay fuerza):
// se fija un lunes, que en el plan por defecto abre con press de banca 6-10.
const MONDAY = new Date(2026, 11, 7, 10, 0, 0);

async function boot(page, context, history) {
  await page.clock.setFixedTime(MONDAY);
  // Plan y días de entreno se anclan a ese lunes: por defecto salen de la fecha real.
  await installMocks(context, { prefs: completePrefs({ planStartDate: "2026-12-07", planEndDate: "2027-02-14", trainingDays: [1, 2, 4, 5] }) });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await page.locator("#tabs").getByText("Entreno").click();
  const step = await page.evaluate((sets) => {
    const s = workoutPrescription(current).steps.find((item) => item.type === "strength");
    if (sets) {
      const past = addDays(current, -7);
      S.days[past] = { ...(S.days[past] || {}), workoutExecution: { status: "completed", steps: [{ type: "strength", exerciseSlug: s.exerciseSlug, unit: s.unit, variation: "standard", sets }] } };
      render();
    }
    return { slug: s.exerciseSlug, reps: s.reps };
  }, history);
  return { errors, step, app: page.locator("#app") };
}
const range = (reps) => reps.match(/(\d+)\s*-\s*(\d+)/).slice(1).map(Number);

test("rango completo con 40 kg: hoy sube la carga, precargada y editable", async ({ page, context }) => {
  // Press de banca, rango 6-10: 3 series de 10 con 40 kg.
  const { errors, step, app } = await boot(page, context, [{ done: true, reps: 10, load: "40" }, { done: true, reps: 10, load: "40" }, { done: true, reps: 10, load: "40" }]);
  expect(step.slug).toBe("bench-press");
  const [min] = range(step.reps);
  // En la vista previa, junto a la última vez.
  const row = app.locator(`.wk-ex[data-exercise="${step.slug}"]`);
  await expect(row.locator(".plan-today")).toHaveText(`Hoy: 42,5 kg × ${min}`);
  await expect(row.locator(".plan-last")).toContainText("La última vez: 3 × 10 · 40 kg");
  // En el reproductor: «Hoy» con su motivo y la serie ya escrita.
  await startGuidedSession(page);
  await completeTimedBlock(page);
  await expect(app.locator(".perf-today b")).toHaveText(`42,5 kg × ${min}`);
  await expect(app.locator(".perf-today")).toContainText("Completaste todas las series: sube a 42,5 kg");
  await expect(app.locator(".last-perf")).toContainText("Última vez");
  await expect(app.locator("#set_load")).toHaveValue("42,5");
  await expect(app.locator("#set_reps")).toHaveValue(String(min));
  // Editable: lo que escribe el usuario manda.
  await app.locator("#set_load").fill("45");
  await page.getByRole("button", { name: "Registrar serie", exact: true }).click();
  const first = await page.evaluate(() => normalizedWorkoutExecution(current).steps.find((s) => s.type === "strength").sets[0]);
  expect([first.done, first.load, first.reps]).toEqual([true, "45", min]);
  // La sugerencia no se guarda en el plan: solo lo registrado.
  expect(await page.evaluate(() => JSON.stringify(workoutPrescription(current)).includes("42,5"))).toBe(false);
  expect(errors).toEqual([]);
});

test("sin historial no hay número; en descarga no sube", async ({ page, context }) => {
  const { errors, step, app } = await boot(page, context, null);
  await expect(app.locator(".plan-today")).toHaveCount(0);
  await startGuidedSession(page);
  await completeTimedBlock(page);
  await expect(app.locator(".perf-today")).toHaveCount(0);
  await expect(app.locator("#set_load")).toHaveValue("");
  await page.evaluate(() => { delete dayState(current).workoutExecution; commitDay(current); render(); });

  // Semana de descarga: misma carga aunque se completara el rango.
  const [, max] = range(step.reps);
  await page.evaluate(({ slug, max }) => {
    const past = addDays(current, -7);
    S.days[past] = { ...(S.days[past] || {}), workoutExecution: { status: "completed", steps: [{ type: "strength", exerciseSlug: slug, unit: "reps", variation: "standard", sets: [1, 2, 3].map(() => ({ done: true, reps: max, load: "40" })) }] } };
    window.workoutPlayerContext = () => ({ week: 6, durationWeeks: 10, sessionMinutes: 60 });
    render();
  }, { slug: step.slug, max });
  const row = app.locator(`.wk-ex[data-exercise="${step.slug}"]`);
  await expect(row.locator(".plan-today")).toHaveText(`Hoy: 40 kg × ${max}`);
  expect(await page.evaluate((slug) => progressionForStep(current, workoutPrescription(current).steps.find((s) => s.exerciseSlug === slug)).message, step.slug)).toBe("Semana de descarga: misma carga, sin subir");
  expect(errors).toEqual([]);
});
