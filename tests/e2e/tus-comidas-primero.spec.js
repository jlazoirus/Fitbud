// REQ-429: lo que el usuario ya registró, aunque sea una vez, encabeza el menú y
// «Otra opción» antes que el catálogo. Red simulada; cero llamadas pagadas.
import { test, expect } from "@playwright/test";
import { parseCatalog } from "../../scripts/seed-catalog.mjs";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, completePrefs, daysFromToday, todayYmd, USER_ID, collectConsoleErrors } from "./helpers.js";

const catalog = parseCatalog();
const own = (name, kcal, p) => ({ done: true, ovr: { name, kcal, p, c: 60, f: 15 } });
const row = (date, meals, extras = []) => ({ user_id: USER_ID, log_date: date, state: { meals, extras, workoutDone: false }, updated_at: "2026-01-01T00:00:00Z" });

async function boot(page, context, { days = [], prefs = {} } = {}) {
  const paid = [], errors = collectConsoleErrors(page);
  page.on("request", (r) => { if (r.url().includes("/api/claude")) paid.push(r.url()); });
  const mocks = await installMocks(context, { prefs: completePrefs({ planStartDate: daysFromToday(-8), planDurationWeeks: 4, planEndDate: daysFromToday(19), diet: ["omnivoro"], ...prefs }), tables: { day_log: { rows: days }, plan_versions: { rows: [] } } });
  await seedLoggedInUser(page); await autoDismissNudges(page); await gotoApp(page);
  await expect.poll(() => page.evaluate(() => nutritionReadyUser === uid() && !_authBusy)).toBe(true);
  await page.evaluate((catalog) => { Object.assign(DB, catalog, { loaded: true }); render(); }, catalog);
  return { ...mocks, paid, errors };
}
const noOverflow = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
const weekOf = (page) => page.evaluate(() => window._genWeek.daysData.map((d) => Object.fromEntries(d.comidas.map((c) => [c.slot_id, c.nombre]))));

for (const width of [320, 390, 1280]) test(`una sola vez basta: el menú parte de lo registrado (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const lunches = ["Arroz con pollo de casa", "Lentejas con arroz", "Tallarines rojos"];
  const { paid, errors } = await boot(page, context, { days: [
    ...lunches.map((name, i) => row(daysFromToday(-(i + 2)), { almuerzo: own(name, 700, 40) })),
    row(daysFromToday(-6), { desayuno: own("Pan con huevo", 420, 22), cena: own("Tortilla de verduras", 500, 30) }),
  ] });
  await page.locator('[data-tab="nutricion"]').click();
  await page.locator(".nutrition-week").getByRole("button", { name: "Preparar mi semana", exact: true }).click();
  await expect(page.locator('#genwOut button[onclick="applyWeekPlan()"]')).toBeVisible();
  const week = await weekOf(page);
  expect(new Set(week.map((d) => d.desayuno))).toEqual(new Set(["Pan con huevo"]));
  expect(new Set(week.map((d) => d.cena))).toEqual(new Set(["Tortilla de verduras"]));
  for (const [i, d] of week.entries()) { expect(lunches).toContain(d.almuerzo); if (i) expect(d.almuerzo).not.toBe(week[i - 1].almuerzo); }
  await expect(page.locator("#genwOut")).toContainText("De tus comidas");
  // Con coach disponible y todas las franjas cubiertas por lo registrado, no se pide nada.
  if (week[0] && Object.keys(week[0]).length === 3) expect(paid).toEqual([]);
  await noOverflow(page);
  // «Preparar otra semana» combina sus comidas de otra forma.
  await page.getByRole("button", { name: "Preparar otra semana" }).click();
  await expect.poll(async () => { const next = await weekOf(page); return next[0].almuerzo !== week[0].almuerzo && lunches.includes(next[0].almuerzo); }).toBe(true);
  expect(errors).toEqual([]);
});

for (const width of [320, 390, 1280]) test(`«Otra opción» muestra primero tus comidas (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const { paid, errors } = await boot(page, context, { days: [
    row(daysFromToday(-3), { almuerzo: own("Arroz con pollo de casa", 700, 40) }),
    row(daysFromToday(-40), { almuerzo: own("Tallarines rojos", 650, 35) }),
    row(daysFromToday(-2), { cena: own("Tortilla de verduras", 500, 30) }),
  ] });
  const ds = todayYmd();
  await page.evaluate((ds) => openChangeMeal(ds, "almuerzo"), ds);
  const groups = page.locator("#chg-opts .chg-group");
  await expect(groups).toHaveText(["Tus comidas", "Otras ideas"]);
  const names = await page.locator("#chg-opts .opt").evaluateAll((els) => els.map((el) => el.firstChild.textContent));
  expect(names.slice(0, 3)).toEqual(["Arroz con pollo de casa", "Tallarines rojos", "Tortilla de verduras"]);
  expect(names.length).toBeGreaterThan(5);
  expect(new Set(names).size).toBe(names.length);
  await noOverflow(page);
  if (process.env.CAPTURE_KNOWN) await page.screenshot({ path: `${process.env.CAPTURE_KNOWN}/otra-opcion-${width}.png` });
  // «Sin cocina» no ofrece comidas de las que no se sabe si se cocinan.
  await page.locator("#chg-no_cook").click();
  await expect(page.locator("#chg-opts")).not.toContainText("Arroz con pollo de casa");
  await page.locator("#chg-no_cook").click();
  await page.locator("#chg-opts .opt").first().click();
  await expect(page.locator("#overlay")).toHaveCount(0);
  const saved = await page.evaluate((ds) => ({ ovr: mealState(ds, "almuerzo").ovr, value: mealValue(buildDay(ds).meals.find((m) => m.id === "almuerzo"), mealState(ds, "almuerzo")) }), ds);
  expect(saved.ovr).toMatchObject({ name: "Arroz con pollo de casa", dishName: null, userSet: true });
  expect(saved.value.kcal).toBeGreaterThan(300);
  expect(paid).toEqual([]); expect(errors).toEqual([]);
});

