// REQ-410: al empezar otro plan se conserva la rutina de fuerza del anterior.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, collectConsoleErrors, completePrefs, profileFixture, daysFromToday } from "./helpers.js";

const lastPayload = (calls, table) => {
  const c = calls.filter((x) => x.table === table && x.method === "POST").at(-1);
  return c && (Array.isArray(c.payload) ? c.payload[0] : c.payload);
};
const strengthIds = (plan) => {
  const out = {};
  for (const week of plan.weeks) for (const s of week.sessions) {
    if (s.type !== "strength") continue;
    (out[s.role] ||= []).push(s.exercises.map((e) => e.exerciseId).join(","));
  }
  return out;
};

async function boot(page, context, prefs) {
  const errors = collectConsoleErrors(page);
  const mocks = await installMocks(context, { tables: { profiles: { row: profileFixture(prefs) } } });
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  await gotoApp(page);
  return { ...mocks, errors };
}
// Guarda en el ciclo 1 un plan cuya rutina es la plantilla con el orden invertido,
// para distinguirla de la que armaría un plan desde cero.
async function seedPreviousPlan(page) {
  return page.evaluate(async () => {
    const prefs = migrateProfilePrefs(profile.prefs);
    const expected = trainingExpectedWeeks(prefs);
    const first = await generateTrainingWeek(expected[0], prefs, { fallbackOnly: true });
    first.week.sessions.forEach((s) => { if (s.type === "strength") s.exercises.reverse(); });
    const weeks = await buildRoutineWeeks(expected, prefs, first.week);
    const plan = { version: TRAINING_PLAN.VERSION, durationWeeks: resolvedPlanDuration(prefs), startDate: START, endDate: END, weeks };
    await ensurePlanVersion({ prefs, source: "activation", reason: "Plan anterior", validFrom: START, validTo: END, cycleNumber: 1, trainingPlan: plan });
    await pullPlanVersions();
    const out = {};
    for (const [role, r] of planStrengthRoutine(plan)) out[role] = r.ids;
    return out;
  });
}
async function restartPlan(page) {
  await page.locator("#profileBtn").click();
  await page.keyboard.press("Escape");
  const objetivo = page.locator("details#pfSecObjetivo");
  if (!(await objetivo.evaluate((d) => d.open))) await objetivo.locator("summary").click();
  await page.getByRole("button", { name: "Empezar de nuevo mi plan" }).click();
  const sheet = page.locator("#overlay");
  await sheet.locator("#restartDuration").selectOption("4");
  await sheet.getByRole("button", { name: "Revisar mis datos y empezar" }).click();
  await expect(page.locator("#ob_name")).toHaveValue("Bro de Pruebas");
  for (let i = 0; i < 6; i++) {
    if (await page.getByRole("button", { name: "Guardar mi plan" }).isVisible().catch(() => false)) break;
    await page.getByRole("button", { name: "Continuar" }).click();
  }
  for (const s of await page.locator('#app select[id^="ob_safety_"]').all()) await s.selectOption("no");
  const omni = page.locator("#ob_diet_pattern");
  if (await omni.count()) await omni.selectOption("omnivoro");
  const consent = page.locator("#ob_consent_core");
  if (await consent.count() && !(await consent.isChecked())) await consent.check();
  await page.getByRole("button", { name: "Guardar mi plan" }).click();
  await expect(page.locator("#tabs")).toContainText("Hoy", { timeout: 20_000 });
}
const basePrefs = (extra = {}) => completePrefs({ planStartDate: daysFromToday(-30), planEndDate: daysFromToday(-30 + 69), restartNudgeDismissedAt: new Date().toISOString(), ...extra });

