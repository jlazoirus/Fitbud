// REQ-413: el check-in semanal propone hasta dos mejoras sobre lo que la persona
// come. Aceptar cambia las comidas pendientes; lo descartado no vuelve en 28 días.
// Red simulada; cero llamadas pagadas.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, completePrefs, daysFromToday, USER_ID, collectConsoleErrors } from "./helpers.js";

const dish = (id, name, slug, slots) => ({ id, name, slug, compatible_slots: slots, slot: slots[0], diet_tags: ["omnivoro", "vegetariano", "vegano"], meal_weight: "light", meal_form: "bowl", needs_kitchen: false, cooking_minutes: 5 });
const all = ["desayuno", "almuerzo", "cena"];
const dishes = [dish(102, "Avena con plátano y almendras", "avena-platano", all), dish(103, "Pollo con arroz y brócoli", "pollo-arroz", ["almuerzo", "cena"]), dish(104, "Atún con papa y palta", "atun-papa", ["almuerzo", "cena"]), dish(106, "Avena con palta", "avena-palta", all)];
const recipes = { 102: [[7, 80], [9, 100], [12, 30]], 103: [[1, 180], [6, 200], [13, 100], [10, 10]], 104: [[2, 180], [8, 220], [11, 60]], 106: [[7, 100], [11, 80]] };
const lines = Object.entries(recipes).flatMap(([id, ings]) => ings.map(([ingredient_id, grams]) => ({ dish_id: +id, ingredient_id, grams, scalable: true, min_g: 5, max_g: 600, step_g: 5 })));
const meal = (id, kcal, p, c, f, done) => { const d = dishes.find((x) => x.id === id); return { done, ovr: { name: d.name, dishSlug: d.slug, kcal, p, c, f, gen: true, ingredientes: [] } }; };
const row = (offset, meals) => ({ user_id: USER_ID, log_date: daysFromToday(offset), state: { meals, extras: [], workoutDone: false }, updated_at: "2026-01-01T00:00:00Z" });
// Meta del perfil de prueba: 2200 kcal / 160 g de proteína.
const past = (dinner, { p = 30 } = {}) => [1, 2, 3, 4, 5, 6].map((i) => row(-i, {
  desayuno: meal(106, 700, p / 2, 100, 25, true), almuerzo: meal(103, dinner ? 800 : 1100, p, 110, 25, true),
  ...(dinner ? { cena: meal(104, 700, p, 90, 22, true) } : {}),
}));
const future = () => [1, 2].map((i) => row(i, { desayuno: meal(106, 600, 20, 80, 20, false), almuerzo: meal(103, 800, 70, 80, 20, false), cena: meal(104, 800, 70, 60, 25, false) }));

async function boot(page, context, { days, prefs }) {
  const errors = collectConsoleErrors(page);
  const mocks = await installMocks(context, { prefs: completePrefs({ diet: ["omnivoro"], ...prefs }), tables: { dishes: { rows: dishes }, dish_ingredients: { rows: lines }, day_log: { rows: days }, plan_versions: { rows: [] } } });
  await seedLoggedInUser(page); await autoDismissNudges(page); await gotoApp(page);
  await expect.poll(() => page.evaluate(() => nutritionReadyUser === uid() && !_authBusy && DB.loaded)).toBe(true);
  return { ...mocks, errors };
}
const openCheckin = async (page) => { await page.evaluate(() => openWeeklyCheckin()); await expect(page.locator("#ci_kg")).toBeVisible(); };
const block = (page) => page.locator(".ci-insights").filter({ hasText: "Tu comida esta semana" });
const dayMeals = (page, offset) => page.evaluate((ds) => buildDay(ds).meals.map((m) => { const v = mealValue(m, mealState(ds, m.id)); return { id: m.id, name: v.name, kcal: v.kcal, p: v.p, lines: (mealState(ds, m.id).ovr?.ingredientes || []).map((l) => l.nombre) }; }), daysFromToday(offset));

