#!/usr/bin/env node
// REQ-360/412: el menú nuevo repite lo que el usuario come en cada franja ("si
// siempre desayunas lo mismo, se sugiere lo mismo") y evita lo que no cumple, sin saltarse restricciones ni comidas registradas.
import assert from "node:assert/strict";
import "../js/nutrition-pure.js";
import "../js/nutrition-domain.js";
import { parseCatalog } from "./seed-catalog.mjs";

const d = globalThis.FITBUD_NUTRITION_DOMAIN;
assert.ok(d && d.learnHabitualMeals && d.dayMeetsMacroGoal, "el dominio expone learnHabitualMeals y dayMeetsMacroGoal");

const target = { kcal: 2000, p: 150, c: 205, f: 64 };
const hit = { kcal: 1980, p: 146, c: 200, f: 66 };
const miss = { kcal: 1500, p: 90, c: 150, f: 50 };

// ── 1. Criterio de "día en meta" ─────────────────────────────────────────────
assert.equal(d.dayMeetsMacroGoal(hit, target), true, "kcal ±10 % y proteína ≥90 % cuenta como día en meta");
assert.equal(d.dayMeetsMacroGoal({ kcal: 2250, p: 150 }, target), false, "kcal +12.5 % no está en meta");
assert.equal(d.dayMeetsMacroGoal({ kcal: 2000, p: 130 }, target), false, "proteína <90 % no está en meta");
assert.equal(d.dayMeetsMacroGoal({ kcal: 0, p: 0 }, target), false, "un día vacío no está en meta");

function day(date, totals, breakfast, lunch) {
  return {
    date, totals, target,
    meals: [
      { slot_id: "desayuno", nombre: breakfast.nombre, dishSlug: breakfast.slug || null },
      { slot_id: "almuerzo", nombre: lunch, dishSlug: null },
    ],
  };
}
const avena = { nombre: "Avena, maní y coco", slug: "avena-mani-y-coco" };
const huevos = { nombre: "Huevos revueltos", slug: "huevos-revueltos" };
const lunches = ["Pollo con arroz", "Lomo saltado", "Ensalada de atún", "Pasta con pavo", "Quinoa con pollo", "Tacos", "Ceviche"];

// ── 2. REQ-412: basta con repetirlo 2 veces, aunque el día no quede en meta ───
assert.equal(d.learnHabitualMeals([day("2026-10-01", miss, avena, lunches[0])]).ready, false, "una sola vez no es hábito");
const twoDays = [day("2026-10-01", miss, avena, lunches[0]), day("2026-10-02", miss, avena, lunches[1])];
assert.equal(d.learnHabitualMeals(twoDays).bySlot.desayuno.dishSlug, "avena-mani-y-coco", "2 de 2 desayunos fuera de meta es hábito");

// ── 3. Una semana: desayuno repetido → hábito; almuerzo variado → no ─────────
const week = [
  ...Array.from({ length: 5 }, (_, i) => day(`2026-10-0${i + 1}`, i % 2 ? hit : miss, avena, lunches[i])),
  day("2026-10-06", hit, huevos, lunches[5]),
  day("2026-10-07", miss, huevos, lunches[6]),
];
const learned = d.learnHabitualMeals(week);
assert.equal(learned.ready, true);
assert.equal(learned.loggedDays, 7);
assert.equal(learned.bySlot.desayuno && learned.bySlot.desayuno.dishSlug, "avena-mani-y-coco", "el desayuno de siempre es el hábito");
assert.equal(learned.bySlot.desayuno.count, 5);
assert.ok(!learned.bySlot.almuerzo, "un almuerzo distinto cada día no es un hábito");

// Menos de la mitad de los días de la franja → no hay hábito.
const mixed = Array.from({ length: 8 }, (_, i) => day(`2026-10-${String(i + 1).padStart(2, "0")}`, hit,
  i < 3 ? avena : { nombre: `Desayuno ${i}`, slug: null }, lunches[i % 7]));
