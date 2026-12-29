// REQ-430: sin nada registrado, lo sugerido es comida de todos los días. Red simulada.
import { test, expect } from "@playwright/test";
import { parseCatalog } from "../../scripts/seed-catalog.mjs";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, completePrefs, daysFromToday, todayYmd, collectConsoleErrors } from "./helpers.js";

const catalog = parseCatalog();
const FANCY = /granada|calamar|mejillones|nopal|amaranto|sarraceno|shiitake|portobello|anchoas|pulpo|codorniz|camu|lúcuma|cáñamo|alcachofa|huacatay|refeed|peri-entreno/i;

async function boot(page, context, prefs = {}) {
  const prompts = [], errors = collectConsoleErrors(page);
  page.on("request", (r) => { if (r.url().includes("/api/claude")) prompts.push(r.postData() || ""); });
  await installMocks(context, { prefs: completePrefs({ planStartDate: daysFromToday(-1), planDurationWeeks: 4, planEndDate: daysFromToday(26), diet: ["omnivoro"], mealCount: 4, ...prefs }), tables: { plan_versions: { rows: [] } } });
  await seedLoggedInUser(page); await autoDismissNudges(page); await gotoApp(page);
  await expect.poll(() => page.evaluate(() => nutritionReadyUser === uid() && !_authBusy)).toBe(true);
  await page.evaluate((catalog) => { Object.assign(DB, catalog, { loaded: true }); render(); }, catalog);
  return { prompts, errors };
}

for (const width of [320, 390, 1280]) test(`la semana y «Otra opción» proponen platos simples (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const { errors } = await boot(page, context);
  await page.evaluate(() => { window.aiAvailable = () => false; });
  await page.locator('[data-tab="nutricion"]').click();
  await page.getByRole("button", { name: "Preparar mi semana", exact: true }).click();
  await expect(page.locator('#genwOut button[onclick="applyWeekPlan()"]')).toBeVisible();
  const names = await page.evaluate(() => window._genWeek.daysData.flatMap((d) => d.comidas.map((c) => c.nombre)));
  expect(names.length).toBeGreaterThan(3);
  expect(names.filter((name) => FANCY.test(name))).toEqual([]);
  if (process.env.CAPTURE_KNOWN) await page.screenshot({ path: `${process.env.CAPTURE_KNOWN}/semana-simple-${width}.png` });
  await page.evaluate(() => closeModal());
  await page.evaluate((ds) => openChangeMeal(ds, "almuerzo"), todayYmd());
  const options = await page.locator("#chg-opts .opt").evaluateAll((els) => els.map((el) => el.firstChild.textContent));
  expect(options.length).toBeGreaterThanOrEqual(8);
  expect(options.filter((name) => FANCY.test(name))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("el pedido del día habla de platos simples y su referencia también lo es", async ({ page, context }) => {
  const { prompts, errors } = await boot(page, context);
  await page.locator('[data-tab="nutricion"]').click();
  await page.getByRole("button", { name: "Preparar mi semana", exact: true }).click();
  await expect.poll(() => prompts.some((p) => p.includes("Platos SIMPLES de todos los días"))).toBe(true);
  const prompt = prompts.find((p) => p.includes("Platos SIMPLES de todos los días"));
  expect(prompt.split("Referencia de platos compatibles")[1].split("Comidas de días recientes")[0]).not.toMatch(FANCY);
  expect(errors).toEqual([]);
});
