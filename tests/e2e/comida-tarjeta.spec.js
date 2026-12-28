// REQ-419 (Jonathan, demo de CEO App): cada comida es una tarjeta con su plato:
// ingredientes con gramos y kcal, «Cambiar» por línea si la receta está en el
// catálogo, P/C/G en una fila y un solo «Registrar». Otra opción, volver al
// plan, ordenar y saltar van en «···»; ninguna acción se pierde.
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, USER_ID, todayYmd } from "./helpers.js";

const ARCHIVE = "/Users/jonathan/.fitbros/qa-archive/req-419";
const planned = () => ({ done: false, ovr: {
  name: "Bowl de pollo", dishName: "Bowl de pollo", gen: true, kcal: 495, p: 49, c: 56, f: 8,
  ingredientes: [{ nombre: "Pechuga de pollo", gramos: 150 }, { nombre: "Arroz blanco cocido", gramos: 200 }],
} });

async function setup(page, context, meals = { almuerzo: planned() }) {
  await installMocks(context, { tables: { day_log: { rows: [{
    user_id: USER_ID, log_date: todayYmd(), plan_version_id: null, updated_at: new Date().toISOString(),
    state: { meals, extras: [], workoutDone: false },
  }] } } });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await page.locator("#tabs").getByText("Nutrición").click();
  return { errors, overlay: page.locator("#overlay"), card: page.locator(".meal-card", { hasText: "Bowl de pollo" }) };
}
const meal = (page) => page.evaluate(() => mealState(todayStr(), "almuerzo"));