assert.ok(!d.learnHabitualMeals(mixed).bySlot.desayuno, "3 de 8 días no alcanza la mitad");

// ── 4. El motor determinista repite el desayuno habitual toda la semana ──────
const catalog = parseCatalog();
const prefs = { mealCount: 4, diet: ["omnivoro"] };
const slots = d.mealSlotTargets(target, prefs).map(s => ({ id: s.id, slot: s.slot }));
const habitualBySlot = { desayuno: { dishSlug: "avena-mani-y-coco", nombre: "Avena, maní y coco" } };
const base = d.planNutritionWeek({ prefs, dayTarget: target, catalog, startDate: "2026-11-09", varietySeed: "user-a" });
const baseBreakfasts = base.days.map(x => x.comidas.find(c => c.slot_id === "desayuno").dishSlug);
assert.ok(baseBreakfasts.filter(s => s === "avena-mani-y-coco").length < 7, "sin hábitos, el desayuno rota");

const withHabit = d.planNutritionWeek({ prefs, dayTarget: target, catalog, startDate: "2026-11-09", varietySeed: "user-a", habitualBySlot });
withHabit.days.forEach((x, i) => {
  const breakfast = x.comidas.find(c => c.slot_id === "desayuno");
  assert.equal(breakfast.dishSlug, "avena-mani-y-coco", `día ${i + 1}: se sugiere el desayuno de siempre`);
  assert.equal(breakfast.habit, true, "la comida queda marcada como habitual");
});
const otherSlots = withHabit.days.map(x => x.comidas.filter(c => c.slot_id !== "desayuno").map(c => c.dishSlug).join(","));
assert.ok(new Set(otherSlots).size > 1, "las franjas sin hábito mantienen variedad");
assert.ok(!withHabit.variety.warnings.some(w => w.slot === "desayuno"), "repetir el hábito no se reporta como falta de variedad");

// El plato habitual de una franja queda reservado: otra franja no lo repite el mismo día.
{
  const ingredients = [
    { id: 1, slug: "pechuga-de-pollo", name: "Pechuga de pollo", kcal: 165, protein_g: 31, carbs_g: 0, fat_g: 3.6 },
    { id: 2, slug: "arroz-cocido", name: "Arroz cocido", kcal: 130, protein_g: 2.7, carbs_g: 28, fat_g: 0.3 },
    { id: 3, slug: "aceite-de-oliva", name: "Aceite de oliva", kcal: 884, protein_g: 0, carbs_g: 0, fat_g: 100 },
    { id: 4, slug: "papa", name: "Papa", kcal: 77, protein_g: 2, carbs_g: 17, fat_g: 0.1 },
  ];
  const both = ["almuerzo", "cena"];
  const dishes = [
    { id: 1, slug: "pollo-con-arroz", name: "Pollo con arroz", compatible_slots: both, diet_tags: ["omnivoro"] },
    { id: 2, slug: "pollo-con-papa", name: "Pollo con papa", compatible_slots: both, diet_tags: ["omnivoro"] },
    { id: 3, slug: "arroz-con-pollo", name: "Arroz con pollo", compatible_slots: both, diet_tags: ["omnivoro"] },
  ];
  const line = (dish_id, ingredient_id, grams) => ({ dish_id, ingredient_id, grams, scalable: true, min_g: Math.round(grams * 0.5), max_g: grams * 2, step_g: 5 });
  const mini = { ingredients, dishes, dishIng: [
    line(1, 1, 180), line(1, 2, 220), line(1, 3, 8),
    line(2, 1, 180), line(2, 4, 300), line(2, 3, 8),
    line(3, 1, 150), line(3, 2, 260), line(3, 3, 10),
  ] };
  const miniSlots = [{ id: "almuerzo", slot: "Almuerzo" }, { id: "cena", slot: "Cena" }];
  const miniTarget = { kcal: 1400, p: 110, c: 140, f: 35 };
  const miniPrefs = { mealCount: 2, diet: ["omnivoro"] };
  const plain = d.planDeterministicNutritionDay({ prefs: miniPrefs, dayTarget: miniTarget, catalog: mini, slots: miniSlots, date: "2026-11-09" });
  const lunchPick = plain.comidas.find(c => c.slot_id === "almuerzo").dishSlug;
  // El plato que el motor elegiría para el almuerzo es el habitual de la cena.
  const habitDinner = { cena: { dishSlug: lunchPick, nombre: "Cena de siempre" } };
  const planned = d.planDeterministicNutritionDay({ prefs: miniPrefs, dayTarget: miniTarget, catalog: mini, slots: miniSlots, date: "2026-11-09", habitualBySlot: habitDinner });
  assert.equal(planned.comidas.find(c => c.slot_id === "cena").dishSlug, lunchPick, "la cena habitual se mantiene");
  assert.notEqual(planned.comidas.find(c => c.slot_id === "almuerzo").dishSlug, lunchPick, "el almuerzo no toma el plato reservado de la cena");
  const dup = d.finalizeNutritionDay({ prefs: miniPrefs, dayTarget: miniTarget, catalog: mini, slots: miniSlots, date: "2026-11-09",
    proposal: [{ slot_id: "almuerzo", nombre: "x", dishSlug: lunchPick }], habitualBySlot: habitDinner });
  const dupSlugs = dup.comidas.map(c => c.dishSlug);
  assert.equal(new Set(dupSlugs).size, dupSlugs.length, "finalize no duplica el hábito si otra franja ya tiene ese plato");
}

