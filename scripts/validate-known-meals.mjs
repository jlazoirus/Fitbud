#!/usr/bin/env node
// REQ-429: lo que el usuario ya registró, aunque sea una vez, va antes que el catálogo
// en el menú y en «Otra opción», por tipo de comida y sin saltarse restricciones.
import assert from "node:assert/strict";
import "../js/nutrition-pure.js";
import "../js/nutrition-domain.js";
import { parseCatalog } from "./seed-catalog.mjs";

const d = globalThis.FITBUD_NUTRITION_DOMAIN;
const catalog = parseCatalog();
const prefs = { mealCount: 4, diet: ["omnivoro"], cookingLevel: "basic" };
const target = { kcal: 2200, p: 150, c: 230, f: 70 };
const own = (slot, nombre, extra) => ({ slot_id: slot, nombre, dishSlug: null, kcal: 600, p: 40, c: 60, f: 18, ...extra });
const day = (date, ...meals) => ({ date, meals });
const dates = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 11, 7 + i)).toISOString().slice(0, 10));
const pick = (known, slot, opts) => dates.map((date) => (d.knownMealsForDate(known, { date, slots: [slot], ...opts })[slot] || {}).nombre);

// ── 1. Una sola vez basta, por tipo de comida ────────────────────────────────
{
  const known = d.knownMealsFromHistory([day("2026-12-01", own("almuerzo", "Arroz con pollo"), own("merienda", "Yogur con fruta"), own("extra", "Pan con palta"))]);
  assert.deepEqual(Object.keys(known).sort(), ["almuerzo", "other", "snack"]);
  assert.equal(known.almuerzo[0].count, 1);
  assert.deepEqual(new Set(pick(known, "almuerzo")), new Set(["Arroz con pollo"]), "un almuerzo registrado una vez se sugiere antes que el catálogo");
  assert.deepEqual(new Set(pick(known, "media_manana")), new Set(["Yogur con fruta"]), "los snacks comparten lista entre momentos");
  assert.deepEqual(new Set(pick(known, "cena")), new Set([undefined]), "sin cenas registradas decide el catálogo");
  assert.deepEqual(d.knownMealsFromHistory([]), {}, "sin registros no hay nada conocido");
}

// ── 2. Quien alterna platos los recibe todos, más los que más come ───────────
{
  const names = ["A", "B", "C", "D"];
  const known = d.knownMealsFromHistory(Array.from({ length: 12 }, (_, i) => day(`2026-11-${String(i + 1).padStart(2, "0")}`, own("almuerzo", names[i % 4]))));
  const seen = pick(known, "almuerzo");
  assert.deepEqual(new Set(seen), new Set(names), "alternar 4 almuerzos los devuelve los 4");
  assert.ok(seen.every((name, i) => !i || name !== seen[i - 1]), "no repite dos días seguidos");
  assert.notDeepEqual(seen, pick(known, "almuerzo", { turn: 1 }), "otro turno cambia la combinación");
  assert.deepEqual(seen, pick(known, "almuerzo"), "la misma fecha da siempre lo mismo");
  const weighted = d.knownMealsFromHistory([...Array.from({ length: 5 }, (_, i) => day(`2026-11-0${i + 1}`, own("cena", "Tortilla"))), day("2026-11-07", own("cena", "Sopa"))]);
  const dinners = pick(weighted, "cena");
  assert.ok(dinners.filter((n) => n === "Tortilla").length > dinners.filter((n) => n === "Sopa").length && dinners.includes("Sopa"), "lo más repetido sale más, sin tapar lo demás");
  // Lo de ayer no vuelve hoy si hay otra.
  const fresh = d.knownMealsFromHistory([day("2026-12-06", own("almuerzo", "A")), day("2026-12-05", own("almuerzo", "B"))]);
  assert.equal(d.knownMealsForDate(fresh, { date: "2026-12-07", slots: ["almuerzo"] }).almuerzo.nombre, "B");
}

