// REQ-418 (Jonathan, demo de CEO App): antes de empezar, el entreno se ve en
// bloques numerados con miniatura, dosis y «La última vez» por ejercicio;
// «Iniciar entreno» es la única acción destacada y queda fija abajo. Cambiar,
// editar, adaptar, registrar otra actividad y personalizar están en «···».
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, completePrefs, workoutMore } from "./helpers.js";

const ARCHIVE = "/Users/jonathan/.fitbros/qa-archive/req-418";

async function boot(page, context, opts) {
  await installMocks(context, opts);
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await page.locator("#tabs").getByText("Entreno").click();
  return errors;
}

test("bloques numerados con miniatura, dosis y la última vez; tocar abre la técnica", async ({ page, context }) => {
  const errors = await boot(page, context);
  const app = page.locator("#app");
  // La semana pasada hizo el primer ejercicio de hoy.
  const plan = await page.evaluate(() => {
    const steps = workoutPrescription(current).steps;
    const first = steps.find((s) => s.type === "strength");
    const past = addDays(current, -7);
    S.days[past] = { ...(S.days[past] || {}), workoutExecution: { status: "completed", steps: [{ type: "strength", exerciseSlug: first.exerciseSlug, unit: first.unit,
      sets: [{ done: true, reps: 8, load: "40" }, { done: true, reps: 8, load: "40" }] }] } };
    render();
    return { slugs: steps.filter((s) => s.type === "strength").map((s) => s.exerciseSlug), names: steps.filter((s) => s.type === "strength").map((s) => exerciseBySlug(s.exerciseSlug, true).name), doses: steps.filter((s) => s.type === "strength").map((s) => `${s.prescribedSets} × ${s.reps}`) };
  });

  const blocks = app.locator(".wk-blocks > .wk-block");
  await expect(blocks).toHaveCount(3);
  await expect(blocks.locator(".wk-block-h .plan-n")).toHaveText(["1", "2", "3"]);
  await expect(blocks.locator(".wk-block-h > b")).toHaveText(["Calentamiento", "Bloque principal", "Vuelta a la calma"]);
  await expect(blocks.nth(0)).toContainText("opcional");
  await expect(blocks.nth(1).locator(".wk-block-meta")).toHaveText(`${plan.slugs.length} ejercicios`);

  const rows = app.locator(".wk-ex");
  expect(await rows.evaluateAll((els) => els.map((el) => el.dataset.exercise))).toEqual(plan.slugs);
  await expect(rows.locator(".plan-main > b")).toHaveText(plan.names);
  for (let i = 0; i < plan.doses.length; i++) await expect(rows.nth(i).locator(".plan-dose")).toContainText(plan.doses[i]);
  await expect(rows.locator(".wk-ex-thumb")).toHaveCount(plan.slugs.length);
  expect(await rows.locator(".wk-ex-thumb img").count()).toBeGreaterThan(0);
  await expect(rows.nth(0).locator(".plan-last")).toHaveText("La última vez: 2 × 8 · 40 kg");
  await expect(rows.nth(1).locator(".plan-last")).toHaveCount(0);

  // La vista previa grande de ejercicios ya no compite: la técnica se abre desde la fila.
  await expect(app).not.toContainText("Vista previa de ejercicios");
  await rows.nth(1).locator("button.wk-ex-btn").click();
  const overlay = page.locator("#overlay");
  await expect(overlay.locator("h3")).toHaveText(plan.names[1]);
  await expect(overlay.locator(".exercise-steps li").first()).toBeVisible();
  await page.evaluate(() => closeModal());
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("una acción destacada fija abajo y lo secundario a dos toques en «···»", async ({ page, context }) => {
  const errors = await boot(page, context);
  const app = page.locator("#app");
  const start = app.getByRole("button", { name: "Iniciar entreno", exact: true });

  // Una sola acción lima, fija sobre la barra de pestañas y con las señales para detenerse.
  await expect(app.locator(".btn-accent:visible")).toHaveCount(1);
  await expect(start).toBeVisible();
  expect(await start.evaluate((el) => getComputedStyle(el.closest(".wk-start-bar")).position)).toBe("fixed");
  await expect(app.locator(".wk-start-bar .wk-safety-line")).toContainText("Detente si notas dolor");
  // Sigue a la vista al bajar y no tapa el final de la página.
  const layout = await page.evaluate(() => {
    const scroller = document.querySelector("#app");
    scroller.scrollTop = scroller.scrollHeight;
    const bar = document.querySelector(".wk-start-bar").getBoundingClientRect();
    const tabs = document.querySelector("#tabs").getBoundingClientRect();
    const content = [...scroller.children].filter((el) => !el.matches(".wk-start-bar,.wk-start-space")).pop().getBoundingClientRect();
    return { barBottom: bar.bottom, tabsTop: tabs.top, contentBottom: content.bottom, barTop: bar.top };
  });
  expect(layout.barBottom).toBeLessThanOrEqual(layout.tabsTop);
  expect(layout.contentBottom).toBeLessThanOrEqual(layout.barTop + 1);

  // Sin botones sueltos de cambiar, editar o adaptar, ni bloque vacío de actividad.
  for (const name of ["Cambiar entrenamiento", "Editar ejercicios", "Solo 20 min", "En casa", "Me perdí el entreno", "Personalizar"]) {
    await expect(app.getByRole("button", { name, exact: true })).toHaveCount(0);
  }
  await expect(app).not.toContainText("Actividad registrada");
  await expect(app.locator(".wk-hint")).toHaveCount(0);

  // «···» agrupa lo secundario.
  await workoutMore(page);
  const sheet = page.locator("#overlay");
  await expect(sheet.locator(".wk-more-h")).toHaveText(["Este entreno", "Adaptar hoy", "Tu plan"]);
  for (const name of ["Cambiar entrenamiento", "Editar ejercicios", "Solo 20 min", "En casa", "Registrar otra actividad", "Me perdí el entreno", "Personalizar el plan", "Cuéntame cómo entrenas"]) {
    await expect(sheet.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(sheet.getByRole("button", { name: "Solo 20 min", exact: true })).toHaveAccessibleDescription("Una versión corta");
  // Segundo toque: la opción abre lo suyo.
  await sheet.getByRole("button", { name: "Cambiar entrenamiento", exact: true }).click();
  await expect(sheet.locator("h3")).toHaveText("Cambiar entrenamiento");
  await page.evaluate(() => closeModal());
  await workoutMore(page, "Registrar otra actividad");
  await expect(sheet.locator("#ma_sport")).toBeVisible();
  await page.evaluate(() => closeModal());

  // Se inicia desde el final de la vista previa: la pantalla va al reproductor
  // y ya no hay barra de inicio.
  await page.evaluate(() => { const el = document.querySelector("#app"); el.scrollTop = el.scrollHeight; });
  await start.click();
  await page.locator("#workoutCountdown").getByRole("button", { name: "Empezar ya" }).click();
  await expect(app.locator(".wk-start-bar")).toHaveCount(0);
  const top = await page.evaluate(() => document.querySelector("#app .player-overview").getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThan(120);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("en descanso no hay inicio fijo; cambiar el entreno sigue en «···»", async ({ page, context }) => {
  const dow = new Date().getDay();
  const trainingDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== dow).slice(0, 4);
  const errors = await boot(page, context, { prefs: completePrefs({ trainingDays }) });
  const app = page.locator("#app");
  await expect(app).toContainText("Descanso planificado");
  await expect(app.locator(".wk-start-bar")).toHaveCount(0);
  await expect(app).toContainText("Actividad registrada");
  await workoutMore(page);
  const sheet = page.locator("#overlay");
  await expect(sheet.getByRole("button", { name: "Cambiar entrenamiento", exact: true })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Solo 20 min", exact: true })).toHaveCount(0);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("la vista previa cabe sin desbordar (320, 390, 1280)", async ({ page, context }) => {
  fs.mkdirSync(ARCHIVE, { recursive: true });
  const errors = await boot(page, context);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => { render(); document.querySelector("#app").scrollTop = 0; });
    const layout = await page.evaluate(() => {
      const bar = document.querySelector(".wk-start-bar").getBoundingClientRect();
      const rows = [...document.querySelectorAll(".wk-ex-btn")].map((el) => el.getBoundingClientRect());
      return { overflow: document.documentElement.scrollWidth > innerWidth, barInView: bar.top >= 0 && bar.bottom <= innerHeight, rowsFit: rows.every((r) => r.right <= innerWidth && r.height >= 44) };
    });
    expect(layout).toEqual({ overflow: false, barInView: true, rowsFit: true });
    await page.screenshot({ path: `${ARCHIVE}/vista-previa-${width}.png` });
    await page.evaluate(() => { const el = document.querySelector(".wk-blocks"); el.scrollIntoView({ block: "start" }); });
    await page.screenshot({ path: `${ARCHIVE}/bloques-${width}.png` });
  }
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});