// ── 5. Las restricciones vigentes mandan sobre el hábito ─────────────────────
const blocked = { ...prefs, blockedDishes: [{ key: "avena-mani-y-coco", name: "Avena, maní y coco" }] };
const blockedWeek = d.planNutritionWeek({ prefs: blocked, dayTarget: target, catalog, startDate: "2026-11-09", varietySeed: "user-a", habitualBySlot });
assert.ok(blockedWeek.days.every(x => x.comidas.find(c => c.slot_id === "desayuno").dishSlug !== "avena-mani-y-coco"),
  "un plato bloqueado no vuelve aunque sea habitual");
const allergy = { ...prefs, allergies: "maní" };
const allergyDay = d.planDeterministicNutritionDay({ prefs: allergy, dayTarget: target, catalog, date: "2026-11-09", habitualBySlot });
assert.notEqual(allergyDay.comidas.find(c => c.slot_id === "desayuno").dishSlug, "avena-mani-y-coco", "una alergia excluye el hábito");

// ── 6. finalizeNutritionDay: el hábito gana a una propuesta distinta, nunca a lo registrado ──
const proposal = [{ slot_id: "desayuno", nombre: "Arepa con queso fresco", dishSlug: "arepa-con-queso-fresco" }];
const finalized = d.finalizeNutritionDay({ prefs, dayTarget: target, catalog, slots, proposal, date: "2026-11-09", habitualBySlot });
const fBreakfast = finalized.comidas.find(c => c.slot_id === "desayuno");
assert.equal(fBreakfast.dishSlug, "avena-mani-y-coco", "la propuesta distinta cede ante el desayuno habitual");
assert.equal(fBreakfast.habit, true);
assert.ok(finalized.diagnostics.some(x => x.reason === "habit_preferred"));

const locked = [{ slot_id: "desayuno", nombre: "Arepa con queso fresco", dishSlug: "arepa-con-queso-fresco", kcal: 450, proteina_g: 20, carbohidratos_g: 50, grasa_g: 18, ingredientes: [] }];
const lockedDay = d.finalizeNutritionDay({ prefs, dayTarget: target, catalog, slots, lockedMeals: locked, date: "2026-11-09", habitualBySlot });
assert.equal(lockedDay.comidas.find(c => c.slot_id === "desayuno").dishSlug, "arepa-con-queso-fresco", "lo ya registrado no se reemplaza");

