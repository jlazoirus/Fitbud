// REQ-417 (Jonathan, demo de CEO App): el reproductor muestra una serie a la vez.
// Carga y repeticiones llegan puestas y un solo «Registrar serie» la guarda; el
// descanso ocupa la pantalla con lo que sigue y «Editar la serie anterior».
// Técnica, sustituir y molestia son chips; el esfuerzo es opcional.
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, startGuidedSession, registerRemainingSets } from "./helpers.js";

const ARCHIVE = "/Users/jonathan/.fitbros/qa-archive/req-417";

async function boot(page, context) {
  await installMocks(context);
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await page.locator("#tabs").getByText("Entreno").click();
  await startGuidedSession(page);
  await page.getByRole("button", { name: "Ahora no", exact: true }).click();
  return errors;
}
const execution = (page) => page.evaluate(() => {
  const ex = normalizedWorkoutExecution(current);
  return { currentStep: ex.currentStep, timer: ex.timer, steps: ex.steps.map((s) => ({ status: s.status, name: s.type === "strength" ? workoutStepName(s) : s.label, sets: (s.sets || []).map((x) => ({ done: x.done, reps: x.reps, load: x.load, rpe: x.rpe })) })) };
});

test("un toque por serie, descanso a pantalla completa y corregir la serie anterior", async ({ page, context }) => {
  const errors = await boot(page, context);
  const app = page.locator("#app");
  const rest = page.locator(".rest-screen");
  const registrar = page.getByRole("button", { name: "Registrar serie", exact: true });
  const first = (await app.locator(".player-title h3").innerText()).trim();
  const start = (await execution(page)).currentStep;

  // Una sola serie a la vista: dos campos grandes ya llenos y un botón.
  await expect(app.locator(".set-focus-n")).toContainText("Serie 1 de");
  await expect(app.locator("#set_reps")).not.toHaveValue("");
  await expect(app.locator(".player-step .btn-accent")).toHaveCount(1);
  await expect(app.locator(".player-chips")).toContainText("Técnica");
  await expect(app.locator(".player-chips")).toContainText("Sustituir");
  await expect(app.locator(".player-chips")).toContainText("Molestia");
  // Ya no están las seis tarjetas de dosis ni todas las series abiertas.
  await expect(app.locator(".player-step .scard")).toHaveCount(0);
  await expect(app.locator('input[aria-label^="Repeticiones, serie 2"]')).toHaveCount(0);

  // Serie 1: anota la carga y registra con un toque.
  await app.locator("#set_load").fill("40");
  const reps1 = await app.locator("#set_reps").inputValue();
  await registrar.click();
  let ex = await execution(page);
  expect(ex.steps[start].sets[0]).toEqual({ done: true, reps: Number(reps1), load: "40", rpe: null });
  // Descanso a pantalla completa: tapa la barra de pestañas y dice qué sigue.
  await expect(rest).toBeVisible();
  await expect(rest.locator(".rest-next")).toContainText("Serie 2 de");
  await expect(rest.locator(".rest-next")).toContainText(`40 kg × ${reps1} reps`);
  const covers = await page.evaluate(() => {
    const tab = document.querySelector("#tabs").getBoundingClientRect();
    const el = document.elementFromPoint(tab.left + tab.width / 2, tab.top + tab.height / 2);
    return !!(el && el.closest(".rest-screen"));
  });
  expect(covers).toBe(true);

  // Editar la serie anterior desde el descanso: cambia lo registrado sin cortar el descanso.
  await rest.getByRole("button", { name: "Editar la serie anterior" }).click();
  const overlay = page.locator("#overlay");
  await expect(overlay.locator("h3")).toContainText("Serie 1");
  await overlay.locator("#edit_set_reps").fill("7");
  await overlay.locator("#edit_set_rpe").fill("8");
  await overlay.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(overlay).toHaveCount(0);
  ex = await execution(page);
  expect(ex.steps[start].sets[0]).toEqual({ done: true, reps: 7, load: "40", rpe: 8 });
  expect(ex.timer && ex.timer.kind).toBe("rest");

  // Serie 2 llega con lo de la serie 1 y un toque la registra; el esfuerzo es opcional y se guarda si se anota.
  await rest.getByRole("button", { name: "Saltar descanso" }).click();
  await expect(app.locator(".set-focus-n")).toContainText("Serie 2 de");
  await expect(app.locator("#set_load")).toHaveValue("40");
  await expect(app.locator("#set_reps")).toHaveValue("7");
  await app.locator(".set-effort summary").click();
  await app.locator("#set_rpe").fill("9");
  await registrar.click();
  ex = await execution(page);
  expect(ex.steps[start].sets[1]).toEqual({ done: true, reps: 7, load: "40", rpe: 9 });
  await rest.getByRole("button", { name: "Saltar descanso" }).click();
  // Las series hechas se ven y se pueden tocar para corregirlas.
  await expect(app.locator(".set-track .set-pill.done")).toHaveText(["40 × 7", "40 × 7"]);

  // Registrar las que faltan termina el ejercicio y el descanso entre ejercicios ya muestra el siguiente.
  const total = ex.steps[start].sets.length;
  for (let s = 3; s <= total; s++) {
    await registrar.click();
    if (s < total) await rest.getByRole("button", { name: "Saltar descanso" }).click();
  }
  ex = await execution(page);
  expect(ex.steps[start].status).toBe("done");
  expect(ex.currentStep).not.toBe(start);
  await expect(rest).toContainText("Descanso entre ejercicios");
  await expect(rest.locator(".rest-next")).toContainText(ex.steps[ex.currentStep].name);

  // Desmarcar la última serie vuelve a ese ejercicio y a esa serie.
  await rest.getByRole("button", { name: "Editar la serie anterior" }).click();
  await overlay.getByRole("button", { name: "Desmarcar esta serie" }).click();
  await expect(rest).toHaveCount(0);
  await expect(app.locator(".player-title h3")).toHaveText(first);
  await expect(app.locator(".set-focus-n")).toContainText(`Serie ${total} de ${total}`);
  ex = await execution(page);
  expect([ex.currentStep, ex.steps[start].status, ex.steps[start].sets[total - 1].done]).toEqual([start, "pending", false]);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("retomar conserva las series y el descanso tras recargar", async ({ page, context }) => {
  const errors = await boot(page, context);
  const app = page.locator("#app");
  const registrar = page.getByRole("button", { name: "Registrar serie", exact: true });
  await app.locator("#set_load").fill("50");
  await registrar.click();
  await page.getByRole("button", { name: "Saltar descanso" }).click();
  await registrar.click();
  const before = await execution(page);
  const step = before.currentStep;
  expect(before.timer && before.timer.kind).toBe("rest");

  await gotoApp(page);
  await page.locator("#tabs").getByText("Entreno").click();
  const rest = page.locator(".rest-screen");
  await expect(rest).toBeVisible();
  await expect(rest.locator(".rest-next")).toContainText("Serie 3 de");
  await rest.getByRole("button", { name: "Saltar descanso" }).click();
  await expect(app.locator(".set-focus-n")).toContainText("Serie 3 de");
  await expect(app.locator("#set_load")).toHaveValue("50");
  await expect(app.locator(".set-track .set-pill.done")).toHaveCount(2);
  const after = await execution(page);
  expect(after.steps[step].sets.slice(0, 2)).toEqual(before.steps[step].sets.slice(0, 2));

  // Pausar y reanudar el entreno tampoco pierde nada.
  await page.getByRole("button", { name: "Pausar entreno" }).click();
  await page.getByRole("button", { name: "Reanudar entreno" }).click();
  await expect(app.locator(".set-focus-n")).toContainText("Serie 3 de");
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("molestia ofrece cómo seguir y terminar anota la molestia", async ({ page, context }) => {
  const errors = await boot(page, context);
  const app = page.locator("#app");
  const overlay = page.locator("#overlay");
  await app.locator(".player-chips").getByRole("button", { name: "Molestia" }).click();
  await expect(overlay.locator("h3")).toHaveText("¿Algo te molesta?");
  await expect(overlay.getByRole("button", { name: /Cambiar por otro ejercicio/ })).toBeVisible();
  await expect(overlay.getByRole("button", { name: /Omitir este ejercicio/ })).toBeVisible();
  // Seguir no cambia nada.
  await overlay.getByRole("button", { name: "Seguir con el ejercicio" }).click();
  await expect(overlay).toHaveCount(0);
  await app.locator(".player-chips").getByRole("button", { name: "Molestia" }).click();
  await overlay.getByRole("button", { name: /Terminar el entreno aquí/ }).click();
  await expect(overlay.locator("h3")).toHaveText("Cerrar entreno parcial");
  await expect(overlay.locator("#finishPain")).toHaveValue("discomfort");
  await overlay.locator("#finishDifficulty").selectOption({ label: "Adecuada" });
  await overlay.getByRole("button", { name: "Guardar resultado" }).click();
  await expect(app).toContainText("Entreno parcial");
  expect(await page.evaluate(() => normalizedWorkoutExecution(current).pain)).toBe("discomfort");
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("una sesión guardada con todas las series marcadas pasa al siguiente ejercicio", async ({ page, context }) => {
  const errors = await boot(page, context);
  const app = page.locator("#app");
  // Formato anterior: todas las series marcadas y el ejercicio aún abierto.
  const start = await page.evaluate(() => {
    const ex = normalizedWorkoutExecution(current);
    const step = ex.steps[ex.currentStep];
    step.sets.forEach((set, i) => Object.assign(set, { done: true, reps: 8, load: String(30 + i), rpe: 8, completedAt: new Date().toISOString() }));
    persistWorkoutExecution(current, ex, true);
    return ex.currentStep;
  });
  await expect(app.locator(".set-focus-n")).toContainText("Registraste");
  await expect(page.getByRole("button", { name: "Registrar serie", exact: true })).toHaveCount(0);
  await expect(app.locator(".player-step .btn-accent")).toHaveText("Siguiente ejercicio");
  await app.locator(".player-step .btn-accent").click();
  const ex = await execution(page);
  expect(ex.steps[start].status).toBe("done");
  expect(ex.currentStep).not.toBe(start);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("la serie en foco y el descanso caben sin desbordar (320, 390, 1280)", async ({ page, context }) => {
  fs.mkdirSync(ARCHIVE, { recursive: true });
  const errors = await boot(page, context);
  const app = page.locator("#app");
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => render());
    const layout = await page.evaluate(() => {
      const log = document.querySelector(".set-log").getBoundingClientRect();
      const inputs = [...document.querySelectorAll(".set-entry input")].map((el) => el.getBoundingClientRect());
      return { overflow: document.documentElement.scrollWidth > innerWidth, logBottom: log.bottom, inputHeights: inputs.map((r) => r.height), sameRow: inputs.length === 2 && Math.abs(inputs[0].top - inputs[1].top) < 1 };
    });
    expect(layout.overflow).toBe(false);
    expect(layout.logBottom).toBeLessThan(844);
    expect(layout.sameRow).toBe(true);
    expect(Math.min(...layout.inputHeights)).toBeGreaterThanOrEqual(56);
    await page.screenshot({ path: `${ARCHIVE}/serie-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Registrar serie", exact: true }).click();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const layout = await page.evaluate(() => {
      const r = document.querySelector(".rest-screen").getBoundingClientRect();
      const skip = document.querySelector(".rest-skip").getBoundingClientRect();
      return { overflow: document.documentElement.scrollWidth > innerWidth, full: r.width === innerWidth && r.height === innerHeight, skipBottom: skip.bottom };
    });
    expect(layout.overflow).toBe(false);
    expect(layout.full).toBe(true);
    expect(layout.skipBottom).toBeLessThan(844);
    await page.screenshot({ path: `${ARCHIVE}/descanso-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await registerRemainingSets(page);
  await expect(app.locator(".set-focus-n")).toContainText("Serie 1 de");
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});
