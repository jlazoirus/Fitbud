// REQ-431: si no hay nada registrado, la primera vez que se va a registrar comida se abre
// una charla sobre qué suele comer. Red simulada; cero llamadas pagadas.
import { test, expect } from "@playwright/test";
import { parseCatalog } from "../../scripts/seed-catalog.mjs";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, completePrefs, daysFromToday, todayYmd, USER_ID, collectConsoleErrors } from "./helpers.js";

const catalog = parseCatalog();
const row = (date, meals) => ({ user_id: USER_ID, log_date: date, state: { meals, extras: [], workoutDone: false }, updated_at: "2026-01-01T00:00:00Z" });
const lastPrefs = (calls) => { const r = calls.filter((c) => c.table === "profiles" && c.method === "POST").at(-1)?.payload; return (Array.isArray(r) ? r[0] : r)?.prefs; };

async function boot(page, context, { prefs = {}, days = [] } = {}) {
  const paid = [], errors = collectConsoleErrors(page);
  page.on("request", (r) => { if (r.url().includes("/api/claude")) paid.push(r.url()); });
  const mocks = await installMocks(context, { prefs: completePrefs({ foodChat: undefined, planStartDate: daysFromToday(-1), planDurationWeeks: 4, planEndDate: daysFromToday(26), diet: ["omnivoro"], mealCount: 4, ...prefs }), tables: { day_log: { rows: days }, plan_versions: { rows: [] } } });
  await seedLoggedInUser(page); await autoDismissNudges(page); await gotoApp(page);
  await expect.poll(() => page.evaluate(() => nutritionReadyUser === uid() && !_authBusy)).toBe(true);
  await page.evaluate((catalog) => { Object.assign(DB, catalog, { loaded: true }); render(); }, catalog);
  await page.locator('[data-tab="nutricion"]').click();
  return { ...mocks, paid, errors };
}
const register = (page) => page.locator(".nutrition-register").getByRole("button", { name: "Registrar algo que comí" }).click();
const chat = (page) => page.getByRole("dialog", { name: "Cuéntame qué comes" });
async function say(page, text) { await chat(page).getByLabel("Tu respuesta").fill(text); await chat(page).getByRole("button", { name: "Enviar respuesta" }).click(); }

