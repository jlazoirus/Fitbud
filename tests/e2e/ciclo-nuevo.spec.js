// REQ-214: empezar de nuevo el plan (4 o 10 semanas) en cualquier momento, y
// sugerirlo tras dos semanas sin entrenar. El historial se conserva.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, collectConsoleErrors, completePrefs, profileFixture, daysFromToday, todayYmd, screeningFixture } from "./helpers.js";

const lastPayload = (calls, table) => {
  const c = calls.filter((x) => x.table === table && x.method === "POST").at(-1);
  return c && (Array.isArray(c.payload) ? c.payload[0] : c.payload);
};

test("en la semana 5, 'Empezar de nuevo' con 4 semanas arranca hoy el ciclo 2 y archiva el anterior", async ({ page, context }) => {
  const prefs = completePrefs({ planStartDate: daysFromToday(-30), planEndDate: daysFromToday(-30 + 69), restartNudgeDismissedAt: new Date().toISOString() });
  const { calls } = await installMocks(context, { tables: { profiles: { row: profileFixture(prefs) } } });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  const errors = collectConsoleErrors(page);
  await gotoApp(page);
  await page.locator("#profileBtn").click();
  await page.keyboard.press("Escape");
  const objetivo = page.locator("details#pfSecObjetivo");
  if (!(await objetivo.evaluate((d) => d.open))) await objetivo.locator("summary").click();
  await page.getByRole("button", { name: "Empezar de nuevo mi plan" }).click();
  const sheet = page.locator("#overlay");
  await expect(sheet).toContainText("Tu historial y tu progreso se conservan");
  await sheet.locator("#restartDuration").selectOption("4");
  await sheet.getByRole("button", { name: "Revisar mis datos y empezar" }).click();

  // Onboarding con los datos actuales precargados
  await expect(page.locator("#ob_name")).toHaveValue("Bro de Pruebas");
  const archived = lastPayload(calls, "plan_cycles");
  expect(archived.status).toBe("completed");
  expect(archived.summary.interrupted).toBe(true);
  expect(archived.end_date).toBe(daysFromToday(-1));

  for (let i = 0; i < 6; i++) {
    const guardar = page.getByRole("button", { name: "Guardar mi plan" });
    if (await guardar.isVisible().catch(() => false)) break;
    await page.getByRole("button", { name: "Continuar" }).click();
  }
  await expect(page.locator("#ob_duration")).toHaveCount(0); // ya pasó el paso de entrenamiento
  for (const s of await page.locator('#app select[id^="ob_safety_"]').all()) await s.selectOption("no");
  const omni = page.locator("#ob_diet_pattern");
  if (await omni.count()) await omni.selectOption("omnivoro");
  const consent = page.locator("#ob_consent_core");
  if (await consent.count() && !(await consent.isChecked())) await consent.check();
  await page.getByRole("button", { name: "Guardar mi plan" }).click();
  await expect(page.locator("#tabs")).toContainText("Hoy");

  const saved = lastPayload(calls, "profiles").prefs;
  expect(saved.planStartDate).toBe(todayYmd());
  expect(Number(saved.planCycleNumber)).toBe(2);
  expect(Number(saved.planDurationWeeks)).toBe(4);
  expect(saved.restartCycle).toBe(false);
  expect(saved.onboardingPending).toBe(false);
  expect(errors).toEqual([]);
});

// REQ-425: una sola acción principal (volver a entrenar) y el reinicio como enlace.
async function bootIdle(page, context, extra = {}) {
  const prefs = completePrefs({ planStartDate: daysFromToday(-20), planEndDate: daysFromToday(-20 + 69) });
  const { calls } = await installMocks(context, { tables: { profiles: { row: profileFixture(prefs) } }, ...extra });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  await gotoApp(page);
  return { calls, card: page.locator("#app .restart-nudge") };
}

for (const width of [320, 390, 1280]) test(`tras dos semanas sin entrenar, Hoy invita a entrenar hoy (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 844 });
  const errors = collectConsoleErrors(page);
  const { calls, card } = await bootIdle(page, context);
  await expect(card.locator(".agenda-kicker")).toHaveText("Entreno");
  await expect(card.locator("h2")).toHaveText("Llevas 2 semanas sin entrenar");
  await expect(card.locator(".btn-accent")).toHaveCount(1);
  await expect(card.locator(".btn-accent")).toHaveText("Entrenar hoy");
  await expect(card).toContainText("tu historial se conserva");
  await expect(card).not.toContainText("Retomar");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const expected = await page.evaluate(() => nextTrainingDay(todayStr()) || todayStr());
  await card.getByRole("button", { name: "Entrenar hoy", exact: true }).click();
  await expect(page.locator('[data-tab="entreno"]')).toHaveClass("active");
  expect(await page.evaluate(() => current)).toBe(expected);
  await expect.poll(() => lastPayload(calls, "profiles")?.prefs?.restartNudgeDismissedAt).toBeTruthy();
  await page.locator('[data-tab="hoy"]').click();
  await expect(page.locator("#app .restart-nudge")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("«Ahora no» lo pospone y «Reiniciar el plan» abre el reinicio con su efecto", async ({ page, context }) => {
  const { calls, card } = await bootIdle(page, context);
  await card.getByRole("button", { name: "Reiniciar el plan desde la semana 1", exact: true }).click();
  await expect(page.locator("#overlay")).toContainText("Tu historial y tu progreso se conservan");
  await page.locator("#overlay").getByRole("button", { name: "Cancelar", exact: true }).click();
  await card.getByRole("button", { name: "Ahora no", exact: true }).click();
  await expect(page.locator("#app .restart-nudge")).toHaveCount(0);
  await expect.poll(() => lastPayload(calls, "profiles")?.prefs?.restartNudgeDismissedAt).toBeTruthy();
  await expect(page.locator('[data-tab="hoy"]')).toHaveClass("active");
});

test("con pausa de seguridad, «Entrenar hoy» lleva a revisar la evaluación", async ({ page, context }) => {
  const { card } = await bootIdle(page, context, {
    tables: { profiles: { row: profileFixture(completePrefs({ planStartDate: daysFromToday(-20), planEndDate: daysFromToday(49) })) },
      safety_screenings: { row: { ...screeningFixture(), has_red_flags: true, cleared_for_training: false, responses: { chest_pain: true } } } },
  });
  // Con la pausa, Hoy puede priorizar otro mensaje: el aviso sigue en Avisos.
  const target = (await card.count()) ? card : (await page.locator("#noticesBtn").click(), page.locator("#noticesBody .restart-nudge"));
  await target.getByRole("button", { name: "Entrenar hoy", exact: true }).click();
  await expect(page.locator("#profileBtn")).toHaveClass(/active/);
  await expect(page.locator('[data-tab="entreno"]')).not.toHaveClass("active");
});
