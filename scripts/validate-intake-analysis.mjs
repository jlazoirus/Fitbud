import assert from "node:assert/strict";
import "../js/nutrition-pure.js";
import "../js/nutrition-domain.js";

const { analyzeIntakeDays } = globalThis.FITBUD_NUTRITION_DOMAIN;
const target = { kcal: 2000, p: 125, c: 235, f: 65 };
const slots = [{ id: "desayuno", slot: "Desayuno" }, { id: "merienda", slot: "Merienda" }];
const breakfast = { slot_id: "desayuno", nombre: "Avena", kcal: 350, p: 12,
  ingredientes: [{ ingredient_id: 1, grams: 80 }] };
const snack = { slot_id: "merienda", nombre: "Lentejas", kcal: 200, p: 14 };
const catalog = { ingredients: [
  { id: 1, name: "Avena", kcal: 375, protein_g: 12 },
  { id: 2, name: "Pollo", kcal: 165, protein_g: 31 },
  { id: 3, name: "Lentejas", kcal: 135, protein_g: 33 },
] };
const rows = Array.from({ length: 3 }, (_, i) => ({
  totals: { kcal: 1200 + i * 100, p: 60, c: 150, f: 40 },
  meals: i === 0 ? [breakfast, snack] : [breakfast],
}));
const result = analyzeIntakeDays(rows, target, slots, { prefs: { diet: ["vegano"] }, catalog });
assert.deepEqual(result.average, { kcal: 1300, p: 60, c: 150, f: 40 });
assert.equal(result.bySlot[0].repeated, "Avena");
assert.equal(result.bySlot[1].missed, 2);
assert.equal(result.highlight.label, "Desayuno");
assert.equal(result.changes.length, 3);
assert.equal(result.changes.find(change => change.type === "add").ingredient, "Lentejas");
assert.equal(result.changes.find(change => change.type === "portion").grams, 20);
assert.equal(result.changes.find(change => change.type === "fill").dish, "Lentejas");
assert.deepEqual(analyzeIntakeDays(rows.map(row => ({ ...row, totals: target })), target, slots).changes, []);
assert.deepEqual(analyzeIntakeDays([], target, slots).changes, []);
const manual = rows.map(row => ({ ...row, totals: { ...target, kcal: 2500 },
  meals: [{ ...breakfast, ingredientes: [] }] }));
assert.equal(analyzeIntakeDays(manual, target, slots).changes[0].factor, 0.75);
const swapRows = [
  ...manual.slice(0, 2),
  { totals: manual[0].totals, meals: [{ slot_id: "desayuno", nombre: "Fruta", dishSlug: "fruta", kcal: 120, p: 2 }] },
];
assert.equal(analyzeIntakeDays(swapRows, { ...target, p: 0 }, slots).changes.find(change => change.type === "swap").replacement, "Fruta");
console.log("Análisis de registros, restricciones y sugerencias: OK");

// ── REQ-413: mejoras del check-in (drop, tope, descartadas y aplicación) ─────
{
  const { improveMealEntry, improvementKey, mealSlotTargets } = globalThis.FITBUD_NUTRITION_DOMAIN;
  const day3 = [...slots, { id: "cena", slot: "Cena" }];
  const opts = { prefs: { diet: ["vegano"] }, catalog, drop: true, max: 2 };
  const weekly = analyzeIntakeDays(rows, target, day3, opts);
  assert.deepEqual(weekly.changes.map(c => c.type).sort(), ["add", "drop"], "máximo 2: la proteína y la franja que casi no se registra");
  assert.equal(weekly.changes.find(c => c.type === "drop").slot, "cena");
  const next = analyzeIntakeDays(rows, target, day3, { ...opts, skip: weekly.changes.map(improvementKey) });
  assert.ok(next.changes.every(c => !weekly.changes.some(old => improvementKey(old) === improvementKey(c))), "lo respondido no vuelve");
  assert.ok(!analyzeIntakeDays(rows, target, day3, { ...opts, drop: false }).changes.some(c => c.type === "drop"), "«Así comes» no propone quitar franjas");
  assert.ok(!analyzeIntakeDays(rows, target, slots, opts).changes.some(c => c.type === "drop"), "con 2 comidas no se quita ninguna");
  const later = rows.map(row => ({ ...row, slots: ["desayuno", "merienda"] }));
  assert.ok(!analyzeIntakeDays(later, target, day3, opts).changes.some(c => c.slot === "cena" && c.type === "drop"), "una franja nueva no cuenta como saltada");
  assert.deepEqual(analyzeIntakeDays(rows.map(row => ({ ...row, totals: target })), target, day3, opts).changes, [], "en meta no se inventa nada");

  const entry = { slot_id: "desayuno", nombre: "Avena", kcal: 300, proteina_g: 10, carbohidratos_g: 50, grasa_g: 5, ingredientes: [{ nombre: "Avena", gramos: 80 }] };
  const added = improveMealEntry(entry, { type: "add", slot: "desayuno", dish: "Avena", ingredient: "Lentejas", grams: 50, delta: { kcal: 68, p: 17, c: 0, f: 0 } });
  assert.deepEqual([added.kcal, added.proteina_g, added.ingredientes.length, entry.ingredientes.length], [368, 27, 2, 1]);
  const less = improveMealEntry(entry, { type: "portion", dish: "Avena", ingredient: "Avena", grams: -80, delta: { kcal: -300, p: -10, c: -50, f: -5 } });
  assert.deepEqual([less.kcal, less.ingredientes[0].gramos], [150, 40], "nunca quita más de la mitad de la línea");
  assert.equal(improveMealEntry(entry, { type: "portion", dish: "Avena", factor: 1.25 }).kcal, 375);
  assert.equal(improveMealEntry({ ...entry, nombre: "Otra" }, { type: "add", dish: "Avena" }), null);

  const ids = p => mealSlotTargets(target, p).map(s => s.id);
  assert.deepEqual(ids({ mealCount: 2, mealSlotIds: ["desayuno", "almuerzo"] }), ["desayuno", "almuerzo"], "sin cena, el día se reparte en las otras");
  assert.deepEqual(ids({ mealCount: 3, mealSlotIds: ["desayuno", "almuerzo"] }), ["desayuno", "almuerzo", "cena"], "si no calza con el número de comidas, vale la plantilla");
  assert.equal(mealSlotTargets(target, { mealCount: 2, mealSlotIds: ["desayuno", "almuerzo"] }).reduce((n, s) => n + s.target.kcal, 0), target.kcal);
  console.log("REQ-413 mejoras del check-in: OK");
}