// ── 3. Hábito claro, repetidos en el día, pausa y restricciones ──────────────
{
  const history = [...Array.from({ length: 5 }, (_, i) => day(`2026-11-0${i + 1}`, own("desayuno", "Avena"))), day("2026-11-06", own("desayuno", "Pan con huevo"))];
  const known = d.knownMealsFromHistory(history), habits = d.learnHabitualMeals(history).bySlot;
  assert.deepEqual(new Set(pick(known, "desayuno", { habits })), new Set(["Avena"]), "si casi siempre desayuna lo mismo, se sugiere lo mismo");
  const both = d.knownMealsFromHistory([day("2026-12-01", own("almuerzo", "Guiso"), own("cena", "Guiso"))]);
  const sameDay = d.knownMealsForDate(both, { date: "2026-12-08", slots: ["almuerzo", "cena"] });
  assert.equal(sameDay.almuerzo.nombre, "Guiso");
  assert.ok(!sameDay.cena, "el mismo plato no sale dos veces en un día");
  assert.ok(!d.knownMealsForDate(both, { date: "2026-12-08", slots: ["almuerzo"], taken: ["Guiso"] }).almuerzo, "ni si ya está registrado ese día");
  const paused = d.knownMealsFromHistory(history, { paused: { desayuno: ["pan_con_huevo", "avena"] } });
  assert.ok(!paused.desayuno, "lo que se salta o se cambia (REQ-412) no entra");

  const egg = own("desayuno", "Pan con huevo"), chicken = own("almuerzo", "Arroz con pollo");
  const v = (meal) => d.knownMealsFromHistory([day("2026-12-01", meal)])[d.mealTypeForSlot(meal.slot_id)][0];
  assert.equal(d.knownMealMode(v(egg), "desayuno", prefs, catalog), "fixed");
  assert.equal(d.knownMealMode(v(egg), "desayuno", { ...prefs, allergies: "huevo" }, catalog), "", "una alergia nueva la excluye");
  assert.equal(d.knownMealMode(v(chicken), "almuerzo", { ...prefs, diet: ["vegetariano"] }, catalog), "", "y el patrón alimentario también");
  assert.equal(d.knownMealMode(v(egg), "desayuno", { ...prefs, blockedDishes: [{ key: "pan-con-huevo", name: "Pan con huevo" }] }, catalog), "", "y «No me gusta»");
  // Un plato del catálogo que no es de esa franja se sirve con lo que registró el usuario.
  const oats = v(own("cena", "Avena proteica", { dishSlug: "avena-proteica" }));
  assert.equal(d.knownMealMode(oats, "desayuno", prefs, catalog), "solve");
  assert.equal(d.knownMealMode(oats, "cena", prefs, catalog), "fixed");
  const served = d.serveKnownMeal(oats, "cena", { kcal: 750, p: 50, c: 70, f: 20 }, prefs, catalog);
  assert.equal(served.nombre, "Avena proteica"); assert.equal(served.kcal, 750); assert.equal(served.habit, true);
}

// ── 4. El día y la semana: tus platos ganan a cualquier propuesta ────────────
{
  const slots = d.mealSlotTargets(target, prefs).map((s) => ({ id: s.id, slot: s.slot }));
  const habitualBySlot = { almuerzo: { nombre: "Fajitas de pollo con pimientos", dishSlug: "fajitas-de-pollo-con-pimientos" } };
  // La propuesta puso ese plato en otra franja: se queda donde el usuario lo come.
  const closed = d.finalizeNutritionDay({ prefs, dayTarget: target, catalog, slots, date: "2026-12-08", habitualBySlot, noComplement: true,
    proposal: [{ slot_id: "almuerzo", nombre: "Wrap de atún, palta y lechuga" }, { slot_id: "cena", nombre: "Pollo rostizado con ensalada y palta" }] });
  assert.equal(closed.comidas.find((c) => c.slot_id === "almuerzo").dishSlug, "fajitas-de-pollo-con-pimientos");
  assert.equal(closed.comidas.length, slots.length, "sin plato ajeno de complemento");
  assert.equal(new Set(closed.comidas.map((c) => c.nombre)).size, slots.length);
  const week = d.planNutritionWeek({ prefs, dayTarget: target, catalog, numDays: 2, startDate: "2026-12-08", habitualByDay: [habitualBySlot, null] });
  assert.equal(week.days[0].comidas.find((c) => c.slot_id === "almuerzo").habit, true);
  assert.ok(!week.days[1].comidas.some((c) => c.habit));
}

// ── 5. Las líneas por gramos no se pierden cuando la última vez solo hay totales ──
{
  const lines = [{ nombre: "Pollo", gramos: 150, base: { kcal: 165, p: 31, c: 0, f: 3.6 } }];
  const history = [day("2026-12-02", own("almuerzo", "Pollo", { ingredientes: [] })), day("2026-12-01", own("almuerzo", "Pollo", { ingredientes: lines }))];
  assert.equal(d.knownMealsFromHistory(history).almuerzo[0].ingredientes.length, 1);
  assert.equal(d.learnHabitualMeals(history).bySlot.almuerzo.ingredientes.length, 1);
}
console.log("REQ-429 tus comidas antes que el catálogo — OK");