test("sin registros, «Otra opción» sigue siendo una sola lista del catálogo", async ({ page, context }) => {
  const { errors } = await boot(page, context);
  await page.evaluate((ds) => openChangeMeal(ds, "almuerzo"), todayYmd());
  await expect(page.locator("#chg-opts .opt").first()).toBeVisible();
  await expect(page.locator("#chg-opts .chg-group")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("una restricción nueva y «No me gusta» sacan tus comidas de la lista", async ({ page, context }) => {
  const { errors } = await boot(page, context, { prefs: { allergies: "huevo", blockedDishes: [{ key: "lentejas-con-arroz", name: "Lentejas con arroz" }] }, days: [
    row(daysFromToday(-2), { almuerzo: own("Pan con huevo", 600, 30) }), row(daysFromToday(-3), { almuerzo: own("Lentejas con arroz", 600, 30) }), row(daysFromToday(-4), { almuerzo: own("Arroz con pollo de casa", 600, 30) }),
  ] });
  await page.evaluate((ds) => openChangeMeal(ds, "almuerzo"), todayYmd());
  const list = page.locator("#chg-opts");
  await expect(list).toContainText("Arroz con pollo de casa");
  await expect(list).not.toContainText("Pan con huevo"); await expect(list).not.toContainText("Lentejas con arroz");
  expect(errors).toEqual([]);
});

for (const width of [320, 390, 1280]) test(`registrar desde Nutrición guarda qué comida es y mañana la sugiere (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const { calls, errors } = await boot(page, context);
  await page.locator('[data-tab="nutricion"]').click();
  await page.locator(".nutrition-register").getByRole("button", { name: "Registrar algo que comí" }).click();
  const type = page.getByLabel("¿Qué comida es?");
  await expect(type).toBeVisible();
  await type.selectOption("cena");
  await page.locator("#f_manual > summary").click();
  await page.fill("#f_name", "Sopa de la abuela"); await page.fill("#f_kcal", "550"); await page.fill("#f_p", "30"); await page.fill("#f_c", "50"); await page.fill("#f_f", "18");
  await noOverflow(page);
  await page.locator("#overlay").getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.locator("#overlay")).toHaveCount(0);
  await expect.poll(() => calls.filter((c) => c.table === "day_log" && c.method === "POST").some((c) => (Array.isArray(c.payload) ? c.payload[0] : c.payload)?.state?.extras?.[0]?.slot_id === "cena")).toBe(true);
  expect(await page.evaluate((ds) => habitualBySlotForPrefs(migrateProfilePrefs(profile.prefs), ds).cena.nombre, daysFromToday(1))).toBe("Sopa de la abuela");
  // Ninguna medición lleva nombres de comida.
  expect(JSON.stringify(calls.filter((c) => /event/.test(c.table || "")))).not.toContain("abuela");
  expect(errors).toEqual([]);
});

test("en los primeros días, una comida registrada basta para pedir el menú", async ({ page, context }) => {
  const intake = { version: 1, status: "observing", startedAt: daysFromToday(-1), cycle: 1 };
  const { errors } = await boot(page, context, { prefs: { nutritionIntake: intake }, days: [row(daysFromToday(-1), { desayuno: own("Pan con huevo", 420, 22) })] });
  await page.evaluate(() => { window.aiAvailable = () => false; });
  await page.locator('[data-tab="nutricion"]').click();
  await page.locator(".nutrition-intake").getByRole("button", { name: "Preparar mi menú con lo que registré" }).click();
  await expect(page.locator('#genwOut button[onclick="applyWeekPlan()"]')).toBeVisible();
  expect(new Set((await weekOf(page)).map((d) => d.desayuno))).toEqual(new Set(["Pan con huevo"]));
  expect(errors).toEqual([]);
});
