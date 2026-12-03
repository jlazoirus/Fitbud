// REQ-406: el primer menú tras «Tus primeros días» lleva en cada franja el plato
// que la persona ya come (2 de 3 días completos bastan, sin exigir meta), con los
// cambios aceptados en «Así comes» encima. Después vuelve a mandar REQ-360.
// Red simulada (coach del mock de helpers.js); cero llamadas pagadas.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, completePrefs, daysFromToday, todayYmd, USER_ID, collectConsoleErrors } from "./helpers.js";

const dish = (id, name, slug, slots) => ({ id, name, slug, compatible_slots: slots, slot: slots[0], diet_tags: ["omnivoro", "vegetariano", "vegano"], meal_weight: "light", meal_form: "bowl", needs_kitchen: false, cooking_minutes: 5 });
const all = ["desayuno", "almuerzo", "cena"];
const dishes = [
  dish(101, "Yogur con plátano", "yogur-platano", all),
  dish(102, "Avena con plátano y almendras", "avena-platano", all),
  dish(103, "Pollo con arroz y brócoli", "pollo-arroz", ["almuerzo", "cena"]),
  dish(104, "Atún con papa y palta", "atun-papa", ["almuerzo", "cena"]),
  dish(105, "Fruta con almendras", "fruta-almendras", all),
  dish(106, "Avena con palta", "avena-palta", all),
];
const recipes = { 101: [[3, 200], [9, 100]], 102: [[7, 80], [9, 100], [12, 30]], 103: [[1, 180], [6, 200], [13, 100], [10, 10]], 104: [[2, 180], [8, 220], [11, 60]], 105: [[9, 160], [12, 60]], 106: [[7, 100], [11, 80]] };
const lines = Object.entries(recipes).flatMap(([id, ings]) => ings.map(([ingredient_id, grams]) => ({ dish_id: +id, ingredient_id, grams, scalable: true, min_g: 5, max_g: 600, step_g: 5 })));
const byId = (id) => dishes.find((d) => d.id === id);
const eaten = (id, kcal, p) => ({ done: true, ovr: { name: byId(id).name, kcal, p, c: 60, f: 15, gen: true, dishSlug: byId(id).slug, ingredientes: [] } });
const row = (date, meals) => ({ user_id: USER_ID, log_date: date, state: { meals, extras: [], workoutDone: false }, updated_at: "2026-01-01T00:00:00Z" });
// Tres días completos del periodo, lejos de la meta (2200 kcal): avena con palta 2 de 3 desayunos
// y pollo con arroz 2 de 3 almuerzos.
const intakeDays = () => [
  row(daysFromToday(-3), { desayuno: eaten(106, 450, 15), almuerzo: eaten(103, 600, 40) }),
  row(daysFromToday(-2), { desayuno: eaten(106, 450, 15), almuerzo: eaten(104, 600, 40) }),
  row(daysFromToday(-1), { desayuno: eaten(101, 450, 15), almuerzo: eaten(103, 600, 40) }),
];
const done = (accepted, extra = {}) => ({ version: 1, status: "done", startedAt: daysFromToday(-3), endedAt: todayYmd(), cycle: 1, ...(accepted ? { accepted } : {}), ...extra });

async function boot(page, context, { intake, prefs = {}, offlineCoach = true } = {}) {
  const prompts = [], errors = collectConsoleErrors(page);
  page.on("request", (r) => { if (r.url().includes("/api/claude")) { try { prompts.push(JSON.stringify(r.postDataJSON())); } catch (_) { prompts.push(""); } } });
  const base = completePrefs({ planStartDate: daysFromToday(-4), planDurationWeeks: 4, planEndDate: daysFromToday(23), diet: ["omnivoro"], ...(intake ? { nutritionIntake: intake } : {}), ...prefs });
  const mocks = await installMocks(context, { prefs: base, tables: { dishes: { rows: dishes }, dish_ingredients: { rows: lines }, day_log: { rows: intakeDays() }, plan_versions: { rows: [] } } });
  await seedLoggedInUser(page); await autoDismissNudges(page); await gotoApp(page);
  await expect.poll(() => page.evaluate(() => nutritionReadyUser === uid() && !_authBusy && DB.loaded)).toBe(true);
  if (offlineCoach) await page.evaluate(() => { window.aiAvailable = () => false; });
  return { ...mocks, prompts, errors };
}
async function prepareWeek(page) {
  await page.locator('[data-tab="nutricion"]').click();
  await page.locator(".nutrition-week").getByRole("button", { name: "Preparar mi semana", exact: true }).click();
  await expect(page.locator('#genwOut button[onclick="applyWeekPlan()"]')).toBeVisible();
  return page.evaluate(() => window._genWeek.daysData.map((d) => Object.fromEntries(d.comidas.map((c) => [c.slot_id, c]))));
}
const lastPrefs = (calls) => { const r = calls.filter((c) => c.table === "profiles" && c.method === "POST").at(-1).payload; return (Array.isArray(r) ? r[0] : r).prefs; };

