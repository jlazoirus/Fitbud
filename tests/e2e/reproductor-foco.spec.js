// REQ-417: el reproductor muestra una serie a la vez. La serie en curso trae
// carga y repeticiones precargadas y un solo «Registrar serie»; el descanso dice
// qué sigue y permite editar la serie anterior.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, collectConsoleErrors, startGuidedSession } from "./helpers.js";

async function openFirstStrengthStep(page, context) {
  const errors = collectConsoleErrors(page);
  await installMocks(context);
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  await gotoApp(page);
  await page.locator("#tabs").getByText("Entreno").click();
  // La semana pasada: 8 × 40 kg y 7 × 42.5 kg en el primer ejercicio.
  await page.evaluate(() => {
    const step = workoutPrescription(current).steps.find((item) => item.type === "strength");
    const past = addDays(current, -7);
    S.days[past] = { ...(S.days[past] || {}), workoutExecution: { status: "completed", steps: [{
      type: "strength", exerciseSlug: step.exerciseSlug, unit: step.unit,
      sets: [{ done: true, reps: 8, load: "40", rpe: 8 }, { done: true, reps: 7, load: "42.5", rpe: 9 }],
    }] } };
    render();
  });
  await startGuidedSession(page);
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  return errors;
}

for (const width of [320, 390]) test(`REQ-417: una serie a la vez con lo de la última vez y un solo registro (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 844 });
  const errors = await openFirstStrengthStep(page, context);
  const app = page.locator("#app");
  const current = app.locator(".set-row.current");

  // Solo la serie en curso es grande y tiene su botón; las otras van en una línea.
  await expect(current).toHaveCount(1);
  await expect(current.locator(".set-title")).toHaveText("Serie 1 de 3");
  await expect(current.getByLabel("Carga o asistencia, serie 1")).toHaveValue("40");
  await expect(current.getByLabel("Repeticiones, serie 1")).toHaveValue("8");
  await expect(current.getByLabel("Esfuerzo del 1 al 10, serie 1")).toBeHidden();
  await expect(app.locator(".set-register")).toHaveCount(1);
  await expect(app.locator(".set-row.upcoming").first()).toContainText("42.5 kg × 7 reps");
  await expect(app.locator(".set-row.upcoming .set-fields")).toHaveCount(2);
  await expect(app.locator(".set-row.upcoming .set-fields").first()).toBeHidden();
  // La dosis va en una línea de chips y «Siguiente ejercicio» espera a las series.
  await expect(app.locator(".player-dose .dose-chip")).toHaveCount(5);
  await expect(app.getByRole("button", { name: "Siguiente ejercicio", exact: true })).not.toHaveClass(/btn-accent/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const register = current.getByRole("button", { name: "Serie 1: Registrar serie" });
  expect((await register.boundingBox()).height).toBeGreaterThanOrEqual(48);

  // Registrar: un toque guarda lo precargado y abre el descanso con lo que sigue.
  await register.click();
  const set = await page.evaluate(() => normalizedWorkoutExecution(current).steps.find((s) => s.type === "strength").sets[0]);
  expect([set.done, set.reps, set.load]).toEqual([true, 8, "40"]);
  const rest = app.locator(".player-rest");
  await expect(rest).toContainText("Descanso");
  await expect(rest.locator(".rest-next")).toContainText("Serie 2 de 3 · 42.5 kg × 7 reps");
  await expect(rest.locator(".rest-last")).toHaveText("Registraste la serie 1: 40 kg × 8 reps");
  await expect(app.locator(".set-row.done")).toContainText("40 kg × 8 reps");
  await expect(app.locator(".set-row.current .set-title")).toHaveText("Serie 2 de 3");

  // «Editar la serie anterior» la devuelve a la serie en curso y quita el descanso.
  await rest.getByRole("button", { name: "Editar la serie anterior" }).click();
  await expect(app.locator(".player-rest")).toHaveCount(0);
  await expect(app.locator(".set-row.current .set-title")).toHaveText("Serie 1 de 3");
  await app.getByLabel("Repeticiones, serie 1").fill("9");
  await app.getByLabel("Repeticiones, serie 1").blur();
  await app.locator(".set-register").click();
  expect(await page.evaluate(() => normalizedWorkoutExecution(current).steps.find((s) => s.type === "strength").sets[0].reps)).toBe(9);

  // Con todas las series hechas, «Siguiente ejercicio» pasa a ser la acción principal.
  await page.getByRole("button", { name: "Omitir", exact: true }).click();
  while (await app.locator(".set-register").count()) {
    await app.locator(".set-register").click();
    const skip = page.getByRole("button", { name: "Omitir", exact: true });
    if (await skip.isVisible().catch(() => false)) await skip.click();
  }
  await expect(app.locator(".set-row.current")).toHaveCount(0);
  await expect(app.getByRole("button", { name: "Siguiente ejercicio", exact: true })).toHaveClass(/btn-accent/);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});