const same = d.finalizeNutritionDay({ prefs, dayTarget: target, catalog, slots, date: "2026-11-09",
  proposal: [{ slot_id: "desayuno", nombre: "Avena, maní y coco", dishSlug: "avena-mani-y-coco" }], habitualBySlot });
assert.equal(same.comidas.find(c => c.slot_id === "desayuno").habit, true, "si la propuesta ya es el hábito, se marca como tal");

// Sin hábitos, finalize conserva la propuesta.
const noHabit = d.finalizeNutritionDay({ prefs, dayTarget: target, catalog, slots, proposal, date: "2026-11-09" });
assert.equal(noHabit.comidas.find(c => c.slot_id === "desayuno").dishSlug, "arepa-con-queso-fresco", "sin hábitos no cambia nada");

console.log("REQ-360 comidas habituales — OK");

// ── REQ-406: primer menú tras «Tus primeros días» (modo intake) ──────────────
{
  // Desayuno repetido 2 de 3 días completos, sin llegar a la meta: es hábito.
  const intake = [
    day("2026-11-17", miss, avena, "Pollo con arroz"),
    day("2026-11-18", miss, avena, "Lomo saltado"),
    day("2026-11-19", miss, huevos, "Pollo con arroz"),
  ];
  const first = d.learnHabitualMeals(intake, { mode: "intake" });
  assert.equal(first.ready, true, "en modo intake bastan los días completos del periodo");
  assert.equal(first.bySlot.desayuno && first.bySlot.desayuno.dishSlug, "avena-mani-y-coco", "2 de 3 desayunos iguales es un hábito");
  assert.equal(first.bySlot.desayuno.count, 2);
  assert.ok(!first.bySlot.almuerzo, "una comida propia sin valores registrados no se puede servir (REQ-407)");
  // 1 de 3: no alcanza las 2 repeticiones.
  const once = d.learnHabitualMeals([intake[0], day("2026-11-18", miss, huevos, "x"), day("2026-11-19", miss, { nombre: "Pan", slug: "pan" }, "y")], { mode: "intake" });
  assert.ok(!once.bySlot.desayuno, "una sola vez no es hábito");
  // 2 de 5 días: menos de la mitad de los días.
  const five = [...intake, day("2026-11-20", miss, huevos, "z"), day("2026-11-21", miss, { nombre: "Pan", slug: "pan" }, "w")];
  assert.ok(!d.learnHabitualMeals(five, { mode: "intake" }).bySlot.desayuno, "2 de 5 días no es la mitad");

  // Cambios aceptados encima: swap cambia el plato; add y portion ajustan ingredientes.
  const withChanges = d.applyIntakeChanges(first, [
    { type: "swap", slot: "desayuno", dish: avena.nombre, replacement: "Huevos revueltos", replacementSlug: "huevos-revueltos" },
    { type: "add", slot: "almuerzo", dish: "Pollo con arroz", ingredient: "Huevo entero", grams: 50 },
    { type: "portion", slot: "almuerzo", dish: "Pollo con arroz", ingredient: "Arroz blanco cocido", grams: -40 },
    { type: "fill", slot: "cena", dish: "Tortilla de verduras", dishSlug: "tortilla-de-verduras" },
  ]);
  assert.equal(withChanges.bySlot.desayuno.dishSlug, "huevos-revueltos", "el cambio aceptado reemplaza el plato de la franja");
  assert.equal(withChanges.bySlot.cena.dishSlug, "tortilla-de-verduras", "fill lleva el plato a la franja que se saltaba");
  assert.equal(withChanges.adjust.length, 2);
  const adjusted = d.applyIntakeAdjustments([
    { slot_id: "almuerzo", nombre: "Pollo con arroz", ingredientes: [{ nombre: "Pechuga de pollo", gramos: 150 }, { nombre: "Arroz blanco cocido", gramos: 200 }] },
    { slot_id: "cena", nombre: "Otra cosa", ingredientes: [{ nombre: "Arroz blanco cocido", gramos: 100 }] },
  ], withChanges.adjust);
  assert.deepEqual(adjusted[0].ingredientes.map((l) => [l.nombre, l.gramos]), [["Pechuga de pollo", 150], ["Arroz blanco cocido", 160], ["Huevo entero", 50]], "add suma la línea y portion ajusta la porción");
  assert.equal(adjusted[0].intakeChange, true);
  assert.deepEqual(adjusted[1].ingredientes, [{ nombre: "Arroz blanco cocido", gramos: 100 }], "otra comida no se toca");
  // Un plato distinto en la franja no recibe el ajuste.
  assert.equal(d.applyIntakeAdjustments([{ slot_id: "almuerzo", nombre: "Lomo saltado", ingredientes: [] }], withChanges.adjust)[0].ingredientes.length, 0);
  console.log("REQ-406 primer menú desde lo registrado (modo intake) — OK");
}