for (const [width, offlineCoach] of [[320, true], [390, false], [1280, true]]) test(`el primer menú trae el desayuno que ya comes (${width}px, ${offlineCoach ? "motor local" : "coach"})`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const { calls, prompts, errors } = await boot(page, context, { intake: done(), offlineCoach });
  const learned = await page.evaluate(() => habitualMealsForGeneration());
  expect(learned.intake).toBe(true);
  expect(learned.bySlot.desayuno.nombre).toBe("Avena con palta");
  expect(learned.bySlot.almuerzo.nombre).toBe("Pollo con arroz y brócoli");
  // Fuera del periodo, REQ-360 no aprendería nada de 3 días lejos de la meta.
  expect(await page.evaluate(() => FITBUD_NUTRITION_DOMAIN.learnHabitualMeals(habitualMealsHistory(28)).ready)).toBe(false);

  const week = await prepareWeek(page);
  expect(week.length).toBeGreaterThan(0);
  expect(new Set(week.map((d) => d.desayuno && d.desayuno.nombre))).toEqual(new Set(["Avena con palta"]));
  await expect(page.locator("#genwOut")).toContainText("Lo que sueles comer");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (offlineCoach) expect(prompts).toEqual([]);
  else expect(prompts.find((p) => p.includes("primeros días registrados"))).toContain("desayuno: Avena con palta");

  // Aplicado el primer menú, vuelve a mandar REQ-360.
  await page.locator('#genwOut button[onclick="applyWeekPlan()"]').click();
  await expect.poll(() => lastPrefs(calls).nutritionIntake.firstMenuAt).toBe(todayYmd());
  expect(await page.evaluate(() => habitualMealsForGeneration().intake)).toBeFalsy();
  expect(errors).toEqual([]);
});

test("los cambios aceptados se ven en el menú", async ({ page, context }) => {
  const accepted = [
    { type: "swap", slot: "desayuno", dish: "Avena con palta", replacement: "Yogur con plátano", replacementSlug: "yogur-platano" },
    { type: "add", slot: "almuerzo", dish: "Pollo con arroz y brócoli", ingredient: "Yogur griego 0%", ingredientId: 3, grams: 50, delta: { kcal: 30, p: 5, c: 2, f: 0 } },
  ];
  const { errors } = await boot(page, context, { intake: done(accepted) });
  const week = await prepareWeek(page);
  expect(new Set(week.map((d) => d.desayuno && d.desayuno.nombre))).toEqual(new Set(["Yogur con plátano"]));
  const lunches = week.map((d) => d.almuerzo).filter((c) => c && c.nombre === "Pollo con arroz y brócoli");
  expect(lunches.length).toBeGreaterThan(0);
  for (const lunch of lunches) expect(lunch.ingredientes.map((l) => l.nombre)).toContain("Yogur griego 0%");
  expect(errors).toEqual([]);
});

test("un plato vetado no vuelve aunque lo comieras", async ({ page, context }) => {
  const { errors } = await boot(page, context, { intake: done(), prefs: { dislikedIngredients: "palta" } });
  expect(await page.evaluate(() => (habitualBySlotForPrefs(migrateProfilePrefs(profile.prefs)) || {}).desayuno)).toBeFalsy();
  const week = await prepareWeek(page);
  expect(week.map((d) => d.desayuno && d.desayuno.nombre)).not.toContain("Avena con palta");
  expect(errors).toEqual([]);
});

test("sin periodo, nada cambia", async ({ page, context }) => {
  const { errors } = await boot(page, context, {});
  const learned = await page.evaluate(() => habitualMealsForGeneration());
  expect(learned.intake).toBeFalsy();
  expect(learned.ready).toBe(false);
  // Con el primer menú ya aplicado, tampoco.
  await page.evaluate(() => { profile.prefs.nutritionIntake = { version: 1, status: "done", startedAt: addDays(todayStr(), -3), endedAt: todayStr(), cycle: 1, firstMenuAt: todayStr() }; });
  expect(await page.evaluate(() => habitualMealsForGeneration().intake)).toBeFalsy();
  expect(errors).toEqual([]);
});
