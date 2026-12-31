#!/usr/bin/env node
// Release gate — REQ-30
// Ejecuta todos los checks locales en secuencia. Bloquea el release si alguno falla.
// Uso: node scripts/release-gate.mjs [--warn-only]
// Sale con código 0 si todos pasan, 1 si hay errores bloqueantes.
import { execSync, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const WARN_ONLY = process.argv.includes("--warn-only");
const t0 = Date.now();

const results = [];

function run(label, cmd, opts = {}) {
  const t = Date.now();
  try {
    execSync(cmd, { cwd: ROOT, stdio: "pipe", ...opts });
    const ms = Date.now() - t;
    results.push({ label, ok: true, ms });
    console.log(`  ✓ ${label} (${ms} ms)`);
  } catch (e) {
    const ms = Date.now() - t;
    const out = ((e.stdout || "") + (e.stderr || "")).toString().trim();
    results.push({ label, ok: false, ms, detail: out });
    console.error(`  ✗ ${label}`);
    if (out) console.error("    " + out.split("\n").slice(0, 6).join("\n    "));
  }
}

console.log("=== Evolv Release Gate ===\n");

// ── Worktree y rama ──────────────────────────────────────────────────────────
console.log("[ Estado del repositorio ]");
run("git diff --check (sin whitespace errors)", "git diff --check");
run("git diff --cached --check", "git diff --cached --check");

const branch = execSync("git rev-parse --abbrev-ref HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
if (branch !== "main") {
  results.push({ label: "Rama activa es main", ok: false, detail: `Rama actual: ${branch}` });
  console.error(`  ✗ Rama activa es main — actual: ${branch}`);
} else {
  results.push({ label: "Rama activa es main", ok: true, ms: 0 });
  console.log("  ✓ Rama activa es main");
}

const status = execSync("git status --short", { cwd: ROOT, encoding: "utf8" }).trim();
// Solo falla en archivos modificados o eliminados; untracked (??) pueden ser nuevos archivos a punto de commitear
const modifiedLines = status ? status.split("\n").filter(l => l && !l.startsWith("??")) : [];
if (modifiedLines.length) {
  results.push({ label: "Sin modificaciones no intencionadas", ok: false, detail: modifiedLines.join("\n") });
  console.error("  ✗ Sin modificaciones no intencionadas:\n    " + modifiedLines.join("\n    "));
} else {
  results.push({ label: "Sin modificaciones no intencionadas", ok: true, ms: 0 });
  const untracked = status ? status.split("\n").filter(l => l.startsWith("??")).length : 0;
  console.log(`  ✓ Sin modificaciones no intencionadas${untracked ? ` (${untracked} archivo(s) nuevo(s) sin stagear)` : ""}`);
}

// ── Sintaxis de módulos JS ────────────────────────────────────────────────────
console.log("\n[ Sintaxis de módulos JS ]");
for (const file of ["js/nutrition-pure.js", "js/nutrition-domain.js", "js/meal-log.js", "js/streak-friends.js", "js/training-routine.js", "js/food-chat.js", "domain-contracts.js", "exercise-catalog.js", "workout-player.js", "training-plan.js", "sync-conflicts.js", "js/sync-queue.js"]) {
  if (existsSync(join(ROOT, file))) {
    run(`node --check ${file}`, `node --check "${join(ROOT, file)}"`);
  }
}

// ── Validadores de dominio ───────────────────────────────────────────────────
console.log("\n[ Validadores de dominio ]");
run("validate-shared-modules.mjs", "node scripts/validate-shared-modules.mjs");
run("validate-native-copy.mjs", "node scripts/validate-native-copy.mjs");
run("validate-api-client.mjs", "node scripts/validate-api-client.mjs");
run("validate-day-model.mjs", "node scripts/validate-day-model.mjs");
run("validate-sync-queue.mjs", "node scripts/validate-sync-queue.mjs");
run("test-nutrition-pure.mjs", "node scripts/test-nutrition-pure.mjs");
run("test-meal-log.mjs", "node scripts/test-meal-log.mjs");
run("validate-contracts.mjs", "node scripts/validate-contracts.mjs");
run("validate-exercises.mjs", "node scripts/validate-exercises.mjs");
run("validate-workout-player.mjs", "node scripts/validate-workout-player.mjs");
run("validate-training-plan.mjs", "node scripts/validate-training-plan.mjs");
run("test-training-routine.mjs", "node scripts/test-training-routine.mjs");
run("validate-training-history.mjs", "node scripts/validate-training-history.mjs");
run("validate-training-plan-wiring.mjs", "node scripts/validate-training-plan-wiring.mjs");
run("validate-macro-target-wiring.mjs", "node scripts/validate-macro-target-wiring.mjs");
run("validate-macro-targets-invariant.mjs", "node scripts/validate-macro-targets-invariant.mjs");
run("validate-nutrition-domain.mjs", "node scripts/validate-nutrition-domain.mjs");
run("validate-nutrition-continuity.mjs", "node scripts/validate-nutrition-continuity.mjs");
run("validate-finalize-nutrition-day.mjs", "node scripts/validate-finalize-nutrition-day.mjs");
run("validate-nutrition-finalize-wiring.mjs", "node scripts/validate-nutrition-finalize-wiring.mjs");
run("validate-global-close-objective.mjs", "node scripts/validate-global-close-objective.mjs");
run("validate-proposal-close.mjs", "node scripts/validate-proposal-close.mjs");
run("validate-session-rejections.mjs", "node scripts/validate-session-rejections.mjs");
run("validate-meal-photo-estimate.mjs", "node scripts/validate-meal-photo-estimate.mjs");
run("validate-meal-estimate-output.mjs", "node scripts/validate-meal-estimate-output.mjs");
run("test-meal-estimate-no-template.mjs", "node scripts/test-meal-estimate-no-template.mjs");
run("test-meal-estimate-reuse.mjs", "node scripts/test-meal-estimate-reuse.mjs");
run("validate-sw-cache-bump.mjs", "node scripts/validate-sw-cache-bump.mjs");
run("validate-admin-create-user.mjs", "node scripts/validate-admin-create-user.mjs");
run("validate-supabase-keepalive.mjs", "node scripts/validate-supabase-keepalive.mjs");
run("validate-notify-schedule.mjs", "node scripts/validate-notify-schedule.mjs");
run("test-notify-latency.mjs", "node scripts/test-notify-latency.mjs");
run("test-whatsapp-reminders.mjs (REQ-255)", "node scripts/test-whatsapp-reminders.mjs");
run("validate-reminder-journey.mjs", "node scripts/validate-reminder-journey.mjs");
run("validate-vapid-key.mjs", "node scripts/validate-vapid-key.mjs");
run("validate-notify-push-ready.mjs", "node scripts/validate-notify-push-ready.mjs");
run("validate-deploy-allowlist.mjs", "node scripts/validate-deploy-allowlist.mjs");
run("validate-coach-plan-labels.mjs", "node scripts/validate-coach-plan-labels.mjs");
run("validate-plan-version-for-date.mjs", "node scripts/validate-plan-version-for-date.mjs");
run("validate-diet-contract.mjs", "node scripts/validate-diet-contract.mjs");
run("validate-diet-contract-diff.mjs", "node scripts/validate-diet-contract-diff.mjs");
run("validate-diet-contract-runtime-notice.mjs", "node scripts/validate-diet-contract-runtime-notice.mjs");
run("validate-nutrition-catalog.mjs", "node scripts/validate-nutrition-catalog.mjs");
run("validate-cooking-level.mjs", "node scripts/validate-cooking-level.mjs");
run("validate-cuisine-preferences.mjs", "node scripts/validate-cuisine-preferences.mjs");
run("validate-meal-variety.mjs", "node scripts/validate-meal-variety.mjs");
run("validate-habitual-meals.mjs", "node scripts/validate-habitual-meals.mjs");
run("validate-known-meals.mjs", "node scripts/validate-known-meals.mjs");
run("validate-simple-dishes.mjs", "node scripts/validate-simple-dishes.mjs");
run("validate-food-chat.mjs", "node scripts/validate-food-chat.mjs");
run("validate-intake-analysis.mjs", "node scripts/validate-intake-analysis.mjs");
run("validate-grow-catalog.mjs", "node scripts/validate-grow-catalog.mjs");
run("validate-nutrition-solver.mjs", "node scripts/validate-nutrition-solver.mjs");
run("validate-diet-fruit.mjs", "node scripts/validate-diet-fruit.mjs");
run("validate-nutrition-week-planner.mjs", "node scripts/validate-nutrition-week-planner.mjs");
run("validate-nutrition-plan-snapshot.mjs", "node scripts/validate-nutrition-plan-snapshot.mjs");
run("validate-nutrition-replacements.mjs", "node scripts/validate-nutrition-replacements.mjs");
run("test-meal-value-replacement.mjs", "node scripts/test-meal-value-replacement.mjs");
run("test-nutritionplan-priority.mjs", "node scripts/test-nutritionplan-priority.mjs");
run("validate-blocked-dishes.mjs", "node scripts/validate-blocked-dishes.mjs");
run("validate-nutrition-coach-contract.mjs", "node scripts/validate-nutrition-coach-contract.mjs");
run("validate-first-day-preferences.mjs", "node scripts/validate-first-day-preferences.mjs");
run("validate-meal-option-reroll.mjs", "node scripts/validate-meal-option-reroll.mjs");
run("validate-high-protein-prompt.mjs", "node scripts/validate-high-protein-prompt.mjs");
run("validate-slot-budget-prompt.mjs", "node scripts/validate-slot-budget-prompt.mjs");
run("validate-placeholder-meals.mjs", "node scripts/validate-placeholder-meals.mjs");
run("validate-coach-prompt-version.mjs", "node scripts/validate-coach-prompt-version.mjs");
run("validate-week-skip-past.mjs", "node scripts/validate-week-skip-past.mjs");
run("validate-day-scope-in-context.mjs", "node scripts/validate-day-scope-in-context.mjs");
run("validate-preference-cache-invalidation.mjs", "node scripts/validate-preference-cache-invalidation.mjs");
run("validate-diet-completion-fallback.mjs", "node scripts/validate-diet-completion-fallback.mjs");
run("validate-retry-feedback.mjs", "node scripts/validate-retry-feedback.mjs");
run("validate-home-macro-ring-first.mjs", "node scripts/validate-home-macro-ring-first.mjs");
run("test-checkin-goal-mapping.mjs", "node scripts/test-checkin-goal-mapping.mjs");
run("validate-meal-reorder-skip.mjs", "node scripts/validate-meal-reorder-skip.mjs");
run("validate-gap-snack.mjs", "node scripts/validate-gap-snack.mjs");
run("validate-portion-editing.mjs", "node scripts/validate-portion-editing.mjs");
run("validate-gap-snack-pending.mjs", "node scripts/validate-gap-snack-pending.mjs");
run("validate-coach-quota.mjs", "node scripts/validate-coach-quota.mjs");
run("validate-coach-structured-output.mjs", "node scripts/validate-coach-structured-output.mjs");
run("test-coach-quota.mjs", "node scripts/test-coach-quota.mjs");
run("validate-privacy.mjs", "node scripts/validate-privacy.mjs");
run("validate-password-toggle.mjs", "node scripts/validate-password-toggle.mjs");
run("validate-onboarding-copy.mjs", "node scripts/validate-onboarding-copy.mjs");
run("test-profile-questions.mjs", "node scripts/test-profile-questions.mjs");
run("test-onboarding-analytics.mjs", "node scripts/test-onboarding-analytics.mjs");
run("validate-onboarding-first-week.mjs", "node scripts/validate-onboarding-first-week.mjs");
run("validate-onboarding-macro-reconcile.mjs", "node scripts/validate-onboarding-macro-reconcile.mjs");
run("validate-training-onboarding-decisions.mjs", "node scripts/validate-training-onboarding-decisions.mjs");
run("validate-training-safety-mode.mjs", "node scripts/validate-training-safety-mode.mjs");
run("validate-splits.mjs", "node scripts/validate-splits.mjs");
run("validate-strength-only-schedule.mjs", "node scripts/validate-strength-only-schedule.mjs");
run("validate-training-day-kinds.mjs", "node scripts/validate-training-day-kinds.mjs");
run("validate-indoor-cycling.mjs", "node scripts/validate-indoor-cycling.mjs");
run("validate-e2e-training-fixture.mjs", "node scripts/validate-e2e-training-fixture.mjs");
run("validate-e2e-captures.mjs", "node scripts/validate-e2e-captures.mjs");
run("test-sync-conflicts.mjs", "node scripts/test-sync-conflicts.mjs");
run("validate-sync-safe-merge.mjs", "node scripts/validate-sync-safe-merge.mjs");
run("test-admin-api.mjs", "node scripts/test-admin-api.mjs");
run("test-admin-beta-api.mjs", "node scripts/test-admin-beta-api.mjs");
run("test-admin-beta-signup.mjs", "node scripts/test-admin-beta-signup.mjs");
run("test-admin-reset.mjs", "node scripts/test-admin-reset.mjs");
run("test-beta-recruitment-api.mjs", "node scripts/test-beta-recruitment-api.mjs");
run("test-unete-api.mjs", "node scripts/test-unete-api.mjs");
run("test-meta-capi.mjs (REQ-376: Purchase por la API de conversiones)", "node scripts/test-meta-capi.mjs");
run("invite-beta-tester.mjs --self-test", "node scripts/invite-beta-tester.mjs --self-test");
run("test-invite-signup-api.mjs", "node scripts/test-invite-signup-api.mjs");
run("test-webhook-refund.mjs", "node scripts/test-webhook-refund.mjs");
run("test-webhook-renewal.mjs", "node scripts/test-webhook-renewal.mjs");
run("test-service-worker-cache.mjs", "node scripts/test-service-worker-cache.mjs");

// ── Validadores de SQL y datos ───────────────────────────────────────────────
console.log("\n[ SQL y datos ]");
run("supabase/validate.mjs (recetas y macros)", "node supabase/validate.mjs");
run("validate-migrations.mjs", "node scripts/validate-migrations.mjs");
run("test-referrals.mjs (PostgreSQL y campaña)", "node scripts/test-referrals.mjs");
run("test-streak-friends.mjs (PostgreSQL/RLS)", "node scripts/test-streak-friends.mjs");
run("test-tienda-culqi.mjs (tienda, Culqi y Libro de Reclamaciones)", "node scripts/test-tienda-culqi.mjs");
run("test-suscripcion-culqi.mjs (suscripción mensual, REQ-355)", "node scripts/test-suscripcion-culqi.mjs");
run("test-suscripcion-gestion.mjs (estado, cancelación y correos de la suscripción, REQ-357)", "node scripts/test-suscripcion-gestion.mjs");
run("test-origen-campana.mjs (REQ-370: origen de campaña hasta la compra)", "node scripts/test-origen-campana.mjs");
run("test-plan-expiry.mjs (avisos de vencimiento de planes pagados)", "node scripts/test-plan-expiry.mjs");

// ── Auditorías de seguridad y calidad ───────────────────────────────────────
console.log("\n[ Seguridad y calidad ]");
run("validate-docs-index.mjs", "node scripts/validate-docs-index.mjs");
run("native-next-task.mjs --validate (plan de migración nativa)", "node scripts/native-next-task.mjs --validate");
run("audit-secrets.mjs", "node scripts/audit-secrets.mjs");
run("audit-html.mjs", "node scripts/audit-html.mjs");
run("validate-css-tokens.mjs", "node scripts/validate-css-tokens.mjs");
run("validate-cdn-pins.mjs", "node scripts/validate-cdn-pins.mjs");
run("validate-beta-form-values.mjs", "node scripts/validate-beta-form-values.mjs");
run("validate-meta-pixel.mjs (REQ-376: píxel solo en la web pública, sin datos personales)", "node scripts/validate-meta-pixel.mjs");

// ── Suite E2E de journeys críticos (REQ-96) ──────────────────────────────────
// Recorre la app real en Chromium headless con la red 100% mockeada
// (tests/e2e/helpers.js): 0 llamadas externas, 0 dependencia de producción.
console.log("\n[ E2E de journeys críticos (Playwright) ]");
if (!existsSync(join(ROOT, "node_modules", "@playwright", "test"))) {
  results.push({
    label: "Suite E2E (npx playwright test)",
    ok: false,
    detail: "Falta @playwright/test. Corre: npm install && npx playwright install chromium",
  });
  console.error("  ✗ Suite E2E: falta @playwright/test — corre `npm install && npx playwright install chromium`");
} else {
  // Reintento explícito tras una pasada completa: Playwright conserva los
  // fallidos en .last-run.json. Por defecto siempre se ejecuta toda la suite.
  const retryFailed = process.env.E2E_RETRY_FAILED === "1";
  run(retryFailed ? "Suite E2E (reintento de fallidos)" : "Suite E2E (npx playwright test)",
    `npx playwright test --reporter=list${retryFailed ? " --last-failed" : ""}`,
    // La suite completa supera 200 journeys; reserva 15 min para entornos CI pequeños.
    { timeout: Number(process.env.E2E_TIMEOUT_MS) || 900_000, stdio: "inherit" });
}

// ── Resumen ──────────────────────────────────────────────────────────────────
const passed = results.filter(r => r.ok).length;
const failed = results.filter(r => !r.ok);
const total = results.length;
const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

console.log(`\n${"─".repeat(44)}`);
console.log(`${passed}/${total} checks pasaron en ${elapsed} s.`);

if (failed.length) {
  console.error(`\n✗ ${failed.length} check(s) bloqueante(s):`);
  failed.forEach(f => console.error(`  - ${f.label}`));
  if (WARN_ONLY) {
    console.warn("\n⚠ --warn-only: se reportan errores pero el proceso sale con 0.");
    process.exit(0);
  }
  console.error("\nCorregir estos errores antes de hacer push a producción.");
  process.exit(1);
}

console.log("✓ Release gate: todos los checks pasaron.");
