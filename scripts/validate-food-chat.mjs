#!/usr/bin/env node
// REQ-431: la charla inicial entiende respuestas en lenguaje normal, no insiste, y lo
// que se cuenta sirve como comida propia sin inventar valores de lo que no reconoce.
import assert from "node:assert/strict";
import "../js/nutrition-pure.js";
import "../js/nutrition-domain.js";
import "../js/food-chat.js";
import { parseCatalog } from "./seed-catalog.mjs";

const f = globalThis.FITBUD_FOOD_CHAT, d = globalThis.FITBUD_NUTRITION_DOMAIN, catalog = parseCatalog();
const all = ["desayuno", "almuerzo", "cena", "snack"];
const talk = (state, ...texts) => texts.reduce((s, text) => f.answer(s, text).state, state);

// ── 1. Partir una respuesta en comidas ───────────────────────────────────────
for (const [text, expected] of [
  ["avena con plátano, pan con huevo o yogur", ["Avena con plátano", "Pan con huevo", "Yogur"]],
  ["Normalmente desayuno pan con palta y huevo", ["Pan con palta y huevo"]],
  ["arroz, pollo y ensalada", ["Arroz, pollo y ensalada"]],
  ["arroz con pollo, lentejas, tallarines rojos", ["Arroz con pollo", "Lentejas", "Tallarines rojos"]],
  ["A veces lentejas con arroz y otras veces pescado con ensalada", ["Lentejas con arroz", "Pescado con ensalada"]],
  ["Lomo saltado. Ceviche", ["Lomo saltado", "Ceviche"]],
  ["pan con queso\navena", ["Pan con queso", "Avena"]],
  ["pollo con arroz, ensalada y palta", ["Pollo con arroz, ensalada y palta"]],
]) assert.deepEqual(f.splitMeals(text), expected, text);
assert.deepEqual(f.splitAvoid("No me gusta el pescado ni la betarraga, tampoco el hígado"), ["pescado", "betarraga", "hígado"]);
assert.equal(f.splitMeals("a, b o c con " + "x".repeat(300))[0].length <= 80, true);

// ── 2. La conversación: avanza, repregunta una vez y termina ─────────────────
{
  let s = f.start(["almuerzo", "desayuno"]);
  assert.deepEqual(s.topics, ["desayuno", "almuerzo", "avoid"], "solo pregunta por las comidas que la persona hace");
  let r = f.answer(s, "no sé, depende");
  assert.equal(r.state.at, 0); assert.match(f.question(r.state).text, /ayer/, "ante una duda, una pregunta más fácil");
  r = f.answer(r.state, "varía");
  assert.equal(r.state.at, 1, "no insiste una tercera vez"); assert.ok(!r.state.meals.desayuno);
  r = f.answer(r.state, "Arroz con pollo", (name) => /pollo/.test(name));
  assert.match(r.reply, /Anotado: arroz con pollo\./); assert.match(r.reply, /no saldrá en tu menú/, "avisa si choca con su perfil");
  r = f.answer(r.state, "No me gusta el brócoli");
  assert.deepEqual(r.state.avoid, ["brócoli"]); assert.equal(f.question(r.state), null);
  assert.equal(f.answer(s, "   ").state, s, "un mensaje vacío no avanza");
}
{
  const s = talk(f.start(all), "No desayuno", "Lentejas con arroz o ceviche", "Lo mismo que en el almuerzo", "Nada entre comidas", "Como de todo");
  assert.deepEqual(s.meals, { almuerzo: ["Lentejas con arroz", "Ceviche"], cena: ["Lentejas con arroz", "Ceviche"] });
  assert.deepEqual(s.avoid, []); assert.equal(f.question(s), null);
  const dinner = talk(f.start(["almuerzo", "cena"]), "no almuerzo");
  assert.ok(!f.question(dinner).chips.some((c) => /Lo mismo/.test(c)), "sin almuerzos no ofrece «lo mismo»");
  assert.ok(!f.question(f.start(all), (name) => !/huevo/i.test(name)).chips.includes("Pan con huevo"), "los ejemplos respetan el perfil");
}
// Ningún texto de la charla usa vocabulario técnico (REQ-31).
assert.doesNotMatch(JSON.stringify(f.TOPICS), /\b(IA|inteligencia artificial|modelo|prompt|token|cuota)\b/i);

// ── 3. De palabras a alimentos: todos los ejemplos funcionan, lo desconocido no se inventa
for (const [topic, info] of Object.entries(f.TOPICS)) if (topic !== "avoid") for (const chip of info.chips) if (!/^Lo mismo/.test(chip)) assert.ok(f.linesForMeal(chip, catalog), `ejemplo sin valores: ${chip}`);
assert.deepEqual(f.linesForMeal("2 huevos revueltos con pan integral", catalog).map((l) => l.nombre).sort(), ["Huevo entero", "Pan integral"]);
assert.deepEqual(f.linesForMeal("café con leche y tostadas", catalog).map((l) => l.nombre).sort(), ["Leche descremada", "Pan de molde"]);
for (const name of ["Tamal con café", "Sopa de quinua", "Arroz con leche", "Papa a la huancaína", "Agua"]) assert.equal(f.linesForMeal(name, catalog), null, name);
assert.ok(f.linesForMeal("Arroz con pollo", catalog).every((l) => l.base.kcal > 0 && l.gramos > 0) && f.linesForMeal("Arroz con pollo", catalog).some((l) => l.base.p > 20));

// ── 4. Lo contado entra al menú como comida propia, detrás de lo registrado ──
{
  const usual = { desayuno: ["Pan con huevo"], almuerzo: ["Arroz con pollo", "Tamal con café"] };
  const row = f.historyRow(usual, catalog, "2026-12-01");
  assert.deepEqual(row.meals.map((m) => m.nombre), ["Pan con huevo", "Arroz con pollo"], "lo que no se reconoce espera a que se registre");
  assert.equal(f.historyRow(usual, catalog, "2026-12-01", new Set(["pan con huevo", "arroz con pollo"])), null, "lo ya registrado usa sus valores reales");
  assert.equal(f.historyRow(null, catalog, "2026-12-01"), null);
  const known = d.knownMealsFromHistory([row]), prefs = { mealCount: 3, diet: ["omnivoro"], cookingLevel: "basic" };
  const picked = d.knownMealsForDate(known, { date: "2026-12-30", slots: ["desayuno", "almuerzo", "cena"] });
  assert.equal(picked.desayuno.nombre, "Pan con huevo"); assert.ok(!picked.cena);
  const served = d.serveKnownMeal(picked.almuerzo, "almuerzo", { kcal: 800, p: 55, c: 85, f: 24 }, prefs, catalog);
  assert.equal(served.nombre, "Arroz con pollo"); assert.ok(Math.abs(served.kcal - 800) < 60, `porción ajustada: ${served.kcal}`); assert.equal(served.ingredientes.length, 2);
  assert.equal(d.serveKnownMeal(picked.desayuno, "desayuno", { kcal: 500, p: 30, c: 50, f: 15 }, { ...prefs, allergies: "huevo" }, catalog), null, "la alergia manda");
}
console.log("REQ-431 charla inicial de gustos — OK");