for (const width of [320, 390, 1280]) test(`proteína baja: propone sumar a una comida suya y aceptarlo cambia lo pendiente (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const { calls, errors } = await boot(page, context, { days: [...past(true), ...future()] });
  const history = await page.evaluate(() => JSON.stringify(Object.entries(S.days).filter(([d]) => d < todayStr())));
  const before = await dayMeals(page, 1);
  await openCheckin(page);
  await page.locator("#ci_kg").fill("81.5");
  await expect(block(page)).toContainText("✓");
  const count = await block(page).locator(".ci-insight").count();
  expect(count).toBeGreaterThan(0); expect(count).toBeLessThanOrEqual(2);
  const add = block(page).locator(".ci-insight").filter({ hasText: /^Suma 50 g/ }).first();
  await expect(add).toContainText("Pollo con arroz y brócoli");
  for (const button of await add.getByRole("button").all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => { const s = document.querySelector(".sheet"); return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; })).toBe(true);
  if (process.env.CAPTURE_CHECKIN) await page.screenshot({ path: `${process.env.CAPTURE_CHECKIN}/413-${width}.png` });
  const change = await page.evaluate(() => _ciFood.find((c) => c.type === "add"));
  await add.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(block(page)).toContainText("Cambiamos 2 comidas pendientes");
  // El resto del formulario no se pierde.
  await expect(page.locator("#ci_kg")).toHaveValue("81.5");
  const after = await dayMeals(page, 1);
  const lunch = (list) => list.find((m) => m.id === "almuerzo");
  expect(lunch(after).name).toBe("Pollo con arroz y brócoli");
  expect(lunch(after).p).toBe(lunch(before).p + change.delta.p);
  expect(lunch(after).lines).toContain(change.ingredient);
  expect(after.map((m) => m.name)).toEqual(before.map((m) => m.name));
  // El historial no cambia y las mediciones no llevan comidas.
  expect(await page.evaluate(() => JSON.stringify(Object.entries(S.days).filter(([d]) => d < todayStr())))).toBe(history);
  expect(JSON.stringify(calls.filter((c) => /analytics|event/.test(c.url || c.table || "")))).not.toMatch(/brócoli|Avena/);
  // Respondida, no vuelve a salir.
  await page.evaluate(() => closeModal()); await openCheckin(page);
  await expect(block(page).locator(".ci-insight").filter({ hasText: change.dish })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("«Ahora no» no cambia el menú y no vuelve en 28 días", async ({ page, context }) => {
  const { errors } = await boot(page, context, { days: [...past(true), ...future()] });
  const before = await dayMeals(page, 1);
  await openCheckin(page);
  const texts = await block(page).locator(".ci-insight > p").allTextContents();
  while (await block(page).getByRole("button", { name: "Ahora no", exact: true }).count()) {
    const left = await block(page).getByRole("button", { name: "Ahora no", exact: true }).count();
    await block(page).getByRole("button", { name: "Ahora no", exact: true }).first().click();
    await expect(block(page).getByRole("button", { name: "Ahora no", exact: true })).toHaveCount(left - 1);
  }
  expect(await dayMeals(page, 1)).toEqual(before);
  await page.evaluate(() => closeModal()); await openCheckin(page);
  for (const text of texts) await expect(block(page)).not.toContainText(text);
  const at = (days) => page.evaluate((n) => { profile.prefs.mealImprovements.forEach((m) => { m.at = addDays(todayStr(), -n); }); return weeklyFoodSummary().summary.changes.map((c) => c.type + c.slot); }, days);
  const first = await page.evaluate(() => profile.prefs.mealImprovements.map((c) => c.type + c.slot));
  expect((await at(27)).some((key) => first.includes(key))).toBe(false);
  expect(await at(28)).toEqual(first);
  expect(errors).toEqual([]);
});

test("casi nunca cenas: al aceptar, desde mañana el día se reparte en las otras comidas", async ({ page, context }) => {
  const { errors } = await boot(page, context, { days: [...past(false), ...future()] });
  await openCheckin(page);
  const drop = block(page).locator(".ci-insight").filter({ hasText: "Casi nunca cenas: ¿repartimos esa comida en las otras?" });
  const before = await dayMeals(page, 1);
  await drop.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(block(page)).toContainText("Desde mañana repartimos esa comida en las otras.");
  expect(await page.evaluate(() => ({ n: profile.prefs.mealCount, ids: profile.prefs.mealSlotIds, times: profile.prefs.mealTimes }))).toEqual({ n: 2, ids: ["desayuno", "almuerzo"], times: ["08:00", "13:00"] });
  expect((await dayMeals(page, 0)).map((m) => m.id)).toEqual(["desayuno", "almuerzo", "cena"]);
  const after = await dayMeals(page, 1);
  expect(after.map((m) => m.id)).toEqual(["desayuno", "almuerzo"]);
  expect(after.map((m) => m.name)).toEqual(before.slice(0, 2).map((m) => m.name));
  expect(after.reduce((n, m) => n + m.kcal, 0)).toBeGreaterThan(before.slice(0, 2).reduce((n, m) => n + m.kcal, 0));
  expect(errors).toEqual([]);
});

test("en meta no hay sugerencias, y con menos de 3 días completos no hay bloque", async ({ page, context }) => {
  const good = [1, 2, 3].map((i) => row(-i, { desayuno: meal(106, 600, 40, 60, 20, true), almuerzo: meal(103, 850, 65, 90, 25, true), cena: meal(104, 750, 55, 70, 20, true) }));
  const { errors } = await boot(page, context, { days: good });
  await openCheckin(page);
  await expect(block(page)).toContainText("Comes cerca de tu objetivo");
  await expect(block(page).locator(".ci-insight")).toHaveCount(0);
  await page.evaluate(() => { closeModal(); delete S.days[addDays(todayStr(), -1)]; });
  await openCheckin(page);
  await expect(block(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
