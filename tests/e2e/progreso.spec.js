// Journey (d): registrar peso en Progreso.
// Verifica que el número mostrado = el número guardado (invariante del auditor)
// y que la escritura viaja a weight_log vía la cola de sync.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, autoDismissNudges, completePrefs } from "./helpers.js";

test.describe("Progreso", () => {
  test("registrar peso semanal: se muestra, persiste y se sincroniza", async ({ page, context }) => {
    const { calls } = await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    await page.locator("#tabs").getByText("Progreso").click();

    // La tabla de pesos semanales existe y la semana 1 acepta un registro
    const kgInput = page.getByLabel("Peso de la semana 1 en kilogramos");
    await expect(kgInput).toBeVisible();
    await kgInput.fill("74.4");
    await kgInput.blur();

    // 1) Lo mostrado persiste tras salir y volver a la vista
    await page.locator("#tabs").getByText("Hoy").click();
    await page.locator("#tabs").getByText("Progreso").click();
    await expect(page.getByLabel("Peso de la semana 1 en kilogramos")).toHaveValue("74.4");

    // 2) Lo mostrado = lo guardado en el estado local (fitbud_v1)
    const savedKg = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem("fitbud_v1") || "{}");
      const w = s.weights || {};
      const entry = w[1] ?? w["1"];
      return entry && typeof entry === "object" ? Number(entry.kg) : Number(entry);
    });
    expect(savedKg).toBe(74.4);

    // 3) La escritura sale hacia weight_log (upsert de la cola de sync)
    await expect
      .poll(() => calls.filter((c) => c.table === "weight_log" && c.method === "POST").length, {
        timeout: 10_000,
      })
      .toBeGreaterThan(0);
    const upsert = calls.findLast((c) => c.table === "weight_log" && c.method === "POST");
    const row = Array.isArray(upsert.payload) ? upsert.payload[0] : upsert.payload;
    expect(Number(row.kg)).toBe(74.4);
    expect(Number(row.week)).toBe(1);

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("REQ-164: en meta volumen, subir de peso se pinta como logro, no advertencia", async ({ page, context }) => {
    await installMocks(context, { prefs: completePrefs({ goal: "volumen" }) });
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);
    await page.locator("#tabs").getByText("Progreso").click();

    // Dos semanas de peso ascendente (ganancia deliberada, on-target para volumen).
    await page.getByLabel("Peso de la semana 1 en kilogramos").fill("74");
    await page.getByLabel("Peso de la semana 1 en kilogramos").blur();
    await page.getByLabel("Peso de la semana 2 en kilogramos").fill("75");
    await page.getByLabel("Peso de la semana 2 en kilogramos").blur();

    const deltaCard = page.locator(".scard", { hasText: "Δ peso (sem)" }).locator(".n");
    await expect(deltaCard).toHaveText("+1.0");
    const color = await deltaCard.evaluate((el) => el.style.color);
    expect(color, "en volumen, ganar peso on-target debe pintarse como logro (--good), no advertencia (--warn)").toBe("var(--good)");

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });

  test("REQ-195: solo se ven las semanas hasta la actual; las siguientes quedan plegadas", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Progreso").click();

    const cur = await page.evaluate(() => currentWeightWeek());
    await expect(page.getByLabel(`Peso de la semana ${cur} en kilogramos`)).toBeVisible();
    const later = page.getByLabel(`Peso de la semana ${cur + 1} en kilogramos`);
    await expect(later).toBeHidden();
    await page.locator(".wt-later summary").click();
    await expect(later).toBeVisible();

    // "Ingresar mi peso" lleva al campo de la semana actual, no al de la semana 1
    await page.getByRole("button", { name: "Ingresar mi peso" }).click();
    await expect(page.getByLabel(`Peso de la semana ${cur} en kilogramos`)).toBeFocused();
  });

  test("REQ-195: una comida sin asignar no muestra macros en cero", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    await gotoApp(page);
    await page.locator("#tabs").getByText("Nutrición").click();
    const firstMeal = page.locator(".meal").first();
    await expect(firstMeal).toContainText("Nada registrado");
    await expect(firstMeal.locator(".nums")).toHaveCount(0);
    // REQ-419: sin nada que marcar, su único botón abre el registro.
    await expect(firstMeal.locator(".meal-log")).toHaveText("Registrar");
    await expect(firstMeal.locator(".meal-log")).not.toHaveAttribute("aria-pressed", /.*/);
  });

  test("REQ-263: la adherencia a comidas del ciclo activo no se diluye con los días futuros", async ({ page, context }) => {
    await installMocks(context); // completePrefs(): ciclo de 10 semanas, START = hoy-9
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);

    await gotoApp(page);

    // Marca hechas TODAS las comidas de todos los días transcurridos (START..hoy),
    // asignándoles contenido (custom) para que mealHasContent() las acepte sin
    // pasar por el generador del coach: adherencia real = 100% de lo planificado
    // hasta hoy.
    await page.evaluate(() => {
      let ds = START;
      const today = todayStr();
      while (ds <= today) {
        buildDay(ds).meals.forEach((m) => {
          const ms = mealState(ds, m.id);
          ms.ovr = { name: "Comida de prueba", kcal: 500, p: 30, c: 50, f: 15 };
          ms.done = true;
        });
        commitDay(ds);
        ds = addDays(ds, 1);
      }
      render();
    });

    await page.locator("#tabs").getByText("Progreso").click();
    const adherenceCard = page.locator(".scard", { hasText: "Adherencia a comidas" }).locator(".n");
    await expect(adherenceCard).toHaveText("100%");

    expect(errors, `Errores de consola:\n${errors.join("\n")}`).toEqual([]);
  });
});