// ── REQ-407: comidas propias (sin plato del catálogo) entran al menú ─────────
{
  const own = (date, kcal, lines) => ({ date, totals: miss, target, meals: [
    { slot_id: "almuerzo", nombre: "Arroz con pollo", dishSlug: null, kcal, p: 35, c: 80, f: 15, ingredientes: lines || [] },
  ] });
  const learned = d.learnHabitualMeals([own("2026-11-17", 600), own("2026-11-18", 700), { date: "2026-11-19", totals: miss, target, meals: [{ slot_id: "almuerzo", nombre: "Lomo saltado", kcal: 650 }] }], { mode: "intake" });
  const lunch = learned.bySlot.almuerzo;
  assert.ok(lunch && lunch.dishSlug === null, "«Arroz con pollo» registrado a mano 2 de 3 almuerzos es hábito");
  assert.equal(lunch.values.kcal, 650, "con el promedio de lo registrado");
  // Solo con totales: multiplicador de 0,5 a 1,5 en pasos de 0,25.
  const meal = d.customHabitMeal(lunch, "almuerzo", { kcal: 800 });
  assert.equal(meal.portion, 1.25);
  assert.equal(meal.kcal, Math.round(650 * 1.25));
  assert.equal(meal.habit, true);
  assert.equal(d.customHabitMeal(lunch, "almuerzo", { kcal: 100 }).portion, 0.5, "nunca menos de media porción");
  assert.equal(d.customHabitMeal(lunch, "almuerzo", { kcal: 5000 }).portion, 1.5, "ni más de una y media");
  // Con líneas por gramos: se escalan y los macros salen de cada línea.
  const lines = [{ nombre: "Arroz blanco cocido", gramos: 200, base: { kcal: 130, p: 2.7, c: 28, f: 0.3 } }, { nombre: "Pechuga de pollo", gramos: 150, base: { kcal: 165, p: 31, c: 0, f: 3.6 } }];
  const withLines = d.learnHabitualMeals([own("2026-11-17", 507.5, lines), own("2026-11-18", 507.5, lines)], { mode: "intake" }).bySlot.almuerzo;
  const scaled = d.customHabitMeal(withLines, "almuerzo", { kcal: 760 });
  assert.deepEqual(scaled.ingredientes.map((l) => l.gramos), [300, 225], "1,5 × cada línea, en pasos de 5 g");
  assert.equal(scaled.kcal, Math.round(130 * 3 + 165 * 2.25));
  assert.equal(d.customHabitMeal({ nombre: "x" }, "almuerzo", { kcal: 500 }), null, "sin valores no hay comida");
  console.log("REQ-407 comidas propias en el menú — OK");
}

