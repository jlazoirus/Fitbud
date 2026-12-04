// El correo de invitación (Supabase) vuelve con la sesión en el hash y
// type=invite. Crear la contraseña debe dejar a la persona dentro de la app,
// no en el inicio de sesión ni en la consola de administración.
import { test, expect } from "@playwright/test";
import { installMocks, autoDismissNudges, STORAGE_KEY } from "./helpers.js";

const inviteHash = () => "#access_token=e2e-access-token&expires_at=" + (Math.floor(Date.now() / 1000) + 3600)
  + "&expires_in=3600&refresh_token=e2e-refresh-token&token_type=bearer&type=invite";

async function activate(page) {
  await expect(page.getByText("Crea tu contraseña para activar la cuenta.")).toBeVisible();
  await page.getByLabel("Nueva contraseña", { exact: true }).fill("MiClavePrivada2026");
  await page.getByLabel("Confirmar contraseña", { exact: true }).fill("MiClavePrivada2026");
  await page.getByRole("button", { name: "Activar cuenta" }).click();
}

for (const target of ["/app/?auth=invite", "/admin"]) {
  test(`invitación por correo (${target}): crear la contraseña deja a la persona en la app`, async ({ page, context }) => {
    await installMocks(context);
    let passwordUpdate = null;
    await context.route("**/auth/v1/user**", async (route) => {
      if (route.request().method() !== "PUT") return route.fallback();
      passwordUpdate = JSON.parse(route.request().postData() || "{}");
      return route.fallback();
    });
    // Las invitaciones enviadas antes del arreglo abren /admin.
    await page.route("**/admin", (route) => route.fulfill({ path: "app/index.html", contentType: "text/html" }));
    await page.addInitScript(() => localStorage.setItem("fitbros_tour_v1", "done"));
    await autoDismissNudges(page);
    await page.goto(target + inviteHash());
    await activate(page);
    await expect.poll(() => passwordUpdate && passwordUpdate.password).toBe("MiClavePrivada2026");
    await expect(page).toHaveURL(/\/app\/?$/);
    await expect(page.locator("#recovery_pwd")).toHaveCount(0);
    await expect(page.getByText("Inicia sesión para continuar")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Sin acceso" })).toHaveCount(0);
    await expect(page.locator("#tabs").getByRole("button", { name: "Hoy" })).toBeVisible();
    expect(await page.evaluate((k) => !!localStorage.getItem(k), STORAGE_KEY)).toBe(true);
  });
}
