// REQ-424: el coach deja Hoy y vive en su propia pestaña, con la conversación
// a pantalla completa y la caja de texto abajo. Respuestas con mocks (0 llamadas pagadas).
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, collectConsoleErrors } from "./helpers.js";

async function boot(page, context) {
  await installMocks(context);
  await seedLoggedInUser(page);
  await autoDismissNudges(page);
  await gotoApp(page);
}
function reply(context, text, gate) {
  return context.route("**/api/claude", async (route) => {
    if (gate) await gate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: JSON.stringify({ type: "educativo", respuesta: text }) }) });
  });
}

for (const width of [320, 390, 1280]) test(`Hoy sin caja del coach; la pestaña Coach conversa (${width}px)`, async ({ page, context }) => {
  await page.setViewportSize({ width, height: 844 });
  const errors = collectConsoleErrors(page);
  await boot(page, context);
  const app = page.locator("#app");
  await expect(app.locator(".home-primary")).toBeVisible();
  await expect(app).not.toContainText("Pregúntale a tu coach");
  await expect(app.locator("#coachInput")).toHaveCount(0);

  const tab = page.locator('[data-tab="coach"]');
  await expect(page.locator("#tabs button")).toHaveCount(5);
  await tab.click();
  await expect(tab).toHaveAttribute("aria-current", "page");
  await expect(app.locator("h1")).toHaveText("Coach");
  await expect(app.locator(".coach-chip")).toHaveCount(3);
  const input = page.locator("#coachInput");
  await expect(input).toBeInViewport();

  await reply(context, "Prioriza proteína en la cena.");
  await input.fill("¿Qué ceno hoy?");
  await input.press("Enter");
  await expect(app.locator(".coach-msg.user .chat-bubble").last()).toHaveText("¿Qué ceno hoy?");
  await expect(app.locator(".coach-msg.coach:not(#coachTyping) .chat-bubble").last()).toHaveText("Prioriza proteína en la cena.");
  // Las sugerencias solo acompañan la conversación vacía.
  await expect(app.locator(".coach-chip")).toHaveCount(0);
  await expect(input).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const text = await app.innerText();
  expect(text).not.toMatch(/\b(Claude|Anthropic|prompt|tokens?|IA)\b/);

  // La conversación sigue al volver a la pestaña.
  await page.locator('[data-tab="hoy"]').click();
  await expect(app.locator("#coachInput")).toHaveCount(0);
  await tab.click();
  await expect(app.locator(".coach-msg.coach:not(#coachTyping) .chat-bubble").last()).toHaveText("Prioriza proteína en la cena.");

  await app.getByRole("button", { name: "Limpiar conversación", exact: true }).click();
  await expect(app.locator(".coach-msg.user")).toHaveCount(0);
  await expect(app.locator(".coach-chip")).toHaveCount(3);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("una sugerencia responde sin llamar al servicio", async ({ page, context }) => {
  const paid = [];
  page.on("request", (req) => { if (req.url().includes("/api/claude")) paid.push(req.url()); });
  await boot(page, context);
  await page.locator('[data-tab="coach"]').click();
  await page.locator(".coach-chip", { hasText: "¿Qué puedo comer hoy?" }).click();
  await page.getByRole("button", { name: "Ir a mis comidas", exact: true }).click();
  await expect(page.locator('[data-tab="nutricion"]')).toHaveClass("active");
  expect(paid).toEqual([]);
});

test("la respuesta que llega en otra pestaña no la mueve y avisa", async ({ page, context }) => {
  await boot(page, context);
  let release; const gate = new Promise((r) => { release = r; });
  await reply(context, "Respuesta tardía.", gate);
  await page.locator('[data-tab="coach"]').click();
  await page.locator("#coachInput").fill("¿Cómo voy?");
  await page.locator("#coachInput").press("Enter");
  await page.locator('[data-tab="progreso"]').click();
  release();
  await expect(page.locator("#toast")).toContainText("Tu coach respondió");
  await expect(page.locator('[data-tab="progreso"]')).toHaveClass("active");
  await expect(page.locator("#coachInput")).toHaveCount(0);
  await page.locator('[data-tab="coach"]').click();
  await expect(page.locator(".coach-msg.coach:not(#coachTyping) .chat-bubble").last()).toHaveText("Respuesta tardía.");
});