for (const width of [390, 1280]) test(`REQ-410: el ciclo nuevo conserva la rutina y la del coach (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 900 });
  const routine = { cycle: 1, start: daysFromToday(-20), end: daysFromToday(39), style: "mixed", sessions: [] };
  const { calls, errors } = await boot(page, context, basePrefs({ weeklyRoutine: routine }));
  const previous = await seedPreviousPlan(page);
  expect(Object.keys(previous).length).toBeGreaterThan(0);
  const paidBefore = calls.filter((c) => c.table === "/api/claude").length;
  await restartPlan(page);

  const prefs = lastPayload(calls, "profiles").prefs;
  expect(Number(prefs.planCycleNumber)).toBe(2);
  expect(prefs.routineCarry).toMatchObject({ cycle: 2, fromCycle: 1, status: "kept", changes: [] });
  expect(prefs.weeklyRoutine).toMatchObject({ cycle: 2, start: prefs.planStartDate, end: prefs.planEndDate });
  // Mismos ejercicios, en el mismo orden, en todas las semanas del plan nuevo; sin consultar al coach.
  const version = calls.filter((c) => c.table === "plan_versions" && c.method === "POST")
    .map((c) => (Array.isArray(c.payload) ? c.payload[0] : c.payload))
    .filter((row) => Number(row.cycle_number) === 2 && row.snapshot?.trainingPlan).at(-1);
  expect(version).toBeTruthy();
  const ids = strengthIds(version.snapshot.trainingPlan);
  for (const [role, list] of Object.entries(ids)) {
    expect(new Set(list).size, role).toBe(1);
    if (previous[role]) expect(list[0], role).toBe(previous[role].join(","));
  }
  // El menú del ciclo nuevo puede consultar al coach; el entreno no.
  const actions = calls.filter((c) => c.table === "/api/claude").slice(paidBefore).map((c) => String(c.payload?.action || c.payload?.quota?.action || JSON.stringify(c.payload).match(/"action":"([^"]+)"/)?.[1] || ""));
  expect(actions.filter((a) => /training/.test(a)), actions.join(" ")).toEqual([]);

  // Entreno lo dice y ofrece cambiar.
  await page.locator('[data-tab="entreno"]').click();
  const notice = page.locator("#app .routine-carry");
  await expect(notice).toContainText("Mantienes tu rutina");
  await expect(notice.getByRole("button", { name: "Cambiar ejercicios" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await notice.getByRole("button", { name: "Entendido" }).click();
  await expect(page.locator("#app .routine-carry")).toHaveCount(0);
  expect(lastPayload(calls, "profiles").prefs.routineCarry.status).toBe("ack");
  expect(errors).toEqual([]);
});

test("REQ-410: con equipo distinto solo cambian los incompatibles, con aviso", async ({ page, context }) => {
  const { errors } = await boot(page, context, basePrefs({ planCycleNumber: 2 }));
  const result = await page.evaluate(() => {
    const prefs = migrateProfilePrefs(profile.prefs);
    const expected = trainingExpectedWeeks(prefs);
    const spec = expected.flatMap((w) => w.sessions).find((s) => s.type === "strength");
    const allowed = new Set(spec.allowedExerciseIds);
    const keep = spec.allowedExerciseIds.slice(0, 3);
    // Un ejercicio de su mismo músculo que hoy no está permitido en esa sesión.
    const muscle = EXERCISE_SUBSTITUTION.primaryMuscle(exerciseBySlug(keep[0], true));
    const gone = exerciseCatalog(true).find((ex) => !allowed.has(ex.slug) && EXERCISE_SUBSTITUTION.primaryMuscle(ex) === muscle);
    const old = [gone.slug, ...keep];
    PLAN_VERSIONS.push({ cycle_number: 1, version_number: 1, status: "active",
      snapshot: { trainingPlan: { weeks: [{ sessions: [{ type: "strength", role: spec.role, name: "Antes", exercises: old.map((id) => ({ exerciseId: id })) }] }] } } });
    const carry = carriedStrengthRoutine(expected);
    const ids = carry.base.get(spec.role).ids;
    return { ids, keep, gone: gone.name, changes: carry.changes, allowed: ids.every((id) => allowed.has(id)),
      sameMuscle: EXERCISE_SUBSTITUTION.primaryMuscle(exerciseBySlug(ids[0], true)) === muscle };
  });
  expect(result.ids.slice(1)).toEqual(result.keep);
  expect(result.allowed).toBe(true);
  expect(result.sameMuscle).toBe(true);
  expect(result.changes).toHaveLength(1);
  expect(result.changes[0].from).toBe(result.gone);
  expect(result.changes[0].to).toBeTruthy();
  await page.evaluate((changes) => { profile.prefs.routineCarry = { cycle: cycleNumber(), fromCycle: 1, status: "kept", changes }; }, result.changes);
  await page.locator('[data-tab="entreno"]').click();
  const notice = page.locator("#app .routine-carry");
  await expect(notice).toContainText(`${result.changes[0].from} → ${result.changes[0].to}`);
  await notice.getByRole("button", { name: "Cambiar ejercicios" }).click();
  await expect(page.locator("#overlay")).toContainText("Preparar mi plan de entrenamiento");
  expect(errors).toEqual([]);
});

test("REQ-410: el primer plan y un plan sin historial no traen rutina", async ({ page, context }) => {
  const { errors } = await boot(page, context, basePrefs());
  expect(await page.evaluate(() => [carriedStrengthRoutine(trainingExpectedWeeks(profile.prefs)), routineCarryNoticeHtml()])).toEqual([null, ""]);
  expect(errors).toEqual([]);
});

test("REQ-414: la rutina que pasa al plan nuevo lleva los cambios que la persona aceptó", async ({ page, context }) => {
  await boot(page, context, basePrefs({ planCycleNumber: 2 }));
  const previous = await seedPreviousPlan(page);
  const out = await page.evaluate((routine) => {
    const role = Object.keys(routine)[0], ids = routine[role];
    const spec = trainingExpectedWeeks(migrateProfilePrefs(profile.prefs)).flatMap((w) => w.sessions).find((s) => s.role === role);
    const to = spec.allowedExerciseIds.find((id) => !ids.includes(id));
    const carried = () => carriedStrengthRoutine(trainingExpectedWeeks(migrateProfilePrefs(profile.prefs)));
    const change = { type: "swap", from: ids[0], to, at: addDays(todayStr(), -60) };
    profile.prefs.trainingImprovements = [{ ...change, answer: "declined" }];
    const declined = carried().base.get(role).ids;
    profile.prefs.trainingImprovements = [{ ...change, answer: "accepted" }];
    const accepted = carried();
    return { ids, to, declined, accepted: accepted.base.get(role).ids, changes: accepted.changes };
  }, previous);
  expect(out.declined).toEqual(out.ids);
  expect(out.accepted).toEqual([out.to, ...out.ids.slice(1)]);
  expect(out.changes).toEqual([]);
});
