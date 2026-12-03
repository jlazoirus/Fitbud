// Journey (c): iniciar y completar una sesión de entreno con el reproductor.
// Cubre la regresión de REQ-92: la sesión trae calentamiento + bloque principal
// + vuelta a la calma (no solo calentamiento/cierre).
// El plan decide la sesión del día (y puede incluir bloque de cardio), así que
// el test lee el total de bloques de la UI y completa los que haya.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, startGuidedSession, completeTimedBlock, completePrefs, registerRemainingSets, registerAllStrength, workoutMore } from "./helpers.js";

// REQ-417: una serie a la vez. Registra `count` series con un toque cada una y
// salta el descanso que corre después de cada una.
async function registerSets(page, count) {
  for (let i = 0; i < count; i++) {
    await page.getByRole("button", { name: "Registrar serie", exact: true }).click();
    const skip = page.getByRole("button", { name: "Saltar descanso", exact: true });
    if (await skip.isVisible().catch(() => false)) await skip.click();
  }
}
const setPills = (page) => page.locator("#app .set-track .set-pill:not(.add)");

test.describe("Entreno", () => {
  test("sesión guiada completa: todos los bloques registrados y cierre guardado", async ({ page, context }) => {
    const { calls } = await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();

    const app = page.locator("#app");
    // Hoy es día de entreno (el fixture lo garantiza) con sesión de fuerza en gimnasio
    await expect(app).toContainText(/Gimnasio ·/);
    await expect(app).toContainText(/ejercicios guiados/i);
    // REQ-174: antes de empezar se ve la dosis de cada ejercicio
    await expect(app).toContainText(/Qué vas a hacer hoy · \d+ ejercicios · \d+ series/);
    await expect(app.locator(".plan-row:not(.plan-timed) .plan-dose").first()).toContainText(/\d+ × /);

    // Arrancar el reproductor
    await startGuidedSession(page);
    await expect(app).toContainText(/ejercicios hechos 0\/\d+/i);

    // REQ-92: la sesión empieza con calentamiento y el total de bloques cubre
    // calentamiento + ejercicios + vuelta a la calma (mínimo 5 bloques).
    await expect(app).toContainText(/CALENTAMIENTO/i);
    const text = await app.innerText();
    const totalBloques = Number((text.match(/ejercicios hechos 0\/(\d+)/i) || [])[1]);
    expect(totalBloques).toBeGreaterThanOrEqual(5);

    // Completar cada bloque como usuario: series en los de fuerza,
    // "Ya calenté"/"Ya terminé" (REQ-212) o "Marcar completado" en los bloques de tiempo.
    let sawStrengthBlock = false;
    for (let bloque = 0; bloque < totalBloques; bloque++) {
      const finalizar = page.getByRole("button", { name: "Finalizar y guardar entreno" });
      if (await finalizar.isVisible().catch(() => false)) break;

      const registrar = page.getByRole("button", { name: "Registrar serie", exact: true });
      if (await registrar.isVisible().catch(() => false)) {
        sawStrengthBlock = true;
        const n = await setPills(page).count();
        expect(n).toBeGreaterThanOrEqual(2); // un ejercicio de fuerza tiene ≥2 series
        // REQ-417: una serie por pantalla y un solo toque para registrarla.
        for (let s = 1; s <= n; s++) {
          await expect(app.locator(".set-focus-n")).toContainText(`Serie ${s} de ${n}`);
          await expect(app.locator(".set-focus input")).toHaveCount(3); // carga, repeticiones y esfuerzo (plegado)
          await expect(app.locator(".set-effort")).not.toHaveAttribute("open", /.*/);
          await registrar.click();
          const rest = page.locator(".rest-screen");
          if (s < n) await expect(rest.locator(".rest-next")).toContainText(`Serie ${s + 1} de ${n}`);
          if (await rest.isVisible().catch(() => false)) await page.getByRole("button", { name: "Saltar descanso" }).click();
        }
      } else {
        await completeTimedBlock(page);
      }
      await expect(app).toContainText(new RegExp(`ejercicios hechos ${bloque + 1}\\/${totalBloques}(?!\\d)`, "i"));
    }
    expect(sawStrengthBlock, "la sesión debe incluir bloques de fuerza (REQ-92)").toBe(true);
    await expect(app).toContainText(new RegExp(`ejercicios hechos ${totalBloques}\\/${totalBloques}(?!\\d)`, "i"));

    // Cierre: cuestionario de sensaciones y guardado
    await expect(app).toContainText(/Ya registraste todos los ejercicios/i);
    await page.getByRole("button", { name: "Finalizar y guardar entreno" }).click();
    const overlay = page.locator("#overlay");
    const selects = overlay.locator("select");
    await expect(selects.first()).toBeVisible();
    await selects.nth(0).selectOption({ label: "No" });
    await selects.nth(1).selectOption({ label: "Adecuada" });
    await overlay.getByRole("button", { name: "Guardar resultado" }).click();

    // La sesión quedó cerrada: el reproductor ya no está en curso
    await expect(app).not.toContainText("Finalizar y guardar entreno");
    await expect(app).not.toContainText(/En curso ·/);

    // El progreso se persistió por acción (day_log recibe upserts durante la sesión)
    const dayWrites = calls.filter((c) => c.table === "day_log" && c.method === "POST").length;
    expect(dayWrites).toBeGreaterThan(totalBloques - 1);

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("REQ-244: la duración cuenta el tiempo en segundo plano; una sesión olvidada queda en pausa", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    await startGuidedSession(page);
    const app = page.locator("#app");
    await expect(app).toContainText(/ejercicios hechos 0\/\d+/i);

    // Sale de la app sin pausar: dispara los listeners reales de visibilitychange.
    const setHidden = (hidden) => page.evaluate((h) => {
      Object.defineProperty(document, "hidden", { value: h, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    // Retrocede los instantes guardados para simular minutos u horas fuera.
    const shift = (field, ms) => page.evaluate(([f, d]) => {
      const execution = S.days[todayStr()].workoutExecution;
      execution[f] = new Date(Date.parse(execution[f]) - d).toISOString();
    }, [field, ms]);
    const read = () => page.evaluate(() => {
      const execution = S.days[todayStr()].workoutExecution;
      return { status: execution.status, awayAt: execution.awayAt, elapsed: WORKOUT_PLAYER.elapsedSeconds(execution, Date.now()) };
    });

    // 1) 15 minutos fuera (descanso mirando el móvil, otra app): cuentan.
    await setHidden(true);
    expect((await read()).awayAt, "al salir se anota cuándo").toBeTruthy();
    await shift("resumedAt", 15 * 60 * 1000);
    await shift("awayAt", 15 * 60 * 1000);
    await setHidden(false);
    let state = await read();
    expect(state.status).toBe("in_progress");
    expect(state.awayAt).toBeNull();
    expect(state.elapsed).toBeGreaterThanOrEqual(15 * 60);
    await expect(app.locator(".player-clock")).toContainText(/^15:0\d$/);

    // 2) Se olvida la sesión 3 horas: al volver queda en pausa donde se dejó.
    await setHidden(true);
    await shift("resumedAt", 3 * 3600 * 1000);
    await shift("awayAt", 3 * 3600 * 1000);
    await setHidden(false);
    state = await read();
    expect(state.status).toBe("paused");
    expect(state.elapsed, "no suma las 3 horas fuera").toBeLessThan(16 * 60);
    expect(state.elapsed).toBeGreaterThanOrEqual(15 * 60);
    await expect(page.getByRole("button", { name: /Reanudar/ }).first()).toBeVisible();

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("REQ-163: una sesión abandonada 'en curso' no cuenta como entreno hecho para la racha", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();

    const app = page.locator("#app");
    await startGuidedSession(page);
    await expect(app).toContainText(/ejercicios hechos 0\/\d+/i);

    // Omite UN bloque (calentamiento, siempre el primero; REQ-236: tras elegir
    // hacerlo) y ABANDONA — nunca "Finalizar y guardar entreno" ni "Terminar antes".
    await page.getByRole("button", { name: "Sí, calentar" }).click();
    await page.getByRole("button", { name: "Omitir bloque" }).click();

    // El propio "Resumen" del día debe seguir mostrando "En curso" para
    // entrenamiento: la sesión no cerró (completed/partial).
    await expect(app).toContainText("En curso");

    const result = await page.evaluate(() => ({
      trainingDayResult: trainingDayResult(todayStr()),
      trainCur: streakStats().trainCur,
    }));
    expect(result.trainingDayResult, "una sesión in_progress abandonada no debe contar como 'hecho'").toBe("missed");
    expect(result.trainCur, "trainCur no debe subir por una sesión abandonada sin cerrar").toBe(0);

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
  // REQ-185: recorre la sesión dejando UNA serie prescrita sin marcar en el primer
  // ejercicio de fuerza y una serie extra sin hacer en el segundo.
  async function runSessionLeavingOneSet(page) {
    const app = page.locator("#app");
    await startGuidedSession(page);
    const text = await app.innerText();
    const total = Number((text.match(/ejercicios hechos 0\/(\d+)/i) || [])[1]);
    let strength = 0;
    let firstExercise = "";
    for (let bloque = 0; bloque < total; bloque++) {
      const registrar = page.getByRole("button", { name: "Registrar serie", exact: true });
      if (await registrar.isVisible().catch(() => false)) {
        strength++;
        // Al pasar de ejercicio corre el descanso entre ejercicios: se salta.
        const skip = page.getByRole("button", { name: "Saltar descanso", exact: true });
        if (await skip.isVisible().catch(() => false)) await skip.click();
        const siguiente = page.getByRole("button", { name: "Siguiente ejercicio" });
        const n = await setPills(page).count();
        if (strength === 1) {
          firstExercise = (await app.locator(".player-step h3").first().innerText()).trim();
          await registerSets(page, n - 1);
          await siguiente.click();
          const overlay = page.locator("#overlay");
          await expect(overlay).toContainText("Te queda 1 serie sin marcar");
          await overlay.getByRole("button", { name: "Seguir sin registrarla" }).click();
        } else if (strength === 2) {
          // Una serie extra sin hacer no cuenta como pendiente.
          await page.getByRole("button", { name: "Añadir serie", exact: true }).click();
          await expect(setPills(page)).toHaveCount(n + 1);
          await registerSets(page, n);
          await expect(app.locator(".set-focus-n")).toContainText("extra");
          await siguiente.click();
        } else {
          await registerRemainingSets(page);
        }
      } else {
        await completeTimedBlock(page);
      }
      await expect(app).toContainText(new RegExp(`ejercicios hechos ${bloque + 1}\\/${total}(?!\\d)`, "i"));
    }
    expect(strength).toBeGreaterThanOrEqual(2);
    return firstExercise;
  }
  async function answerAndSave(page) {
    const overlay = page.locator("#overlay");
    await overlay.locator("#finishPain").selectOption({ label: "No" });
    await overlay.locator("#finishDifficulty").selectOption({ label: "Adecuada" });
    await overlay.getByRole("button", { name: "Guardar resultado" }).click();
  }

  test("REQ-185: la serie sin marcar se marca desde el cierre y la sesión queda completada", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");

    const firstExercise = await runSessionLeavingOneSet(page);
    await page.getByRole("button", { name: "Finalizar y guardar entreno" }).click();
    const overlay = page.locator("#overlay");
    // El modal dice qué falta (y no cuenta la serie extra sin hacer).
    await expect(overlay).toContainText("Falta 1 serie por marcar");
    await expect(overlay.locator(".finish-pending li")).toHaveText([new RegExp(`^${firstExercise} · Serie \\d+$`)]);
    await overlay.locator("#finishPain").selectOption({ label: "No" });
    await overlay.getByRole("button", { name: "Marcarla como hecha" }).click();
    await expect(overlay).not.toContainText("por marcar");
    await expect(overlay.locator("#finishPain")).toHaveValue("none"); // conserva lo respondido
    await expect(overlay.locator("h3")).toHaveText("Finalizar entreno");
    await answerAndSave(page);

    await expect(app).toContainText("Entreno completado");
    const sets = (await app.innerText()).match(/(\d+)\/(\d+)\s*series registradas/);
    expect(sets && sets[1]).toBe(sets && sets[2]);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("REQ-185: una sesión guardada parcial por una serie sin marcar se puede corregir", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");

    await runSessionLeavingOneSet(page);
    await page.getByRole("button", { name: "Finalizar y guardar entreno" }).click();
    await answerAndSave(page);
    await expect(app).toContainText("Entreno parcial");

    // Antes no había salida: 0 bloques pendientes ⇒ sin "Continuar entreno".
    await page.getByRole("button", { name: "Marcar 1 serie sin registrar" }).click();
    // REQ-417: la serie que falta queda en foco; registrarla cierra el ejercicio.
    await page.getByRole("button", { name: "Registrar serie", exact: true }).click();
    await page.getByRole("button", { name: "Finalizar y guardar entreno" }).click();
    await expect(page.locator("#overlay")).not.toContainText("por marcar");
    await answerAndSave(page);
    await expect(app).toContainText("Entreno completado");
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
  test("REQ-186: el descanso no se congela si un guardado anterior responde tarde", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    await completeTimedBlock(page);
    await expect(page.getByRole("button", { name: "Siguiente ejercicio" })).toBeVisible();

    // Registrar una serie guarda la serie y su descanso. Con red irregular un
    // guardado puede responder después del siguiente: se retrasa solo el primero.
    let delayed = false;
    await context.route("**/rest/v1/day_log*", async (route) => {
      if (route.request().method() === "POST" && !delayed) {
        delayed = true;
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      await route.fallback();
    });
    await page.getByRole("button", { name: "Registrar serie", exact: true }).click();
    const timer = app.locator(".workout-timer-value");
    await expect(timer).toBeVisible();
    const start = (await timer.innerText()).trim();

    await page.waitForTimeout(3500);
    expect(delayed).toBe(true);
    const state = await page.evaluate(() => {
      const ex = normalizedWorkoutExecution(current);
      return { timer: !!(ex && ex.timer), setDone: ex.steps[ex.currentStep].sets[0].done };
    });
    expect(state.setDone).toBe(true);
    expect(state.timer, "el estado no debe perder el descanso en curso").toBe(true);
    await expect(timer).not.toHaveText(start); // la cuenta atrás sigue bajando
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
  test("REQ-186: al volver a primer plano el descanso refleja el tiempo real aunque los intervalos se hayan suspendido", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    await page.clock.install();
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    await completeTimedBlock(page);
    await page.getByRole("button", { name: "Registrar serie", exact: true }).click();
    await expect(app.locator(".workout-timer-value")).toBeVisible();
    const restSeconds = await page.evaluate(() => normalizedWorkoutExecution(current).timer.totalSeconds);

    // Pantalla bloqueada: ningún intervalo corre, pero el reloj real avanza.
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 1000);
    await page.clock.setSystemTime(now + (restSeconds + 30) * 1000);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: false, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    // Sin avanzar ningún intervalo, la vuelta ya cerró el descanso.
    await expect(app.locator(".workout-timer-value")).toHaveCount(0);
    await expect(app.locator(".rest-screen")).toHaveCount(0);
    expect(await page.evaluate(() => normalizedWorkoutExecution(current).timer)).toBeNull();
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
  test("REQ-187: al terminar un ejercicio corre el descanso entre ejercicios (2:00 por defecto)", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await expect(app).toContainText("Entre ejercicios: 2 min de descanso");
    await startGuidedSession(page);
    await completeTimedBlock(page);

    const registrar = page.getByRole("button", { name: "Registrar serie", exact: true });
    const rest = page.locator(".rest-screen");
    const timerValue = rest.locator(".workout-timer-value");
    const skip = rest.getByRole("button", { name: "Saltar descanso" });
    const n = await setPills(page).count();
    const ejercicio1 = (await app.locator(".player-step h3").first().innerText()).trim();
    for (let s = 0; s < n - 1; s++) {
      await registrar.click();
      await expect(rest).toContainText("Descanso"); // entre series, como antes
      await expect(rest).not.toContainText("entre ejercicios");
      await skip.click();
    }
    await registrar.click();
    // Última serie: el ejercicio queda hecho y arranca el descanso entre
    // ejercicios con 2:00, que ya dice cuál sigue.
    await expect(rest).toContainText("Descanso entre ejercicios");
    await expect(timerValue).toHaveText(/^(02:00|01:5\d)$/);
    const ejercicio2 = await page.evaluate(() => { const ex = normalizedWorkoutExecution(current); return workoutStepName(ex.steps[ex.currentStep]); });
    expect(ejercicio2).not.toBe(ejercicio1);
    await expect(rest.locator(".rest-next")).toContainText(ejercicio2);
    await expect(rest.locator(".rest-next")).toContainText(/Serie 1 de \d/);
    await page.waitForTimeout(1500);
    await expect(timerValue).toHaveText(/^01:5\d$/);

    // Al saltarlo se ve el ejercicio 2; su primera serie arranca el descanso entre series.
    await skip.click();
    await expect(app.locator(".player-step h3").first()).toHaveText(ejercicio2);
    await registrar.click();
    await expect(rest).not.toContainText("entre ejercicios");
    await expect(rest).toContainText("Descanso");

    // ±15 s ajustan el descanso; saltarlo lo quita.
    const before = await page.evaluate(() => WORKOUT_PLAYER.timerRemaining(normalizedWorkoutExecution(current).timer, Date.now()));
    await rest.getByRole("button", { name: "+15 s" }).click();
    await rest.getByRole("button", { name: "+15 s" }).click();
    await rest.getByRole("button", { name: "−15 s" }).click();
    const after = await page.evaluate(() => WORKOUT_PLAYER.timerRemaining(normalizedWorkoutExecution(current).timer, Date.now()));
    expect(after - before).toBeGreaterThanOrEqual(13);
    expect(after - before).toBeLessThanOrEqual(15);
    await skip.click();
    await expect(rest).toHaveCount(0);

    // Tras el último ejercicio de fuerza no arranca ningún descanso entre ejercicios.
    for (;;) {
      if (!(await registrar.isVisible().catch(() => false))) break;
      const isLast = await page.evaluate(() => {
        const ex = normalizedWorkoutExecution(current);
        return !ex.steps.some((step, i) => i !== ex.currentStep && step.type === "strength" && step.status === "pending");
      });
      await registerRemainingSets(page, { keepLastRest: true });
      if (isLast) {
        expect(await page.evaluate(() => normalizedWorkoutExecution(current).timer)).toBeNull();
        await expect(rest).toHaveCount(0);
        break;
      }
      await expect(rest).toContainText("Descanso entre ejercicios");
      await skip.click();
    }
    expect(await page.evaluate(() => normalizedWorkoutExecution(current).timer)).toBeNull();
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-235 (Jonathan): la sesión no arranca en seco; 3, 2, 1 antes de que corra el reloj.
test.describe("Cuenta atrás", () => {
  test("al iniciar hay 3 s de aviso, se puede cancelar o saltar", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    const start = page.getByRole("button", { name: "Iniciar entreno" }).last();
    const countdown = page.locator("#workoutCountdown");
    const hasExecution = () => page.evaluate(() => !!dayState(current).workoutExecution);

    // Cancelar no crea la sesión.
    await start.click();
    await expect(countdown).toBeVisible();
    await expect(countdown).toContainText("Prepárate");
    // REQ-236: el calentamiento es opcional y se pregunta después; no se anuncia.
    await expect(countdown).not.toContainText("Empiezas con");
    await expect(countdown.locator(".countdown-n")).toHaveText("3");
    expect(await hasExecution()).toBe(false);
    await countdown.getByRole("button", { name: "Cancelar" }).click();
    await expect(countdown).toHaveCount(0);
    await page.waitForTimeout(3500);
    expect(await hasExecution()).toBe(false);

    // Dejarla correr: 3, 2, 1 y recién entonces arranca el reloj.
    await start.click();
    const t0 = Date.now();
    await expect(countdown.locator(".countdown-n")).toHaveText("2");
    await expect(countdown.locator(".countdown-n")).toHaveText("1");
    expect(await hasExecution()).toBe(false);
    await expect(countdown).toHaveCount(0, { timeout: 3000 });
    expect(Date.now() - t0).toBeGreaterThanOrEqual(2500);
    await expect(app).toContainText(/ejercicios hechos 0\/\d+/i);
    await expect(app.locator(".player-clock")).toHaveText(/^00:0[0-2]$/);

    // "Empezar ya" la salta.
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Descartar" }).click();
    await expect(start).toBeVisible();
    await start.click();
    await countdown.getByRole("button", { name: "Empezar ya" }).click();
    await expect(countdown).toHaveCount(0);
    await expect(app).toContainText(/ejercicios hechos 0\/\d+/i);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-232 (feedback de Claudia): al hacer un ejercicio se ve con qué carga se
// hizo la última vez, sin tener que recordarlo.
test.describe("Última carga", () => {
  test("el ejercicio muestra lo registrado la semana pasada y el resumen previo la carga", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await expect(app).toContainText(/Qué vas a hacer hoy/);

    // La semana pasada hizo el primer ejercicio de hoy con 40 y 42,5 kg.
    const slug = await page.evaluate(() => {
      const step = workoutPrescription(current).steps.find((item) => item.type === "strength");
      const past = addDays(current, -7);
      S.days[past] = { ...(S.days[past] || {}), workoutExecution: { status: "completed", steps: [{
        type: "strength", exerciseSlug: step.exerciseSlug, unit: step.unit,
        sets: [{ done: true, reps: 8, load: "40", rpe: 8 }, { done: true, reps: 7, load: "42.5", rpe: 9 }],
      }] } };
      render();
      return step.exerciseSlug;
    });
    expect(slug).toBeTruthy();
    // REQ-418: cada ejercicio de la vista previa dice cómo le fue la última vez.
    await expect(app.locator(".wk-ex .plan-last").first()).toHaveText("La última vez: 40 kg × 8, 42.5 kg × 7");

    await startGuidedSession(page);
    await completeTimedBlock(page);
    const last = app.locator(".last-perf");
    await expect(last).toContainText(/Última vez · \S{3} \d+ \S{3}/);
    await expect(last.locator("b")).toHaveText("40 kg × 8, 42.5 kg × 7");
    await expect(last).toContainText("esfuerzo 8-9/10");

    // Hoy registra 45 kg; el siguiente ejercicio (sin historial) invita a anotar la carga.
    await app.locator('input[aria-label^="Carga, serie 1"]').fill("45");
    await app.locator('input[aria-label^="Carga, serie 1"]').blur();
    expect(await page.evaluate(() => normalizedWorkoutExecution(current).steps.find((s) => s.type === "strength").sets[0].load)).toBe("45");
    const first = (await app.locator(".player-step h3").innerText()).trim();
    await registerRemainingSets(page);
    await expect(app.locator(".player-step h3")).not.toHaveText(first);
    await expect(app.locator(".player-step")).not.toContainText("Última vez");
    await expect(app.locator(".last-perf-hint")).toBeVisible();
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-337 (Jonathan): al repetir una rutina, peso y repeticiones vienen
// precargados en las series, no solo como recordatorio encima.
test.describe("Series precargadas", () => {
  test("las series pendientes llegan con lo que toca hoy; lo escrito se respeta y al sustituir cambia", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await expect(app).toContainText(/Qué vas a hacer hoy/);

    // La semana pasada: 2 series del primer ejercicio (8 × 40 kg, 7 × 42.5 kg).
    await page.evaluate(() => {
      const step = workoutPrescription(current).steps.find((item) => item.type === "strength");
      const past = addDays(current, -7);
      S.days[past] = { ...(S.days[past] || {}), workoutExecution: { status: "completed", steps: [{
        type: "strength", exerciseSlug: step.exerciseSlug, unit: step.unit,
        sets: [{ done: true, reps: 8, load: "40", rpe: 8 }, { done: true, reps: 7, load: "42.5", rpe: 9 }],
      }] } };
      render();
    });
    await startGuidedSession(page);
    await completeTimedBlock(page);

    const reps = (n) => app.locator(`input[aria-label^="Repeticiones, serie ${n}"]`);
    const load = (n) => app.locator(`input[aria-label^="Carga, serie ${n}"]`);
    const rpe = (n) => app.locator(`input[aria-label^="Esfuerzo del 1 al 10, serie ${n}"]`);
    const sets = () => page.evaluate(() => normalizedWorkoutExecution(current).steps.find((s) => s.type === "strength").sets.map((x) => [x.done, x.reps, x.load, x.rpe]));
    // REQ-409: lo que toca hoy, no lo de la última vez. 8 y 7 repeticiones dentro del
    // rango → misma carga y una repetición más. REQ-417: se ve solo la serie en curso.
    await expect(app.locator(".perf-today")).toContainText("Hoy");
    await expect(app.locator(".perf-today b")).toHaveText("40 kg × 9");
    await expect(app.locator(".perf-today")).toContainText("Misma carga, busca una repetición más");
    await expect(app.locator(".perf-today")).not.toContainText(/RPE|RIR/);
    await expect(reps(1)).toHaveValue("9");
    await expect(load(1)).toHaveValue("40");
    await expect(rpe(1)).toHaveValue("");
    await expect(reps(2)).toHaveCount(0);
    // Las demás ya traen lo suyo: una tercera (hoy hay más que la última vez) parte de la última.
    expect((await sets()).slice(0, 3)).toEqual([[false, 9, "40", null], [false, 8, "42.5", null], [false, 8, "42.5", null]]);

    // Un toque registra lo precargado; el esfuerzo no anotado queda vacío.
    await page.getByRole("button", { name: "Registrar serie", exact: true }).click();
    expect((await sets())[0]).toEqual([true, 9, "40", null]);
    await page.getByRole("button", { name: "Saltar descanso" }).click();
    await expect(reps(2)).toHaveValue("8");
    await expect(load(2)).toHaveValue("42.5");

    // Lo que escribe el usuario se queda aunque se vuelva a pintar.
    await load(2).fill("45");
    await load(2).blur();
    await page.evaluate(() => render());
    await expect(load(2)).toHaveValue("45");

    // Al sustituir el ejercicio (sin historial) lo precargado se limpia; lo escrito se queda.
    await page.evaluate(() => {
      const ex = normalizedWorkoutExecution(current);
      const step = ex.steps.find((s) => s.type === "strength");
      const other = exerciseCatalog(false).find((e) => e.slug !== step.exerciseSlug && e.discipline !== "walking" && ["gym", "strength", "bodyweight"].includes(e.discipline) && !Object.values(S.days).some((d) => d && d.workoutExecution && (d.workoutExecution.steps || []).some((x) => x.exerciseSlug === e.slug)));
      applyExerciseSubstitution(current, other.slug);
    });
    await expect(load(2)).toHaveValue("45");
    expect((await sets())[2][2]).toBe("");
    // Y la serie hecha con el ejercicio anterior no le pasa su carga.
    await page.evaluate(() => { const ex = normalizedWorkoutExecution(current); const st = ex.steps.find((s) => s.type === "strength"); st.sets[1].load = ""; st.sets[1].prefilled = {}; persistWorkoutExecution(current, ex, true); });
    await expect(load(2)).toHaveValue("");
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-236 (Jonathan): calentamiento y vuelta a la calma no se asignan por defecto.
test.describe("Bloques opcionales", () => {
  test("'Ahora no' salta calentamiento y vuelta a la calma y la sesión queda completada", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    const total = Number(((await app.innerText()).match(/ejercicios hechos 0\/(\d+)/i) || [])[1]);

    await page.getByRole("button", { name: "Ahora no" }).click();
    await expect(app).toContainText(new RegExp(`ejercicios hechos 0\\/${total - 1}(?!\\d)`, "i"));
    await expect(page.getByRole("button", { name: "Siguiente ejercicio" })).toBeVisible();
    await registerAllStrength(page);
    await expect(app.locator(".optional-offer")).toContainText("¿Quieres cerrar con unos minutos suaves?");
    await page.getByRole("button", { name: "Ahora no" }).click();
    await expect(app).toContainText(new RegExp(`ejercicios hechos ${total - 2}\\/${total - 2}(?!\\d)`, "i"));

    await page.getByRole("button", { name: "Finalizar y guardar entreno" }).click();
    const overlay = page.locator("#overlay");
    await expect(overlay.locator("h3")).toHaveText("Finalizar entreno");
    await overlay.locator("#finishPain").selectOption({ label: "No" });
    await overlay.locator("#finishDifficulty").selectOption({ label: "Adecuada" });
    await overlay.getByRole("button", { name: "Guardar resultado" }).click();
    await expect(app).toContainText("Entreno completado");
    await expect(app.locator(".player-summary")).toContainText(/0\s*ejercicios omitidos/);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  // REQ-250 (Jonathan): elegir el calentamiento y luego "Omitir bloque" dejaba
  // la sesión "parcial" con 16/16 series hechas.
  test("omitir un calentamiento ya elegido no deja la sesión parcial; una guardada así se corrige", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    const total = Number(((await app.innerText()).match(/ejercicios hechos 0\/(\d+)/i) || [])[1]);

    await page.getByRole("button", { name: "Sí, calentar" }).click();
    await page.getByRole("button", { name: "Omitir bloque" }).click();
    await expect(app).toContainText(new RegExp(`ejercicios hechos 0\\/${total - 1}(?!\\d)`, "i"));
    await registerAllStrength(page);
    await page.getByRole("button", { name: "Sí, hacerlo" }).click();
    await page.getByRole("button", { name: "Omitir bloque" }).click();
    await page.getByRole("button", { name: "Finalizar y guardar entreno" }).click();
    const overlay = page.locator("#overlay");
    await expect(overlay.locator("h3")).toHaveText("Finalizar entreno");
    await overlay.locator("#finishPain").selectOption({ label: "No" });
    await overlay.locator("#finishDifficulty").selectOption({ label: "Adecuada" });
    await overlay.getByRole("button", { name: "Guardar resultado" }).click();
    await expect(app).toContainText("Entreno completado");
    await expect(app.locator(".player-summary")).toContainText(/0\s*ejercicios omitidos/);

    // Una sesión guardada antes del arreglo: calentamiento "skipped" y parcial.
    await page.evaluate(() => {
      const st = dayState(current);
      st.workoutExecution.steps[0].status = "skipped";
      st.workoutExecution.status = "partial";
      st.workoutDone = false;
      commitDay(current); render();
    });
    await expect(app).toContainText("Entreno parcial");
    await expect(app.locator(".player-summary")).toContainText(/0\s*ejercicios omitidos/);
    await app.getByRole("button", { name: "Marcar como completada" }).click();
    await expect(app).toContainText("Entreno completado");
    expect(await page.evaluate(() => dayState(current).workoutDone)).toBe(true);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-239 (Jonathan): con la sesión en curso, el aviso, el plan y la tarjeta del
// entrenamiento solo ocupan espacio: van juntos en un desplegable cerrado.
test.describe("Sesión en curso", () => {
  test("el reproductor va primero y el resto queda en 'Plan y detalles de hoy'", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    // Antes de empezar se ve la línea del plan y la tarjeta del entrenamiento.
    const planLine = app.locator("button.wk-planline");
    const more = app.getByRole("button", { name: "Más opciones del entreno" });
    await expect(planLine).toBeVisible();
    await expect(more).toBeVisible();

    await startGuidedSession(page);
    const details = app.locator("details.wk-context");
    await expect(details).toHaveCount(1);
    await expect(details).not.toHaveAttribute("open", /.*/);
    await expect(planLine).toBeHidden();
    await expect(more).toBeHidden();
    // El reproductor queda justo después de la cabecera del día, antes del desplegable.
    const order = await page.evaluate(() => {
      const overview = document.querySelector("#app .player-overview");
      const ctx = document.querySelector("#app details.wk-context");
      return !!(overview && ctx && (overview.compareDocumentPosition(ctx) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    expect(order).toBe(true);

    // Abrirlo muestra lo de siempre y sigue abierto tras una acción del reproductor.
    await details.locator("summary").click();
    await expect(planLine).toBeVisible();
    await expect(more).toBeVisible();
    await page.getByRole("button", { name: "Ahora no" }).click();
    await expect(app.locator("details.wk-context")).toHaveAttribute("open", "");

    // Al descartar la sesión todo vuelve a su lugar.
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Descartar" }).click();
    await expect(app.locator("details.wk-context")).toHaveCount(0);
    await expect(planLine).toBeVisible();
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-241 (Jonathan): "Usar progresión" no cambiaba el ejercicio. Ahora pasa a
// otro ejercicio del catálogo (título e imagen), a una variante con nombre
// propio, o explica que solo toca subir la carga.
test.describe("Progresiones", () => {
  test("otro ejercicio, variante y solo carga", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    await page.getByRole("button", { name: "Ahora no" }).click();
    const setCurrent = (slug) => page.evaluate((s) => {
      const ex = normalizedWorkoutExecution(current);
      const step = currentWorkoutStep(ex);
      Object.assign(step, { exerciseSlug: s, originalExerciseSlug: s, variation: "standard" });
      persistWorkoutExecution(current, ex, true);
    }, slug);
    const title = app.locator(".player-title h3");
    const currentSlug = () => page.evaluate(() => currentWorkoutStep(normalizedWorkoutExecution(current)).exerciseSlug);

    // Otro ejercicio: Remo sentado → versión más fácil = Remo con banda (cambia título e imagen).
    await setCurrent("seated-cable-row");
    await expect(title).toHaveText("Remo sentado en polea");
    await app.getByRole("button", { name: "Usar versión más fácil" }).click();
    await expect(title).toHaveText("Remo con banda");
    expect(await currentSlug()).toBe("band-row");
    await expect(app.locator(".player-step .alert")).toContainText("en lugar de Remo sentado en polea");
    await expect(app.getByRole("button", { name: "Usar progresión" })).toHaveCount(0);
    await app.getByRole("button", { name: "Volver a Remo sentado en polea" }).click();
    await expect(title).toHaveText("Remo sentado en polea");
    expect(await currentSlug()).toBe("seated-cable-row");

    // Variante: Press de banca → "con pausa en el pecho" (mismo ejercicio, título nuevo).
    await setCurrent("bench-press");
    await app.getByRole("button", { name: "Usar progresión" }).click();
    await expect(title).toHaveText("Press de banca con pausa en el pecho");
    expect(await currentSlug()).toBe("bench-press");
    await app.getByRole("button", { name: "Volver a Press de banca" }).click();
    await expect(title).toHaveText("Press de banca");

    // Solo carga: Sentadilla búlgara → "Subir la carga" explica y no cambia nada.
    await setCurrent("bulgarian-split-squat");
    await expect(app.getByRole("button", { name: "Usar progresión" })).toHaveCount(0);
    await app.getByRole("button", { name: "Subir la carga" }).click();
    const overlay = page.locator("#overlay");
    await expect(overlay.locator("h3")).toHaveText("Cómo progresar");
    await expect(overlay).toContainText("Sentadilla búlgara con más carga");
    await overlay.getByRole("button", { name: "Entendido" }).click();
    await expect(title).toHaveText("Sentadilla búlgara");
    expect(await currentSlug()).toBe("bulgarian-split-squat");
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-247 (Jonathan): "Sustituir" proponía cualquier ejercicio del mismo patrón
// ("pull": dominadas para un face pull, jalón para un remo). Ahora solo los que
// trabajan el mismo músculo principal.
test.describe("Sustituir ejercicio", () => {
  test("solo propone ejercicios del mismo músculo principal", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    await page.getByRole("button", { name: "Ahora no" }).click();
    const setCurrent = (slug) => page.evaluate((s) => {
      const ex = normalizedWorkoutExecution(current);
      const step = currentWorkoutStep(ex);
      Object.assign(step, { exerciseSlug: s, originalExerciseSlug: s, variation: "standard" });
      persistWorkoutExecution(current, ex, true);
    }, slug);
    const overlay = page.locator("#overlay");
    const options = overlay.locator("button.opt b");

    await setCurrent("seated-cable-row");
    await app.getByRole("button", { name: "Sustituir", exact: true }).click();
    await expect(overlay).toContainText("mismo músculo principal (espalda media)");
    await expect(overlay.getByText("Remo con mancuernas y pecho apoyado", {exact:true})).toBeVisible();
    expect(await options.allTextContents()).toEqual(expect.arrayContaining(["Remo con banda", "Remo invertido", "Remo con mancuerna a una mano con apoyo"]));
    expect((await overlay.locator("button.opt .o-meta").allTextContents()).every(text=>text.includes("Músculo principal: Espalda media"))).toBe(true);
    await expect(overlay.locator("button.opt").first()).toContainText("Músculo principal: Espalda media");
    await overlay.locator("button.opt").first().click();
    await expect(app.locator(".player-title h3")).toHaveText("Remo con banda");

    await setCurrent("face-pull");
    await app.getByRole("button", { name: "Sustituir", exact: true }).click();
    await expect(overlay).toContainText("deltoides posterior");
    await expect(overlay.getByText("Apertura posterior en poleas altas", {exact:true})).toBeVisible();
    expect(await options.allTextContents()).toEqual(expect.arrayContaining(["Apertura de banda al frente", "Pájaros sentado con mancuernas", "Apertura inversa en máquina"]));
    const muscles=await overlay.locator("button.opt .o-meta").allTextContents();
    expect(muscles.every(text=>text.includes("Músculo principal: Deltoides posterior"))).toBe(true);
    await expect(overlay.locator(".alert")).toHaveCount(0);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  // Sathya (beta, 2026-10-23): cambiar un ejercicio por uno concreto que
  // estés buscando en la base (REQ-261).
  test("el buscador encuentra cualquier ejercicio del catálogo y lo pone en lugar del actual", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    await page.getByRole("button", { name: "Ahora no" }).click();
    await page.evaluate(() => {
      const ex = normalizedWorkoutExecution(current);
      Object.assign(currentWorkoutStep(ex), { exerciseSlug: "seated-cable-row", originalExerciseSlug: "seated-cable-row", variation: "standard" });
      persistWorkoutExecution(current, ex, true);
    });
    const overlay = page.locator("#overlay");
    const search = overlay.getByRole("searchbox", { name: "Buscar ejercicio" });

    // Otro músculo, sin tildes: "press banca" encuentra Press de banca.
    await app.getByRole("button", { name: "Sustituir", exact: true }).click();
    await search.fill("press banca");
    await expect(overlay.locator("#exercise-sub-suggestions")).toBeHidden();
    await expect(overlay.locator("#exercise-search-results button.opt b")).toHaveText(["Press de banca"]);
    await expect(overlay.locator("#exercise-search-results button.opt").first()).toContainText("Pecho · Gimnasio");
    await search.fill("zzz");
    await expect(overlay).toContainText("No encontramos “zzz”");
    await search.fill("");
    await expect(overlay.locator("#exercise-sub-suggestions")).toBeVisible();
    await search.fill("press banca");
    await overlay.locator("#exercise-search-results button.opt").first().click();
    await expect(app.locator(".player-title h3")).toHaveText("Press de banca");

    // De repeticiones a segundos: la plancha pasa a contarse en segundos.
    await app.getByRole("button", { name: "Sustituir", exact: true }).click();
    await search.fill("plancha frontal");
    await overlay.locator("#exercise-search-results button.opt").first().click();
    await expect(app.locator(".player-title h3")).toHaveText("Plancha frontal");
    await expect(app.locator(".set-focus-goal")).toContainText("Objetivo 30-45 s");
    await expect(app.locator(".set-field label").filter({ hasText: "Segundos" })).toHaveCount(1);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-240 (Jonathan): la demostración al final de las series quedaba escondida.
// REQ-417: se abre desde el chip «Técnica», junto a Sustituir y Molestia.
test.describe("Cómo se hace", () => {
  test("el chip Técnica abre la demostración y los pasos", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    await page.getByRole("button", { name: "Ahora no" }).click();

    const step = app.locator(".player-step");
    const name = (await step.locator(".player-title h3").innerText()).trim();
    await expect(step.locator(".exercise-card")).toHaveCount(0);
    const howto = step.locator(".player-chips").getByRole("button", { name: `Técnica: cómo se hace ${name}` });
    await expect(howto).toBeVisible();
    await expect(howto).toHaveText("▶ Técnica");
    await howto.click();
    const overlay = page.locator("#overlay");
    await expect(overlay.locator("h3")).toHaveText(name);
    await expect(overlay.locator(".guide-demo")).toHaveCount(1);
    expect(await overlay.locator(".exercise-steps li").count()).toBeGreaterThan(1);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-237 (Jonathan): la tarjeta "3-1-1 tempo" no se entendía.
// REQ-417: el ritmo va junto al objetivo de la serie y al tocarlo se explica.
test.describe("Tempo", () => {
  test("el ritmo junto al objetivo explica qué es cada número", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    await page.getByRole("button", { name: "Ahora no" }).click();

    const card = app.locator(".set-focus-goal").getByRole("button", { name: /^ritmo / });
    const tempo = (await card.innerText()).trim().replace(/^ritmo\s+/, "");
    expect(tempo).toMatch(/^\d+-\d+-\d+$/);
    await card.click();
    const overlay = page.locator("#overlay");
    await expect(overlay.locator("h3")).toHaveText("Ritmo de cada repetición");
    const [down, , up] = tempo.split("-");
    await expect(overlay).toContainText(`${down} s bajando el peso`);
    await expect(overlay).toContainText(`${up} s subiendo`);
    await overlay.getByRole("button", { name: "Entendido" }).click();

    expect(await page.evaluate(() => [tempoPhases("Controlado"), tempoPhases("2-0-1-1")])).toEqual([
      null, { down: 2, pause: 0, up: 1, top: 1 },
    ]);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// REQ-212: el calentamiento dice qué movimientos hacer y el cronómetro es opcional.
test.describe("Calentamiento guiado", () => {
  test("lista movimientos concretos, 'Ya calenté' avanza sin cronómetro y 'Guíame' los recorre", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    // El resumen previo (REQ-174) nombra los movimientos del calentamiento
    await expect(app.locator(".plan-timed").first()).toContainText(/Círculos|Marcha/);
    await expect(app.locator(".plan-timed").first()).toContainText("opcional");
    await startGuidedSession(page);

    // REQ-236: primero pregunta; la lista solo aparece si eliges calentar.
    await expect(app.locator(".optional-offer")).toContainText("¿Quieres calentar antes de empezar?");
    await expect(app.locator(".optional-offer")).toContainText("Es opcional");
    await expect(app.locator(".move-list")).toHaveCount(0);
    await page.getByRole("button", { name: "Sí, calentar" }).click();

    const moves = app.locator(".move-list li");
    expect(await moves.count()).toBeGreaterThanOrEqual(4);
    await expect(moves.first()).toContainText(/\d/); // cada movimiento trae su dosis
    await expect(app.locator(".workout-timer-value")).toHaveCount(0); // sin cuenta atrás automática

    // Guíame: recorre movimiento a movimiento, con cronómetro solo si lo pides
    await page.getByRole("button", { name: "Guíame" }).click();
    await expect(app).toContainText(/Movimiento 1 de \d/);
    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(app).toContainText(/Movimiento 2 de \d/);
    await page.getByRole("button", { name: "Anterior" }).click();
    await expect(app).toContainText(/Movimiento 1 de \d/);
    await page.getByRole("button", { name: "Ya calenté sin terminar la guía" }).click();
    await expect(app).toContainText(/ejercicios hechos 1\/\d+/i);
    await expect(page.getByRole("button", { name: "Siguiente ejercicio" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

// Jonathan (2026-10-21): además de "Siguiente ejercicio" y "Omitir", poder volver
// al ejercicio anterior para revisarlo, sin cambiar lo registrado ni el avance.
test.describe("Ejercicio anterior", () => {
  test("se revisa el anterior sin tocar lo registrado y se vuelve al ejercicio en curso", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    const total = Number(((await app.innerText()).match(/ejercicios hechos 0\/(\d+)/i) || [])[1]);
    await page.getByRole("button", { name: "Ahora no" }).click();
    // Sin nada registrado antes, no hay a dónde volver.
    await expect(page.getByRole("button", { name: "← Ejercicio anterior" })).toHaveCount(0);

    // Primer ejercicio: anota la carga, marca sus series y avanza.
    const first = (await app.locator(".player-step h3").innerText()).trim();
    await app.locator('input[aria-label^="Carga"]').first().fill("40");
    await app.locator('input[aria-label^="Carga"]').first().dispatchEvent("change");
    const sets = await setPills(page).count();
    // REQ-417: la segunda serie hereda la carga de la primera; registrar la última pasa al siguiente.
    expect(await registerRemainingSets(page)).toBe(sets);
    await expect(app).toContainText(new RegExp(`ejercicios hechos 1\\/${total - 1}(?!\\d)`, "i"));
    const second = (await app.locator(".player-step h3").innerText()).trim();
    expect(second).not.toBe(first);

    // Volver al anterior: se ve lo registrado, sin Omitir ni Siguiente ejercicio.
    await page.getByRole("button", { name: "← Ejercicio anterior" }).click();
    const review = app.locator(".player-step.reviewing");
    await expect(review.locator("h3")).toHaveText(first);
    await expect(review).toContainText(`Registraste ${sets} series`);
    await expect(review.locator(".review-sets li").first()).toContainText("40 kg");
    await expect(page.getByRole("button", { name: "Omitir ejercicio" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Siguiente ejercicio" })).toHaveCount(0);
    await expect(app).toContainText(new RegExp(`ejercicios hechos 1\\/${total - 1}(?!\\d)`, "i"));

    // Volver al ejercicio en curso: sigue donde iba, con Omitir y Siguiente.
    await page.getByRole("button", { name: "Volver al ejercicio en curso" }).click();
    await expect(app.locator(".player-step h3")).toHaveText(second);
    await expect(page.getByRole("button", { name: "Omitir ejercicio" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Siguiente ejercicio" })).toBeVisible();

    // Omitir el segundo, revisarlo y retomarlo.
    await page.getByRole("button", { name: "Omitir ejercicio" }).click();
    await page.getByRole("button", { name: "← Ejercicio anterior" }).click();
    await expect(review.locator("h3")).toHaveText(second);
    await expect(review).toContainText("Lo omitiste.");
    await review.getByRole("button", { name: "← Anterior" }).click();
    await expect(review.locator("h3")).toHaveText(first);
    await review.getByRole("button", { name: "Siguiente →" }).click();
    await expect(review.locator("h3")).toHaveText(second);
    await review.getByRole("button", { name: "Hacerlo ahora" }).click();
    await expect(app.locator(".player-step h3")).toHaveText(second);
    await expect(app).toContainText(new RegExp(`ejercicios hechos 1\\/${total - 1}(?!\\d)`, "i"));
    await expect(page.getByRole("button", { name: "Siguiente ejercicio" })).toBeVisible();

    // El registro del primero quedó intacto.
    const firstSets = await page.evaluate(() => {
      const ex = normalizedWorkoutExecution(todayStr());
      const step = ex.steps.find((s) => s.type === "strength" && s.status === "done");
      return step.sets.filter((s) => s.done).map((s) => s.load);
    });
    expect(firstSets[0]).toBe("40");
    expect(firstSets.length).toBe(sets);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// Sathya (beta, 2026-10-23): "Permitir que te deje hacer un ejercicio que esté
// más adelante, sin que tengas que completar el ejercicio actual, después puedes
// terminar el ejercicio pendiente" (REQ-260).
test.describe("Hacer otro ejercicio primero", () => {
  test("se pasa a uno posterior y se vuelve al pendiente con sus series intactas", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    const total = Number(((await app.innerText()).match(/ejercicios hechos 0\/(\d+)/i) || [])[1]);
    await page.getByRole("button", { name: "Ahora no" }).click();

    // Primer ejercicio: marca una serie y pasa a otro sin terminarlo.
    const first = (await app.locator(".player-step h3").innerText()).trim();
    await registerSets(page, 1);
    await page.getByRole("button", { name: "Hacer otro ejercicio primero" }).click();
    const picker = page.locator("#overlay");
    await expect(picker).toContainText(`${first} queda pendiente con 1 serie ya marcada`);
    const options = picker.locator("button.opt");
    expect(await options.count()).toBeGreaterThanOrEqual(2);
    const later = (await options.nth(1).locator("b").innerText()).trim();
    await options.nth(1).click();

    // Ahora está en el elegido; el primero sigue pendiente y se avisa.
    await expect(app.locator(".player-step h3")).toHaveText(later);
    await expect(app.locator(".postponed-note")).toContainText(first);
    await expect(app).toContainText(new RegExp(`ejercicios hechos 0\\/${total - 1}(?!\\d)`, "i"));

    // Al terminar el elegido, vuelve al pendiente con su serie marcada.
    await registerRemainingSets(page);
    await expect(app).toContainText(new RegExp(`ejercicios hechos 1\\/${total - 1}(?!\\d)`, "i"));
    await expect(app.locator(".player-step h3")).toHaveText(first);
    await expect(app.locator(".set-track .set-pill.done")).toHaveCount(1);
    await expect(app.locator(".set-focus-n")).toContainText("Serie 2");
    await expect(app.locator(".postponed-note")).toHaveCount(0);

    // El hecho fuera de orden se puede revisar.
    await page.getByRole("button", { name: "← Ejercicio anterior" }).click();
    await expect(app.locator(".player-step.reviewing h3")).toHaveText(later);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

// Sathya (beta, 2026-10-23): "añadir un ejercicio al entrenamiento dejándote
// buscar en una base con algún tipo de buscador" (REQ-262).
test.describe("Añadir ejercicio", () => {
  test("se busca, se suma antes de la vuelta a la calma y, sin series, se puede quitar", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await startGuidedSession(page);
    const total = Number(((await app.innerText()).match(/ejercicios hechos 0\/(\d+)/i) || [])[1]);
    await page.getByRole("button", { name: "Ahora no" }).click();
    const first = (await app.locator(".player-step h3").innerText()).trim();
    const overlay = page.locator("#overlay");

    // Sin escribir se ve el catálogo; al buscar se filtra.
    await page.getByRole("button", { name: "+ Añadir ejercicio" }).click();
    expect(await overlay.locator("#exercise-search-results button.opt").count()).toBeGreaterThan(10);
    await overlay.getByRole("searchbox", { name: "Buscar ejercicio" }).fill("curl martillo");
    await expect(overlay.locator("#exercise-search-results button.opt b")).toHaveText(["Curl martillo"]);
    await overlay.locator("#exercise-search-results button.opt").first().click();
    await expect(overlay).toHaveCount(0);

    // Suma un bloque, sigue en el ejercicio en curso y queda antes de la vuelta a la calma.
    await expect(app).toContainText(new RegExp(`ejercicios hechos 0\\/${total}(?!\\d)`, "i"));
    await expect(app.locator(".player-step h3")).toHaveText(first);
    const added = await page.evaluate(() => {
      const ex = normalizedWorkoutExecution(current);
      const i = ex.steps.findIndex((s) => s.added);
      return { i, last: ex.steps.length - 1, slug: ex.steps[i].exerciseSlug, cooldown: ex.steps.at(-1).phase };
    });
    expect(added).toEqual({ i: added.last - 1, last: added.last, slug: "hammer-curl", cooldown: "cooldown" });

    // Ir a él: se ve como añadido y, sin series hechas, se puede quitar.
    await page.getByRole("button", { name: "Hacer otro ejercicio primero" }).click();
    await overlay.locator("button.opt").last().click();
    await expect(app.locator(".player-step h3")).toHaveText("Curl martillo");
    await expect(app.locator(".player-phase")).toContainText("Añadido por ti");
    await page.getByRole("button", { name: "Quitar ejercicio" }).click();
    await expect(app).toContainText(new RegExp(`ejercicios hechos 0\\/${total - 1}(?!\\d)`, "i"));
    await expect(app.locator(".player-step h3")).toHaveText(first);

    // Con una serie hecha ya es parte de la sesión: se omite, no se quita.
    await page.getByRole("button", { name: "+ Añadir ejercicio" }).click();
    await overlay.getByRole("searchbox", { name: "Buscar ejercicio" }).fill("curl martillo");
    await overlay.locator("#exercise-search-results button.opt").first().click();
    await page.getByRole("button", { name: "Hacer otro ejercicio primero" }).click();
    await overlay.locator("button.opt").last().click();
    await registerSets(page, 1);
    await expect(page.getByRole("button", { name: "Omitir ejercicio" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Quitar ejercicio" })).toHaveCount(0);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

test.describe("Plan de entrenamiento con el coach (REQ-257)", () => {
  test("el tope de tokens alcanza para la semana más larga y se pide JSON en una línea", async ({ page, context }) => {
    const { calls } = await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    await gotoApp(page);

    // En producción las 8 semanas pedidas terminaron con exactamente 2048 tokens
    // de salida (JSON cortado), incluida una de 4 sesiones de fuerza cuyo JSON con
    // sangría ocupa ~5.400 caracteres: 2048 tokens no alcanzan ni a 2,7 caracteres
    // por token. Se exige margen para ~2,5 caracteres por token.
    const weeks = await page.evaluate(async () => {
      const base = migrateProfilePrefs((profile && profile.prefs) || {});
      const variants = [
        {},
        { trainingDays: [1, 2, 3, 4, 5, 6], sessionMinutes: 90 },
        { trainingDays: [1, 2, 3, 4, 5, 6], sessionMinutes: 90, primarySport: "running", strengthMode: "gym" },
      ];
      const out = [];
      for (const variant of variants) {
        const prefs = { ...base, ...variant };
        const expected = trainingExpectedWeeks(prefs)[0];
        const pretty = JSON.stringify(deterministicTrainingWeekPayload(expected, prefs), null, 2).length;
        try {
          await generateTrainingWeek(expected, prefs, { action: "training_plan", requestId: crypto.randomUUID(), partKey: `week-${expected.week}` });
        } catch (_) { /* el mock no devuelve una semana: solo interesa lo enviado */ }
        out.push({ sessions: expected.sessions.length, pretty });
      }
      return out;
    });
    const sent = calls.filter((c) => c.table === "/api/claude" && c.payload?.quota?.action === "training_plan").map((c) => c.payload);
    expect(sent).toHaveLength(weeks.length);
    weeks.forEach((week, i) => {
      expect(sent[i].maxTokens, `semana de ${week.sessions} sesiones (${week.pretty} caracteres con sangría)`).toBeGreaterThanOrEqual(Math.ceil(week.pretty / 2.5));
      expect(sent[i].userText).toContain("en una sola línea, sin sangría");
    });
  });
});

// REQ-287 (Jonathan): el aviso fijo y la tarjeta del plan con "Preparar mi plan"
// y "Configurar" no tenían sentido arriba de la sesión de hoy. El plan queda en
// una línea que abre sus opciones y las señales para detenerse acompañan al inicio.
test.describe("Plan compacto", () => {
  test("línea del plan, hoja de opciones y señales junto al inicio", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");

    // Sin aviso fijo ni botones sueltos del plan; la semana va en la línea del plan.
    await expect(app.getByText("Señales para detenerte:")).toHaveCount(0);
    await expect(app.getByRole("button", { name: "Preparar mi plan" })).toHaveCount(0);
    await expect(app.getByRole("button", { name: "Configurar" })).toHaveCount(0);
    await expect(app.locator("header .weeknote")).toHaveCount(0);
    const planLine = app.locator("button.wk-planline");
    await expect(planLine).toContainText("Semana 2 de 10");
    await expect(planLine).toContainText("días/semana");
    // Lo del día va en la tarjeta del entrenamiento.
    await expect(app.locator(".wk-location")).toHaveText("Lugar: Gimnasio");
    await expect(app.locator(".wk-safety-line")).toContainText("Detente si notas dolor");

    // REQ-418: personalizar ya no es una sugerencia suelta: vive en «···».
    await expect(app.locator(".wk-hint")).toHaveCount(0);
    await workoutMore(page);
    await expect(page.locator("#overlay").getByRole("button", { name: "Personalizar el plan", exact: true })).toBeVisible();
    await page.evaluate(() => closeModal());

    // La cuenta atrás recuerda las señales completas.
    await page.getByRole("button", { name: "Iniciar entreno" }).click();
    const countdown = page.locator("#workoutCountdown");
    await expect(countdown).toContainText("Señales para detenerte: dolor, mareo, desmayo");
    await countdown.getByRole("button", { name: "Cancelar" }).click();
    await expect(countdown).toHaveCount(0);

    // La línea abre la hoja con las acciones del plan y las señales.
    await app.locator("button.wk-planline").click();
    const sheet = page.locator("#overlay");
    await expect(sheet.getByRole("heading", { name: "Tu plan de entrenamiento" })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Personalizar mi plan" })).toBeEnabled();
    await expect(sheet).toContainText("Señales para detenerte:");
    await sheet.getByRole("button", { name: "Cambiar días, deporte o lugar" }).click();
    await expect(page.locator("#overlay")).toHaveCount(0);
    // REQ-423: Perfil se abre desde la barra superior; su botón queda activo.
    await expect(page.locator("#profileBtn")).toHaveClass(/\bactive\b/);
    await expect(page.locator("#tabs button.active")).toHaveCount(0);
    await expect(page.locator("#pfSecEntreno")).toHaveAttribute("open", "");
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("en descanso no hay señales ni lugar", async ({ page, context }) => {
    const dow = new Date().getDay();
    const trainingDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== dow).slice(0, 4);
    await installMocks(context, { prefs: completePrefs({ trainingDays }) });
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    await expect(app).toContainText("Descanso planificado");
    await expect(app.locator("button.wk-planline")).toBeVisible();
    await expect(app.locator(".wk-safety-line")).toHaveCount(0);
    await expect(app.locator(".wk-location")).toHaveCount(0);
    await expect(app.getByText("Señales para detenerte:")).toHaveCount(0);
  });
});

// REQ-396: «Iniciar entreno» es la única acción lima con entreno pendiente y
// ningún texto de entrenamiento dice «sesión» (se confundía con el login).
test.describe("REQ-396 Iniciar entreno", () => {
  for (const width of [320, 390]) test(`un solo botón principal y sin «sesión» (${width})`, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 844 });
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Entreno").click();
    const app = page.locator("#app");
    const start = app.getByRole("button", { name: "Iniciar entreno", exact: true });
    await expect(start).toBeVisible();
    await expect(app.locator(".btn-accent:visible")).toHaveCount(1);
    await expect(app.locator(".btn-accent:visible")).toHaveText("Iniciar entreno");
    // REQ-418: lo secundario está a dos toques, en «···».
    await workoutMore(page);
    const sheet = page.locator("#overlay");
    await expect(sheet.getByRole("button", { name: "Registrar otra actividad", exact: true })).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Me perdí el entreno", exact: true })).toBeVisible();
    await expect(sheet).not.toContainText(/sesi[oó]n/i);
    await page.evaluate(() => closeModal());
    await expect(app).not.toContainText(/sesi[oó]n/i);

    await startGuidedSession(page);
    await expect(app.getByRole("button", { name: "Pausar entreno" })).toBeVisible();
    await expect(app.getByRole("button", { name: "Terminar antes" })).toBeVisible();
    await expect(app.locator(".player-overview")).not.toContainText(/sesi[oó]n/i);
    await app.getByRole("button", { name: "Pausar entreno" }).click();
    await expect(app).toContainText("El entreno está en pausa");
    await expect(app.getByRole("button", { name: "Reanudar entreno" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});
