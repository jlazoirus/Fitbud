// Journey Home (Hoy) — REQ-392: un solo mensaje bajo la acción principal.
// El coach queda como una fila con su pregunta (sin chips) y lo que pierde el
// espacio contextual espera en Avisos.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, screeningFixture, completePrefs, daysFromToday } from "./helpers.js";

const contextual = ".return-card, .ci-banner, .coach-welcome, .home-technique, section.agenda-card.agenda-state:not(.home-primary)";

test.describe("Home — un mensaje a la vez (REQ-392)", () => {
  test("semana 2 sin entrenar: un solo mensaje, el check-in espera en Avisos y el coach va sin chips", async ({ page, context }) => {
    await installMocks(context, { prefs: completePrefs({ planStartDate: daysFromToday(-8), planEndDate: daysFromToday(61) }) });
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);

    const app = page.locator("#app");
    await expect(app.locator(".home-primary")).toBeVisible();
    // Fuera de Avisos solo cabe un mensaje contextual.
    await expect(app.locator(`:is(${contextual})`)).toHaveCount(1);
    await expect(app.locator(".coach-chip")).toHaveCount(0);
    // REQ-424: Hoy ya no tiene la caja del coach; vive en su pestaña.
    await expect(app).not.toContainText("Pregúntale a tu coach");
    await expect(app.locator("#coachInput")).toHaveCount(0);
    await expect(page.locator('[data-tab="coach"]')).toBeVisible();
    await expect(app.getByRole("button", { name: "Cuéntame cómo entrenas", exact: true })).toHaveCount(0);
    // REQ-422: el check-in espera en Avisos, la ventana que abre la campana.
    await expect(page.locator("#noticesBtn")).toHaveAttribute("aria-label", /^Avisos: \d+ nuevos?$/);
    await page.locator("#noticesBtn").click();
    const notices = page.locator("#noticesBody");
    await expect(notices.locator(".ci-banner h2")).toHaveText("Check-in de la semana 1");
    await expect(notices.locator(".ci-banner").getByRole("button", { name: "Hacer check-in", exact: true })).toBeVisible();
    // REQ-395: omitir pide confirmación; cancelar deja el check-in pendiente.
    page.once("dialog", (dialog) => dialog.dismiss());
    await notices.getByRole("button", { name: "Omitir esta semana", exact: true }).click();
    await expect(notices.locator(".ci-banner")).toBeVisible();

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("con pausa por seguridad no aparece ningún atajo para entrenar en el coach", async ({ page, context }) => {
    await installMocks(context, {
      tables: { safety_screenings: { row: { ...screeningFixture(), has_red_flags: true, cleared_for_training: false, responses: { chest_pain: true } } } },
    });
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);

    const app = page.locator("#app");
    await expect(app).not.toContainText("¿Cómo hago el entrenamiento de hoy?");
    await expect(app).not.toContainText("Adapta el entreno de hoy por falta de tiempo");
    await expect(app.getByRole("button", { name: "Iniciar entreno", exact: true })).toHaveCount(0);

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

test.describe("Nutrición — comidas sin asignar (REQ-161)", () => {
  test("un slot 'Sin asignar' no puede marcarse como hecho ni contar como comida cumplida", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    // Día SIN preparar (no se toca "Sugerirme un menú"): los 3 slots quedan "Sin asignar".
    await page.locator("#tabs").getByText("Nutrición").click();
    const app = page.locator("#app");
    await expect(app).toContainText("Nada registrado");

    // 1) REQ-419: una comida vacía no se puede marcar: su «Registrar» abre el
    // registro de lo que comiste, y toggleMeal() ignora el intento.
    const empty = page.locator(".meal-card").first();
    await expect(empty.locator(".meal-log")).not.toHaveAttribute("aria-pressed", /.*/);
    await empty.locator(".meal-log").click();
    await expect(page.locator("#overlay #qpSearch")).toBeVisible();
    await page.evaluate(() => closeModal());
    await page.evaluate(() => toggleMeal(todayStr(), "desayuno"));
    const doneAfterAttempt = await page.evaluate(() => {
      const st = S.days[todayStr()];
      return !!(st && st.meals && st.meals.desayuno && st.meals.desayuno.done);
    });
    expect(doneAfterAttempt, "toggleMeal() no debe poder marcar como hecha una comida sin contenido").toBe(false);

    // 2) Aunque el estado quedara done:true por otra vía (dato previo/otro camino
    // de escritura), dayTotals()/nutritionDayDone() no deben acreditarla.
    await page.evaluate(() => { dayState(todayStr()).meals.desayuno = { done: true }; save(); });
    const totals = await page.evaluate(() => dayTotals(todayStr()));
    expect(totals.doneMeals, "una comida sin contenido marcada done no debe sumar a doneMeals").toBe(0);
    const nutDone = await page.evaluate(() => nutritionDayDone(todayStr()));
    expect(nutDone, "nutritionDayDone no debe acreditarse por comidas sin contenido real").toBe(false);

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

test.describe("Home — agenda (REQ-249, REQ-415)", () => {
  test("los botones del plan de hoy tienen espacio a los lados", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    await page.getByRole("button", { name: /Sugerirme un menú/i }).first().click();
    const overlay = page.locator("#overlay");
    await expect(overlay).toContainText(/Total del día/i, { timeout: 15_000 });
    await overlay.getByRole("button", { name: /Aplicar al día/i }).click();
    await page.locator("#tabs").getByText("Hoy").click();
    await expect(page.locator(".day-plan .dp-action").first()).toBeVisible();

    const gaps = await page.evaluate(() => [...document.querySelectorAll(".day-plan .dp-action")].map((btn) => {
      const container = btn.closest(".dp-main").getBoundingClientRect();
      return { text: btn.textContent.trim(), gap: Math.round(container.right - btn.getBoundingClientRect().right) };
    }));
    expect(gaps.length).toBeGreaterThan(0);
    for (const { text, gap } of gaps) expect(gap, `"${text}" queda a ${gap}px del borde`).toBeGreaterThanOrEqual(12);

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});

test.describe("Home — día cerrado (REQ-258)", () => {
  test("REQ-299: registrar comidas propias cierra hoy sin exigir un menú para mañana", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    const preparations = [];
    page.on("request", request => {
      if (request.url().includes("/api/claude") && /diet_day|diet_week/.test(request.postData() || "")) preparations.push(request.url());
    });
    await gotoApp(page);
    // Datos de comidas propias, sin gen ni snapshot de un menú del coach.
    await page.evaluate(() => {
      const ds = todayStr();
      buildDay(ds).meals.forEach(m => {
        mealState(ds, m.id).ovr = { name: "Mi " + m.slot, kcal: 400, p: 25, c: 45, f: 13 };
        toggleMeal(ds, m.id);
      });
      dayState(ds).workoutDone = true;
      setView("hoy");
    });
    const original = await page.evaluate(() => JSON.stringify(dayState(todayStr())));
    const card = page.locator(".agenda-state.done");
    await expect(card).toContainText("Todo listo por hoy");
    await expect(card.locator(".agenda-sub")).toContainText("3/3 comidas registradas · 1200 kcal");
    const meals = card.locator(".agenda-next .kind-meal");
    await expect(meals).toContainText("Comidas de mañana");
    await expect(meals).toContainText("Puedes registrarlas mañana");
    await expect(meals).toContainText("Preparar un menú es opcional.");
    await expect(card).not.toContainText("Aún por preparar");

    // Revisar el texto real en móvil y escritorio, sin desbordes.
    for (const [name, width, height] of [["mobile", 390, 844], ["desktop", 1440, 1000]]) {
      await page.setViewportSize({ width, height });
      await expect(meals).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await card.screenshot({ path: `/tmp/req-299-${name}.png` });
    }
    await card.getByRole("button", { name: "Ver mañana" }).click();
    await expect.poll(() => page.evaluate(() => current)).toBe(await page.evaluate(() => addDays(todayStr(), 1)));
    expect(await page.evaluate(() => JSON.stringify(dayState(todayStr())))).toBe(original);

    // Una comida propia para mañana no equivale a tener todos los slots listos.
    await page.evaluate(() => {
      const ds = addDays(todayStr(), 1);
      mealState(ds, buildDay(ds).meals[0].id).ovr = { name: "Mi desayuno", kcal: 400, p: 25, c: 45, f: 13 };
      setView("hoy");
    });
    await expect(meals).toContainText("1 comida definida");
    await expect(meals).not.toContainText("3 comidas");
    await page.evaluate(() => {
      const ds = addDays(todayStr(), 1);
      buildDay(ds).meals.forEach(m => { mealState(ds, m.id).ovr = { name: "Mi " + m.slot, kcal: 400, p: 25, c: 45, f: 13 }; });
      render();
    });
    await expect(meals).toContainText("3 comidas definidas");
    expect(preparations).toEqual([]);
    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("con comidas y entreno hechos, Hoy resume el día en una línea y muestra lo que toca mañana", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    await page.getByRole("button", { name: /Sugerirme un menú/i }).first().click();
    const overlay = page.locator("#overlay");
    await expect(overlay).toContainText(/Total del día/i, { timeout: 15_000 });
    await overlay.getByRole("button", { name: /Aplicar al día/i }).click();

    // Cierra el día por los mismos caminos que los botones: todas las comidas y el entreno.
    await page.evaluate(() => {
      const ds = todayStr();
      buildDay(ds).meals.forEach((m) => { if (!mealState(ds, m.id).done) toggleMeal(ds, m.id); });
      dayState(ds).workoutDone = true;
    });
    await page.locator("#tabs").getByText("Hoy").click();

    const card = page.locator(".agenda-state.done");
    await expect(card).toContainText("Todo listo por hoy");
    await expect(card.locator(".agenda-sub")).toContainText(/3\/3 comidas registradas · \d+ kcal · (entreno completado|descanso planificado)/);
    // El consumo detallado de hoy ya no ocupa la pantalla.
    await expect(page.locator(".home-consumption")).toHaveCount(0);
    await expect(card.locator(".btn-accent")).toHaveText("Ver mañana");
    await expect(card.getByRole("button", { name: "Registrar comida" })).toBeVisible();

    // Mañana en resumen: qué entreno toca y si las comidas están listas.
    const tomorrow = await page.evaluate(() => addDays(todayStr(), 1));
    const tomorrowLabel = await page.evaluate((ds) => prettyDate(ds), tomorrow);
    await expect(card.locator(".agenda-next-head")).toHaveText(`Mañana · ${tomorrowLabel}`);
    await expect(card.locator(".agenda-next .agenda-item")).toHaveCount(2);
    await expect(card.locator(".agenda-next")).toContainText("Puedes registrarlas mañana");

    // "Ver mañana" abre el día siguiente.
    await card.getByRole("button", { name: "Ver mañana" }).click();
    await expect.poll(() => page.evaluate(() => ({ current, view }))).toEqual({ current: tomorrow, view: "nutricion" });

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});