for (const width of [320, 390, 1280]) test(`la primera vez conversa, guarda y sigue al registro (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 844 });
  const { calls, paid, errors } = await boot(page, context);
  await register(page);
  const box = chat(page), log = box.getByRole("log");
  await expect(log).toContainText("¿Qué sueles desayunar?");
  await expect(box.getByLabel("Tu respuesta")).toBeInViewport();
  await say(page, "Normalmente avena con plátano o pan con huevo");
  await expect(log).toContainText("Anotado: avena con plátano y pan con huevo.");
  if (process.env.CAPTURE_KNOWN) await page.screenshot({ path: `${process.env.CAPTURE_KNOWN}/charla-${width}.png` });
  await say(page, "depende");
  await expect(log).toContainText("¿Qué almorzaste ayer?");
  await say(page, "Arroz con pollo");
  await box.getByRole("button", { name: "Lo mismo que en el almuerzo" }).click();
  await box.getByRole("button", { name: "Fruta", exact: true }).click();
  await say(page, "No me gusta el brócoli ni el hígado");
  const summary = box.locator(".food-chat-summary");
  await expect(summary).toContainText("Avena con plátano"); await expect(summary).toContainText("brócoli");
  await expect(summary.getByText("Avena con plátano")).toBeInViewport();
  await box.getByRole("button", { name: "Quitar Pan con huevo" }).click();
  await expect(summary).not.toContainText("Pan con huevo");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await box.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(box.getByRole("button", { name: "Guardar y registrar mi comida" })).toBeInViewport();
  if (process.env.CAPTURE_KNOWN) await page.screenshot({ path: `${process.env.CAPTURE_KNOWN}/charla-resumen-${width}.png` });
  await box.getByRole("button", { name: "Guardar y registrar mi comida" }).click();
  await expect(page.locator("#overlay h3")).toHaveText("Registrar algo que comí");
  const prefs = lastPrefs(calls);
  expect(prefs.usualMeals).toEqual({ desayuno: ["Avena con plátano"], almuerzo: ["Arroz con pollo"], cena: ["Arroz con pollo"], snack: ["Fruta"] });
  expect(prefs.dislikedIngredients).toMatch(/brócoli, hígado/);
  expect(prefs.foodChat).toMatchObject({ status: "done", at: todayYmd() });
  // No vuelve a preguntar.
  await page.evaluate(() => closeModal());
  await register(page);
  await expect(page.locator("#overlay h3")).toHaveText("Registrar algo que comí");
  // Lo contado encabeza las sugerencias de su tipo de comida.
  await page.evaluate((ds) => { closeModal(); openChangeMeal(ds, "desayuno"); }, todayYmd());
  await expect(page.locator("#chg-opts .chg-group").first()).toHaveText("Tus comidas");
  await expect(page.locator("#chg-opts .opt").first()).toContainText("Avena con plátano");
  expect(paid).toEqual([]);
  expect(JSON.stringify(calls.filter((c) => /event/.test(c.table || "")))).not.toMatch(/avena|plátano|hígado/i);
  expect(errors).toEqual([]);
});

test("el menú de la semana sale de lo que contó", async ({ page, context }) => {
  const { errors } = await boot(page, context, { prefs: { mealCount: 3, foodChat: { version: 1, status: "done", at: daysFromToday(0) }, usualMeals: { desayuno: ["Pan con huevo"], almuerzo: ["Arroz con pollo", "Lentejas con arroz"], cena: ["Tortilla de verduras"] }, nutritionIntake: { version: 1, status: "observing", startedAt: daysFromToday(0), cycle: 1 } } });
  await page.evaluate(() => { window.aiAvailable = () => false; });
  const card = page.locator(".nutrition-intake");
  await expect(card).toContainText("Partimos de lo que nos contaste");
  await card.getByRole("button", { name: "Preparar mi menú con lo que conté" }).click();
  await expect(page.locator('#genwOut button[onclick="applyWeekPlan()"]')).toBeVisible();
  const week = await page.evaluate(() => window._genWeek.daysData.map((d) => Object.fromEntries(d.comidas.map((c) => [c.slot_id, c.nombre]))));
  expect(new Set(week.map((d) => d.desayuno))).toEqual(new Set(["Pan con huevo"]));
  expect(new Set(week.map((d) => d.cena))).toEqual(new Set(["Tortilla de verduras"]));
  for (const d of week) expect(["Arroz con pollo", "Lentejas con arroz"]).toContain(d.almuerzo);
  expect(errors).toEqual([]);
});

test("«Ahora no» va directo al registro y no insiste", async ({ page, context }) => {
  const { calls, errors } = await boot(page, context);
  await register(page);
  await chat(page).getByRole("button", { name: "Ahora no, solo quiero registrar" }).click();
  await expect(page.locator("#overlay h3")).toHaveText("Registrar algo que comí");
  expect(lastPrefs(calls).foodChat.status).toBe("skipped"); expect(lastPrefs(calls).usualMeals).toBeUndefined();
  await page.evaluate(() => closeModal());
  await register(page);
  await expect(page.locator("#overlay h3")).toHaveText("Registrar algo que comí");
  expect(errors).toEqual([]);
});

test("cerrar a medias conserva lo respondido", async ({ page, context }) => {
  const { calls, errors } = await boot(page, context);
  await register(page);
  await say(page, "Yogur con fruta");
  await chat(page).getByRole("button", { name: "Cerrar" }).click();
  await expect(page.locator("#overlay")).toHaveCount(0);
  await expect.poll(() => lastPrefs(calls)?.usualMeals).toEqual({ desayuno: ["Yogur con fruta"] });
  expect(errors).toEqual([]);
});

test("con algo ya registrado no hay charla, y se puede abrir desde «Más opciones»", async ({ page, context }) => {
  const { errors } = await boot(page, context, { days: [row(daysFromToday(-1), { desayuno: { done: true, ovr: { name: "Pan con huevo", kcal: 420, p: 22, c: 40, f: 16 } } })] });
  await register(page);
  await expect(page.locator("#overlay h3")).toHaveText("Registrar algo que comí");
  await page.evaluate(() => { closeModal(); openNutritionMoreMenu(); });
  await page.getByRole("button", { name: "Cuéntame qué comes" }).click();
  await expect(chat(page).getByRole("log")).toContainText("¿Qué sueles desayunar?");
  expect(errors).toEqual([]);
});

test("los ejemplos y las respuestas respetan las restricciones", async ({ page, context }) => {
  const { errors } = await boot(page, context, { prefs: { allergies: "huevo", diet: ["vegetariano"] } });
  await register(page);
  await expect(chat(page).getByRole("button", { name: "Pan con huevo" })).toHaveCount(0);
  await say(page, "pan con huevo");
  await expect(chat(page).getByRole("log")).toContainText("no saldrá en tu menú por lo que indicaste en tu perfil");
  await expect(chat(page).getByRole("button", { name: "Arroz con pollo" })).toHaveCount(0);
  expect(errors).toEqual([]);
});