// ── REQ-412: el menú aprende de lo que se cumple ─────────────────────────────
{
  const b = (meal, extra) => ({ slot_id: "desayuno", nombre: meal.nombre, dishSlug: meal.slug, ...extra });
  const at = (n, row) => ({ date: `2026-12-0${n}`, totals: miss, target, meals: [], missed: [], chosen: [], ...row });
  // Avena sugerida 4 veces: cumplida 1, saltada 1 y reemplazada 2 por huevos.
  const history = [
    at(1, { meals: [b(avena)] }),
    at(2, { missed: [b(avena)] }),
    at(3, { missed: [b(avena)], chosen: [b(huevos)], meals: [b(huevos, { replaced: true })] }),
    at(4, { missed: [b(avena)], chosen: [b(huevos)], meals: [b(huevos, { replaced: true })] }),
  ];
  const paused = d.pausedSuggestions(history);
  assert.deepEqual(paused, { desayuno: ["avena-mani-y-coco"] }, "3 de 4 incumplidos: en pausa en su franja");
  assert.equal(d.learnHabitualMeals(history).bySlot.desayuno.dishSlug, "huevos-revueltos", "el reemplazo repetido toma la franja");
  // El reemplazo repetido gana aunque no llegue a la mitad de los días.
  const spread = [...history, ...[5, 6, 7].map(n => at(n, { meals: [b({ nombre: `Desayuno ${n}`, slug: `d-${n}` })] }))];
  assert.equal(d.learnHabitualMeals(spread).bySlot.desayuno.dishSlug, "huevos-revueltos");
  // Umbrales: una vez, o cumplido al menos la mitad, no pausa.
  assert.deepEqual(d.pausedSuggestions(history.slice(0, 2)), {}, "una sola vez no pausa");
  assert.deepEqual(d.pausedSuggestions([...history.slice(0, 3), at(5, { meals: [b(avena)] })]), {}, "2 de 4 cumplidos no pausa");
  // Elegirla a mano la devuelve, y otro tropiezo aislado no la vuelve a pausar.
  assert.deepEqual(d.pausedSuggestions([...history, at(5, { chosen: [b(avena)] })]), {}, "elegirlo a mano levanta la pausa");
  assert.deepEqual(d.pausedSuggestions([...history, at(5, { chosen: [b(avena)] }), at(6, { missed: [b(avena)] })]), {});

  const plan = extra => d.planNutritionWeek({ prefs, dayTarget: target, catalog, startDate: "2026-12-07", varietySeed: "user-a", ...extra });
  const breakfasts = w => w.days.map(x => x.comidas.find(c => c.slot_id === "desayuno").dishSlug);
  // Todo lo que saldría sin pausa se pausa: ninguno vuelve y la semana sigue completa.
  const usual = [...new Set(breakfasts(plan({})))];
  const pausedWeek = plan({ pausedBySlot: { desayuno: usual } });
  assert.ok(breakfasts(pausedWeek).every(slug => !usual.includes(slug)), "lo pausado no vuelve a sugerirse en su franja");
  // Una propuesta en pausa se cambia; si no hay otra opción, se conserva.
  const fin = d.finalizeNutritionDay({ prefs, dayTarget: target, catalog, slots, date: "2026-12-07",
    proposal: [{ slot_id: "desayuno", nombre: avena.nombre, dishSlug: avena.slug }], pausedBySlot: paused });
  assert.notEqual(fin.comidas.find(c => c.slot_id === "desayuno").dishSlug, avena.slug);
  assert.ok(fin.diagnostics.some(x => x.reason === "suggestion_paused"));
  const every = catalog.dishes.map(x => x.slug);
  const none = d.planDeterministicNutritionDay({ prefs, dayTarget: target, catalog, date: "2026-12-07", pausedBySlot: { desayuno: every } });
  assert.ok(none.comidas.some(c => c.slot_id === "desayuno"), "si todo está en pausa, la franja no queda vacía");
  console.log("REQ-412 el menú aprende de lo que se cumple — OK");
}
