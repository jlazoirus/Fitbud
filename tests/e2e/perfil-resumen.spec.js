// REQ-421 (Jonathan, demo de CEO App): Perfil resume antes de configurar.
// Arriba, nombre, ciclo, semana del plan, cumplimiento de la semana y racha;
// cada sección dice su estado en una línea, igual a lo guardado. Sin precios
// para quien tiene acceso beta (REQ-208).
import fs from "node:fs";
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, completePrefs, USER_ID } from "./helpers.js";

const ARCHIVE = "/Users/jonathan/.fitbros/qa-archive/req-421";
const days = (n) => new Date(Date.now() + n * 86400000).toISOString();

async function openProfile(page) {
  await page.locator("#profileBtn").click();
  await expect(page.locator(".pf-summary")).toBeVisible();
}
const status = (page, key) => page.locator(`[data-pf-status="${key}"]`);

test("el resumen y el estado de cada sección coinciden con lo guardado", async ({ page, context }) => {
  await installMocks(context, {
    prefs: completePrefs({ name: "Ana", mealCount: 4, diet: ["vegetariano", "sin_gluten"] }),
    tables: { notification_preferences: { rows: [{ user_id: USER_ID, email_opt_in: true, morning_opt_in: true, notify_hour: 20 }] } },
  });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await openProfile(page);

  const card = page.locator(".pf-summary");
  await expect(card.locator(".pf-avatar")).toHaveText("A");
  await expect(card.locator(".pf-summary-id b")).toHaveText("Ana");
  const expected = await page.evaluate(() => {
    const today = todayStr(), week = weekOf(today, planPrefsForDate(today)) || weekOf(today);
    const data = homeWeekData(today);
    return { cycle: cycleNumber(), week: `${week.num}/${resolvedPlanDuration(migrateProfilePrefs(profile.prefs))}`, pct: data && data.due ? `${homeWeekPct(data)} %` : "—", streak: String(streakStats().combCur) };
  });
  await expect(card.locator(".pf-summary-id span")).toContainText(`Ciclo ${expected.cycle}`);
  await expect(card.locator(".pf-summary-stats b")).toHaveText([expected.week, expected.pct, expected.streak]);

  // Cada sección dice su estado con lo guardado.
  const kcal = await page.evaluate(() => profileMacroTargets().kcal);
  await expect(status(page, "objetivo")).toHaveText(`Bajar grasa · ${kcal} kcal al día`);
  await expect(status(page, "comidas")).toHaveText("4 comidas al día · Vegetariano, Sin gluten");
  await expect(status(page, "entreno")).toHaveText(/ · 4 días por semana$/);
  await expect(status(page, "recordatorios")).toHaveText("2 activos · aviso del día a las 20:00");
  await expect(status(page, "avisos")).toHaveText(/Desactivados|Bloqueados|No disponibles|Instala/);
  await expect(status(page, "cuenta")).toHaveText("e2e@fitbros.test");
  // El acordeón sigue igual (REQ-105): el estado va dentro del título y la sección se abre.
  await page.locator("#pfSecComidas > summary").click();
  await expect(page.locator("#pfSecComidas")).toHaveAttribute("open", "");

  // Al guardar recordatorios el estado se actualiza sin volver a pintar Perfil.
  await page.locator("#pfSecRecordatorios > summary").click();
  await page.locator("#notif_morning").uncheck();
  await page.locator("#notifSaveBtn").click();
  await expect(status(page, "recordatorios")).toHaveText("1 activo · aviso del día a las 20:00");
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("acceso beta: la suscripción dice su vigencia sin precios", async ({ page, context }) => {
  await installMocks(context);
  await page.route("**/api/entitlement**", (route) => {
    const req = route.request();
    if (req.url().includes("billing-history")) return route.fulfill({ status: 200, contentType: "application/json", body: '{"history":[]}' });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ entitlement: { plan_id: "quarterly", status: "active", origin: "coupon", starts_at: days(-10), expires_at: days(40) } }) });
  });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await openProfile(page);
  await expect(status(page, "suscripcion")).toHaveText(/^Acceso beta · hasta /);
  const top = await page.locator(".pf-summary, .pf-accordion > summary").allInnerTexts();
  expect(top.join(" ")).not.toMatch(/USD|S\/|\$|precio|Ver planes|Activa tu plan|Renovar/i);
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});

test("el resumen cabe sin desbordar (320, 390, 1280)", async ({ page, context }) => {
  fs.mkdirSync(ARCHIVE, { recursive: true });
  await installMocks(context);
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await openProfile(page);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const box = await page.locator(".pf-summary").boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `${ARCHIVE}/perfil-${width}.png` });
  }
  expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
});
