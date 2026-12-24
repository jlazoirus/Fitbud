// REQ-414: el check-in semanal propone ajustar la rutina a lo que la persona cumple.
// Nada cambia sin aceptar; lo descartado no vuelve en 28 días. Red simulada; cero llamadas pagadas.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, completePrefs, profileFixture, daysFromToday, collectConsoleErrors } from "./helpers.js";

async function boot(page, context, prefs = {}) {
  const errors = collectConsoleErrors(page);
  const mocks = await installMocks(context, { tables: { profiles: { row: profileFixture(completePrefs({ planStartDate: daysFromToday(-30), planEndDate: daysFromToday(39), planDurationWeeks: 10,
    primarySport: "strength_only", strengthMode: "gym", strengthPlace: "gym", trainingSafetyMode: "full", restartNudgeDismissedAt: new Date().toISOString(), ...prefs })) } } });
  await context.route("**/rest/v1/profiles**", (route) => {
    if (route.request().method() === "POST") mocks.tables.profiles.row = { ...mocks.tables.profiles.row, ...route.request().postDataJSON() };
    return route.fallback();
  });
  await seedLoggedInUser(page); await autoDismissNudges(page); await gotoApp(page);
  await expect.poll(() => page.evaluate(() => PLAN_VERSIONS_LOADED && !_authBusy && DB.loaded)).toBe(true);
  return { ...mocks, errors };
}
// Historial: por cada día de entreno de las últimas `weeks` semanas, la sesión que tocaba.
// mode: swap | skip (2 de 3 sesiones con ese ejercicio) | full | attend (solo `attend` días por semana).
const seedHistory = (page, options) => page.evaluate(({ weeks, mode, attend }) => {
  const today = todayStr(), days = profile.prefs.trainingDays;
  let from = null, to = null;
  if (mode === "swap" || mode === "skip") {
    const context = routineContext(profile.prefs.trainingStyle);
    for (const day of context.days) {
      let ds = today; while (parseYmd(ds).getDay() !== day.weekday || !workoutContentCanUpdate(ds)) ds = addDays(ds, 1);
      for (const id of effectiveWorkout(ds).planned.exerciseIds) {
        const option = EXERCISE_SUBSTITUTION.candidates(exerciseBySlug(id, true), day.allowedExerciseIds.map((s) => exerciseBySlug(s, true)))
          .find((ex) => !effectiveWorkout(ds).planned.exerciseIds.includes(ex.slug) && routineSessionsWithChange({ type: "swap", from: id, to: ex.slug }));
        if (option) { from = id; to = option.slug; break; }
      }
      if (from) break;
    }
  }
  let index = 0;
  for (let i = 1; i <= weeks * 7; i++) {
    const ds = addDays(today, -i), at = days.indexOf(parseYmd(ds).getDay());
    if (at < 0 || (attend && at >= attend)) continue;
    const ids = from ? [from, "plank"] : ["back-squat", "bench-press"];
    const step = (slug, extra = {}) => ({ id: slug, type: "strength", originalExerciseSlug: slug, exerciseSlug: slug, prescribedSets: 3, status: "done", sets: [1, 2, 3].map(() => ({ done: true, reps: 10, load: "20" })), ...extra });
    const changed = from && index++ % 3 < 2;
    dayState(ds).workoutExecution = { workoutId: "fullA", status: "completed", sessionType: "strength", estimatedMinutes: 50, elapsedSeconds: 3000,
      steps: ids.map((slug, n) => step(slug, n === 0 && changed ? (mode === "swap" ? { exerciseSlug: to, variation: "substitution" } : { status: "skipped", sets: [] }) : {})) };
    dayState(ds).workoutDone = true;
  }
  return { from, to, fromName: from && exerciseBySlug(from).name, toName: to && exerciseBySlug(to).name };
}, options);
const openCheckin = async (page) => {
  await page.evaluate(() => { const start = addDays(todayStr(), -7); weeklyCheckinDue = () => ({ key: "k", num: 4, start, end: addDays(start, 6) }); openWeeklyCheckin(); });
  await expect(page.locator("#ci_kg")).toBeVisible();
};
const block = (page) => page.locator("#overlay .ci-insights").filter({ hasText: "Lo que vimos en tus entrenos" });
const planIds = (page) => page.evaluate(() => { const out = {}; for (let i = 0; i < 14; i++) { const ds = addDays(todayStr(), i), ew = effectiveWorkout(ds); if (isStrengthWorkout(ew.workout)) out[ds] = ew.workout.exerciseIds; } return out; });
const history = (page) => page.evaluate(() => JSON.stringify(Object.entries(S.days).filter(([d]) => d < todayStr())));

