// REQ-192: nombres accesibles, landmarks y estado de la FAQ.
import { test, expect } from "@playwright/test";
import {
  installMocks, seedLoggedInUser, collectConsoleErrors, gotoApp, gotoPortada, autoDismissNudges, profileFixture,
} from "./helpers.js";

test.describe("Accesibilidad", () => {
  test("cada tab tiene un único <main> y un h1", async ({ page, context }) => {
    await installMocks(context);
    await seedLoggedInUser(page);
    await autoDismissNudges(page);
    const errors = collectConsoleErrors(page);
    await gotoApp(page);

    for (const tab of ["Hoy", "Nutrición", "Entreno", "Progreso", "Coach", "Perfil"]) {
      // REQ-423: Perfil se abre desde la barra superior.
      await (tab === "Perfil" ? page.locator("#profileBtn") : page.locator("#tabs").getByText(tab)).click();
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page.locator("#app h1"), `h1 en ${tab}`).toHaveCount(1);
    }
    // El campo del coach se anuncia con nombre, no solo con placeholder
    // REQ-424: vive en la pestaña Coach.
    await page.locator("#tabs").getByText("Coach").click();
    await expect(page.getByRole("textbox", { name: "Pregunta a tu coach" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("los campos del onboarding están asociados a su etiqueta", async ({ page, context }) => {
    await installMocks(context, { tables: { profiles: { row: profileFixture({}) } } });
    await seedLoggedInUser(page);
    await gotoApp(page);

    await expect(page.getByLabel("Sexo para la fórmula")).toHaveAttribute("id", "ob_sex");
    await expect(page.getByLabel("Objetivo principal")).toHaveAttribute("id", "ob_goal");
    await expect(page.getByLabel("Edad")).toHaveAttribute("id", "ob_age");
    const progress = page.getByRole("progressbar");
    await expect(progress).toHaveAttribute("aria-valuenow", "1");
    await expect(progress).toHaveAttribute("aria-valuemax", "3");
  });

  test("la FAQ de la portada usa <details> nativo (estado anunciado por el navegador)", async ({ page, context }) => {
    await installMocks(context);
    await gotoPortada(page); // REQ-352
    const item = page.locator(".l-faq-item").first();
    await expect(item).toHaveJSProperty("tagName", "DETAILS");
    await expect(item).not.toHaveAttribute("open", "");
    await item.locator("summary").click();
    await expect(item).toHaveAttribute("open", "");
    await item.locator("summary").click();
    await expect(item).not.toHaveAttribute("open", "");
    await expect(page.locator("main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
  });
});
