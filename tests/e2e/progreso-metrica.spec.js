// REQ-420 (Jonathan, demo de CEO App): Progreso muestra una métrica a la vez
// (peso, y % de grasa si hay datos): cifra, gráfico, Inicio/Actual/Cambio/
// Registros, una frase de contexto y cada registro con su diferencia.
// Sin registros, una sola invitación.
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, qaArchive } from "./helpers.js";

const ARCHIVE = qaArchive("req-420");

async function boot(page, context, weights) {
  await installMocks(context);
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await page.locator("#tabs").getByText("Progreso").click();
  if (weights) await page.evaluate((list) => list.forEach(([week, entry]) => setWeightEntry(week, entry)), weights);
  return { errors, card: page.locator(".metric-card") };
}
const THREE = [[1, { kg: 80, bf: 22 }], [2, { kg: 79.2, bf: 21.6 }], [3, { kg: 79.6 }]];

test("con tres pesos: cifras correctas y la diferencia de cada registro", async ({ page, context }) => {
  const { errors, card } = await boot(page, context, THREE);
  await expect(card).toBeVisible();
  await expect(card.locator(".metric-value")).toHaveText("79.6");
  await expect(card.locator(".metric-when")).toHaveText("Peso · semana 3");
  const stats = card.locator(".metric-stats > div");
  await expect(stats.locator("span")).toHaveText(["Inicio", "Actual", "Cambio", "Registros"]);
  await expect(stats.locator("b")).toHaveText(["80.0 kg", "79.6 kg", "−0.4 kg", "3"]);
  // Meta por defecto (déficit): bajar es logro.
  expect(await stats.nth(2).locator("b").evaluate((el) => el.style.color)).toBe("var(--good)");
  await expect(card.locator(".chart svg circle")).toHaveCount(3);
  await expect(card.locator(".metric-note")).toContainText("mira la tendencia");

  const rows = card.locator(".metric-records li");
  await expect(rows).toHaveCount(3);
  await expect(rows.locator("span:first-child")).toHaveText(["Semana 3", "Semana 2", "Semana 1"]);
  await expect(rows.locator(".metric-diff")).toHaveText(["+0.4 kg", "−0.8 kg", "Inicio"]);
  expect(await rows.nth(0).locator(".metric-diff").evaluate((el) => el.style.color)).toBe("var(--warn)");
  // Una sola invitación a registrar: ninguna, porque ya hay registros.
  await expect(page.locator("#app .agenda-card.setup")).toHaveCount(0);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("el selector cambia a % de grasa y «Agregar» abre el registro de la semana", async ({ page, context }) => {
  const { errors, card } = await boot(page, context, THREE);
  const tabs = card.locator(".metric-tab");
  await expect(tabs).toHaveText(["Peso", "% grasa"]);
  await expect(tabs.nth(0)).toHaveAttribute("aria-pressed", "true");
  await tabs.nth(1).click();
  await expect(card.locator(".metric-tab").nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator(".metric-value")).toHaveText("21.6");
  await expect(card.locator(".metric-stats b")).toHaveText(["22.0 %", "21.6 %", "−0.4 %", "2"]);
  await expect(card.locator(".metric-records .metric-diff")).toHaveText(["−0.4 %", "Inicio"]);

  const cur = await page.evaluate(() => currentWeightWeek());
  await card.getByRole("button", { name: "Agregar % de grasa de esta semana" }).click();
  await expect(page.getByLabel(`Grasa corporal de la semana ${cur} en porcentaje`)).toBeFocused();
  await card.locator(".metric-tab").nth(0).click();
  await card.getByRole("button", { name: "Agregar peso de esta semana" }).click();
  await expect(page.getByLabel(`Peso de la semana ${cur} en kilogramos`)).toBeFocused();
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("solo con peso no hay selector; sin registros, una sola invitación", async ({ page, context }) => {
  const { errors, card } = await boot(page, context, [[1, { kg: 80 }]]);
  await expect(card.locator(".metric-tab")).toHaveCount(0);
  await expect(card.locator(".metric-stats b")).toHaveText(["80.0 kg", "80.0 kg", "—", "1"]);
  await page.evaluate(() => setWeightEntry(1, { kg: null }));
  await expect(card).toHaveCount(0);
  await expect(page.locator("#app .agenda-card.setup")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Ingresar mi peso" })).toHaveCount(1);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("la métrica cabe sin desbordar (320, 390, 1280)", async ({ page, context }) => {
  fs.mkdirSync(ARCHIVE, { recursive: true });
  const { errors, card } = await boot(page, context, THREE);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => renderProgress());
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const box = await card.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await card.screenshot({ path: `${ARCHIVE}/metrica-${width}.png` });
  }
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

// REQ-433: al abrir Progreso se descargan los pesos; anotar uno en ese momento lo borraba.
test("un peso anotado mientras cargan los anteriores no desaparece", async ({ page, context }) => {
  const { errors, card } = await boot(page, context);
  let release, asked;
  const gate = new Promise((resolve) => { release = resolve; });
  const requested = new Promise((resolve) => { asked = resolve; });
  await context.route("**/rest/v1/weight_log**", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    asked(); await gate;
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" });
  });
  await page.evaluate(() => { window._pull = pullWeights().then((ok) => { renderProgress(); return ok; }); });
  await requested;
  await page.getByLabel("Peso de la semana 1 en kilogramos").fill("80.5");
  await page.getByLabel("Peso de la semana 1 en kilogramos").press("Tab");
  await expect(card.locator(".metric-value")).toHaveText("80.5");
  release();
  expect(await page.evaluate(() => window._pull)).toBe(true);
  await expect(card.locator(".metric-value")).toHaveText("80.5");
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});