for (const width of [320, 390, 1280]) test(`cambia siempre un ejercicio: aceptarlo lo deja en las sesiones pendientes y en el plan nuevo (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const { calls, tables, errors } = await boot(page, context);
  const { from, to, fromName, toName } = await seedHistory(page, { weeks: 2, mode: "swap" });
  expect(from).toBeTruthy();
  const before = await planIds(page), past = await history(page);
  expect(Object.values(before).flat()).toContain(from);
  await openCheckin(page);
  await page.locator("#ci_kg").fill("81.5");
  const item = block(page).locator(".ci-insight").filter({ hasText: "Siempre cambias" });
  await expect(item).toContainText(fromName); await expect(item).toContainText(toName);
  await expect(block(page)).not.toContainText(/\bIA\b|modelo|prompt/);
  for (const button of await item.getByRole("button").all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => { const s = document.querySelector(".sheet"); return s.scrollWidth <= s.clientWidth && document.documentElement.scrollWidth <= innerWidth; })).toBe(true);
  if (process.env.CAPTURE_CHECKIN) await page.screenshot({ path: `${process.env.CAPTURE_CHECKIN}/414-${width}.png` });
  expect(await planIds(page)).toEqual(before);
  await item.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(block(page)).toContainText("Ya está en tus próximos entrenos");
  await expect(page.locator("#ci_kg")).toHaveValue("81.5");
  const after = await planIds(page);
  expect(Object.values(after).flat()).not.toContain(from);
  for (const [ds, ids] of Object.entries(before)) expect(after[ds], ds).toEqual(ids.includes(from) ? ids.map((id) => (id === from ? to : id)) : ids);
  expect(await history(page)).toBe(past);
  expect(tables.profiles.row.prefs.trainingImprovements).toMatchObject([{ type: "swap", from, to, answer: "accepted" }]);
  // La rutina que pasa al plan nuevo ya lleva el cambio.
  expect(await page.evaluate((id) => improvedRoutineIds([id, "plank"]), from)).toEqual([to, "plank"]);
  expect(JSON.stringify(calls.filter((c) => /analytics|event/.test(c.url || c.table || "")))).not.toContain(to);
  await page.evaluate(() => closeModal()); await openCheckin(page);
  await expect(page.locator("#overlay")).not.toContainText("Siempre cambias");
  expect(errors).toEqual([]);
});

test("un ejercicio que se salta se puede cambiar o quitar; «Ahora no» no vuelve en 28 días", async ({ page, context }) => {
  const { tables } = await boot(page, context);
  const { from, fromName } = await seedHistory(page, { weeks: 2, mode: "skip" });
  const before = await planIds(page);
  await openCheckin(page);
  const item = block(page).locator(".ci-insight").filter({ hasText: "Sueles saltarte" });
  await expect(item).toContainText(fromName);
  await expect(item.getByRole("button", { name: "Cambiarlo", exact: true })).toBeVisible();
  await item.getByRole("button", { name: "Ahora no", exact: true }).click();
  await expect(page.locator("#overlay")).toContainText("No te lo volvemos a proponer por ahora");
  expect(await planIds(page)).toEqual(before);
  const at = (days) => page.evaluate((n) => { profile.prefs.trainingImprovements[0].at = addDays(todayStr(), -n); return trainingProposals().map((p) => p.key); }, days);
  expect(await at(27)).not.toContain(`skip:${from}`);
  expect(await at(28)).toContain(`skip:${from}`);
  await page.evaluate(() => closeModal()); await openCheckin(page);
  await block(page).getByRole("button", { name: "Quitarlo", exact: true }).click();
  await expect(page.locator("#overlay")).toContainText("Ya está en tus próximos entrenos");
  expect(Object.values(await planIds(page)).flat()).not.toContain(from);
  expect(tables.profiles.row.prefs.weeklyRoutine.source).toBe("history");
});

test("entrena 3 de 5 días: propone 3, vale desde mañana y no toca hoy ni lo registrado", async ({ page, context }) => {
  const { tables } = await boot(page, context, { primarySport: "running", trainDays: 5, trainingDays: [1, 2, 3, 4, 5],
    trainingDayKinds: { 1: "strength", 2: "sport", 3: "strength", 4: "sport", 5: "strength" }, trainingLocations: { 1: "gym", 2: "outdoor", 3: "gym", 4: "outdoor", 5: "gym" } });
  await seedHistory(page, { weeks: 2, attend: 3 });
  const today = await page.evaluate(() => effectiveWorkout(todayStr()).id), past = await history(page);
  await openCheckin(page);
  const item = block(page).locator(".ci-insight").filter({ hasText: "Entrenas 3 de 5 días" });
  await expect(item).toContainText("en 3 (lunes, martes, miércoles)");
  await item.getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(block(page)).toContainText("Tu semana nueva empieza mañana");
  expect(tables.profiles.row.prefs).toMatchObject({ trainDays: 3, trainingDays: [1, 2, 3] });
  expect(await page.evaluate(() => effectiveWorkout(todayStr()).id)).toBe(today);
  const week = await page.evaluate(() => [8, 9, 10, 11, 12, 13, 14].map((i) => { const ds = addDays(todayStr(), i); return [parseYmd(ds).getDay(), plannedWorkoutId(ds) !== "descanso"]; }));
  expect(week.filter(([, on]) => on).map(([day]) => day).sort()).toEqual([1, 2, 3]);
  expect(await history(page)).toBe(past);
});

test("tres semanas completas: ofrece sumar; en modo suave o sin historial, nada", async ({ page, context }) => {
  await boot(page, context);
  await openCheckin(page);
  await expect(block(page)).toHaveCount(0);
  await page.evaluate(() => closeModal());
  await seedHistory(page, { weeks: 3, mode: "full" });
  const before = Object.values(await planIds(page)).flat().length;
  await openCheckin(page);
  await expect(block(page)).toContainText("Tres semanas completas");
  await expect(block(page).getByRole("button", { name: "Un día", exact: true })).toBeVisible();
  await page.evaluate(() => { profile.prefs.trainingSafetyMode = "gentle"; });
  expect(await page.evaluate(() => trainingProposals())).toEqual([]);
  await page.evaluate(() => { profile.prefs.trainingSafetyMode = "full"; });
  await block(page).getByRole("button", { name: "Un ejercicio", exact: true }).click();
  await expect(block(page)).toContainText("Ya está en tus próximos entrenos");
  expect(Object.values(await planIds(page)).flat().length).toBeGreaterThan(before);
});

test("un error al guardar deja la propuesta lista para repetir", async ({ page, context }) => {
  await boot(page, context);
  const { from } = await seedHistory(page, { weeks: 2, mode: "swap" });
  await openCheckin(page);
  await context.route("**/rest/v1/profiles**", (route) => route.request().method() === "POST" ? route.fulfill({ status: 500, contentType: "application/json", body: '{"message":"No disponible"}' }) : route.fallback());
  const accept = block(page).locator(".ci-insight").filter({ hasText: "Siempre cambias" }).getByRole("button", { name: "Aceptar", exact: true });
  await accept.click();
  await expect(page.locator("#toast, .toast").first()).toContainText("No pudimos guardar");
  await expect(accept).toBeEnabled();
  expect(Object.values(await planIds(page)).flat()).toContain(from);
});

test("en la revisión del plan nuevo también aparece y se puede aceptar", async ({ page, context }) => {
  await boot(page, context, { planCycleNumber: 2, routineCarry: { cycle: 2, fromCycle: 1, status: "kept", changes: [] } });
  const { from, to } = await seedHistory(page, { weeks: 2, mode: "swap" });
  await page.locator('[data-tab="entreno"]').click();
  await page.evaluate(() => render());
  const notice = page.locator(".routine-carry");
  await expect(notice).toContainText("Lo que vimos en tus entrenos");
  await notice.locator(".ci-insight").filter({ hasText: "Siempre cambias" }).getByRole("button", { name: "Aceptar", exact: true }).click();
  await expect(notice).not.toContainText("Siempre cambias");
  const ids = Object.values(await planIds(page)).flat();
  expect(ids).toContain(to); expect(ids).not.toContain(from);
});