test("el plato con sus ingredientes y un toque para registrarlo", async ({ page, context }) => {
  const { errors, card } = await setup(page, context);
  // Ingredientes con gramos y kcal, y P/C/G en una fila.
  const rows = card.locator(".plate .r-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Pechuga de pollo");
  await expect(rows.nth(0).locator(".g")).toHaveText("150 g · 248 kcal");
  await expect(rows.nth(1).locator(".g")).toHaveText("200 g · 260 kcal");
  await expect(card.locator(".nums")).toHaveText(/495 kcal · P 49 · C 56 · G 8 g/);
  // Un solo botón de acción a la vista y ningún control de orden.
  await expect(card.locator(".meal-actions button")).toHaveCount(1);
  await expect(card.getByRole("button", { name: /Otra opción|Volver al plan|Mover arriba|Mover abajo/ })).toHaveCount(0);

  // Registrar el plato planificado: un toque; otro toque lo desmarca.
  await card.getByRole("button", { name: "Registrar Almuerzo", exact: true }).click();
  expect((await meal(page)).done).toBe(true);
  await expect(card).toHaveClass(/done/);
  const done = card.getByRole("button", { name: "Almuerzo registrada: tocar para desmarcar" });
  await expect(done).toHaveText("✓ Registrada");
  await expect(card.getByRole("button", { name: /^Cambiar / })).toHaveCount(0);
  await done.click();
  expect((await meal(page)).done).toBe(false);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("«Cambiar» una línea usa el editor de ingredientes y conserva el resto del plato", async ({ page, context }) => {
  const { errors, card, overlay } = await setup(page, context);
  await card.getByRole("button", { name: "Cambiar Pechuga de pollo" }).click();
  await expect(overlay.locator("h3")).toHaveText("Cambiar Pechuga de pollo");
  await expect(overlay.locator("#f_swapNote")).toContainText("Pechuga de pollo 150 g");
  await expect(overlay.locator(".comp-row")).toHaveCount(1);
  await expect(overlay.locator(".comp-row")).toContainText("Arroz blanco cocido");
  await expect(overlay.locator("#qpSearch")).toBeFocused();
  await overlay.locator("#qpSearch").fill("atún");
  await overlay.locator("#qpGrams0").fill("120");
  await overlay.getByRole("button", { name: "Añadir" }).first().click();
  await overlay.getByRole("button", { name: "Guardar", exact: true }).click();

  const ovr = (await meal(page)).ovr;
  expect(ovr.components.map((c) => [c.name, c.amount])).toEqual([["Arroz blanco cocido", 200], ["Atún en agua", 120]]);
  await expect(card.locator(".plate .r-row")).toHaveCount(2);
  await expect(card.locator(".plate")).toContainText("Atún en agua");
  await expect(card.locator(".plate")).not.toContainText("Pechuga de pollo");
  await expect(card.locator(".plate .r-foot")).toContainText("cantidades que registraste");
  // Las líneas registradas también se pueden cambiar.
  await expect(card.getByRole("button", { name: "Cambiar Atún en agua" })).toBeVisible();
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("otra opción, volver al plan, ordenar y saltar siguen en «···»", async ({ page, context }) => {
  const { errors, card, overlay } = await setup(page, context);
  const more = () => card.getByRole("button", { name: "Más opciones de Almuerzo" }).click();
  await more();
  for (const name of [/Otra opción/, /Volver al plan/, /Editar valores/, /Saltar esta comida/, /Subir/, /Bajar/]) {
    await expect(overlay.getByRole("button", { name })).toBeVisible();
  }
  // Ordenar: el almuerzo sube un lugar.
  const order = () => page.evaluate(() => dayEffectiveOrder(todayStr()).filter((it) => it.type === "meal").map((it) => it.id));
  const before = await order();
  await overlay.getByRole("button", { name: /Subir/ }).click();
  const after = await order();
  expect(after.indexOf("almuerzo")).toBe(before.indexOf("almuerzo") - 1);
  // Otra opción abre la hoja de opciones.
  await more();
  await overlay.getByRole("button", { name: /Otra opción/ }).click();
  await expect(overlay).toBeVisible();
  await page.evaluate(() => closeModal());
  // Saltar y deshacer.
  await more();
  await overlay.getByRole("button", { name: /Saltar esta comida/ }).click();
  expect((await meal(page)).skipped).toBe(true);
  await page.locator(".meal.skipped").getByRole("button", { name: "Deshacer" }).click();
  expect((await meal(page)).skipped).toBeUndefined();
  // Registrada, «Otra opción» queda deshabilitada y lo explica.
  await card.getByRole("button", { name: "Registrar Almuerzo", exact: true }).click();
  await more();
  await expect(overlay.getByRole("button", { name: /Otra opción/ })).toBeDisabled();
  await expect(overlay).toContainText("Desmarca la comida si necesitas cambiarla.");
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("una comida vacía registra lo que comiste y ofrece el menú en «···»", async ({ page, context }) => {
  const { errors, overlay } = await setup(page, context, {});
  const card = page.locator(".meal-card").first();
  await expect(card).toContainText("Nada registrado");
  await expect(card.locator(".nums")).toHaveCount(0);
  await card.getByRole("button", { name: /^Registrar / }).click();
  await expect(overlay.locator("#qpSearch")).toBeVisible();
  await page.evaluate(() => closeModal());
  await card.getByRole("button", { name: /^Más opciones de / }).click();
  await expect(overlay.getByRole("button", { name: /Ver opciones/ })).toBeVisible();
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("la tarjeta cabe sin desbordar (320, 390, 1280)", async ({ page, context }) => {
  fs.mkdirSync(ARCHIVE, { recursive: true });
  const { errors, card } = await setup(page, context);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => render());
    await card.scrollIntoViewIfNeeded();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(overflow).toBe(false);
    const box = await card.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await card.screenshot({ path: `${ARCHIVE}/tarjeta-${width}.png` });
  }
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

// REQ-427 (ajusta REQ-426): eliminar quita la comida; el hueco queda vacío
// para registrar lo que se comió, con «Deshacer».
test("eliminar una comida registrada la deja vacía y se puede deshacer", async ({ page, context }) => {
  const { errors, card, overlay } = await setup(page, context, { almuerzo: { ...planned(), done: true } });
  const kcal = () => page.evaluate(() => Math.round(dayTotals(todayStr()).t.kcal));
  expect(await kcal()).toBe(495);
  await card.getByRole("button", { name: "Más opciones de Almuerzo" }).click();
  await overlay.getByRole("button", { name: /Eliminar comida/ }).click();
  await expect(overlay.locator("h3")).toHaveText("Eliminar «Bowl de pollo»");
  await expect(overlay).toContainText("El almuerzo queda vacío");
  await overlay.getByRole("button", { name: "Solo eliminar", exact: true }).click();
  await expect(overlay).toHaveCount(0);
  const empty = page.locator(".meal-card", { hasText: "Almuerzo" });
  await expect(empty.locator(".name")).toHaveText("Nada registrado");
  await expect(page.locator("#app")).not.toContainText("Bowl de pollo");
  expect(await kcal()).toBe(0);
  const after = await meal(page);
  expect(after.done).toBe(false);
  expect(after.ovr).toMatchObject({ cleared: true, userSet: true });
  const toast = page.locator("#toast");
  await expect(toast).toContainText("«Bowl de pollo» eliminada.");
  await toast.getByRole("button", { name: "Deshacer", exact: true }).click();
  expect((await meal(page)).done).toBe(true);
  await expect(page.locator(".meal-card", { hasText: "Bowl de pollo" })).toBeVisible();
  expect(await kcal()).toBe(495);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("«Eliminar y registrar lo que comí» abre el registro en ese hueco; «Volver al plan» la recupera", async ({ page, context }) => {
  const { card, overlay } = await setup(page, context);
  // También sin registrar: el plato propuesto se puede quitar.
  await card.getByRole("button", { name: "Más opciones de Almuerzo" }).click();
  await overlay.getByRole("button", { name: /Eliminar comida/ }).click();
  await overlay.getByRole("button", { name: "Eliminar y registrar lo que comí", exact: true }).click();
  await expect(overlay.locator("h3")).toHaveText("Registrar comida");
  await page.evaluate(() => closeModal());
  const empty = page.locator(".meal-card", { hasText: "Almuerzo" });
  await expect(empty.locator(".name")).toHaveText("Nada registrado");
  await expect(empty.getByRole("button", { name: "Registrar Almuerzo", exact: true })).toBeVisible();
  // El menú no la rellena por su cuenta, pero «Volver al plan» la trae de vuelta.
  await empty.getByRole("button", { name: "Más opciones de Almuerzo" }).click();
  await expect(overlay).not.toContainText("Origen:");
  await expect(overlay.getByRole("button", { name: /Eliminar comida/ })).toHaveCount(0);
  await overlay.getByRole("button", { name: /Volver al plan/ }).click();
  expect((await meal(page)).ovr).toBeUndefined();
});
