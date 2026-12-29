#!/usr/bin/env node
// REQ-430: los platos sugeridos son de todos los días (pocos ingredientes, comunes y
// rápidos) sin perder variedad ni metas, y sin esconder lo que el usuario pidió.
import assert from "node:assert/strict";
import "../js/nutrition-pure.js";
import "../js/nutrition-domain.js";
import { parseCatalog } from "./seed-catalog.mjs";

const d = globalThis.FITBUD_NUTRITION_DOMAIN;
const catalog = parseCatalog();
const dish = (name) => { const found = catalog.dishes.find((x) => x.name === name); assert.ok(found, name); return found; };
const omni = { mealCount: 4, diet: ["omnivoro"], cookingLevel: "basic" };
const effort = (name, prefs = omni) => d.dishEffort(dish(name), prefs, catalog);

// ── 1. La medida separa lo cotidiano de lo elaborado ─────────────────────────
for (const name of ["Avena proteica", "Pollo a la plancha + arroz + brócoli", "Wrap de atún, palta y lechuga", "Huevos revueltos + avena"]) assert.ok(effort(name) < 1, `${name} es simple (${effort(name)})`);
for (const name of ["Porridge de trigo sarraceno y amaranto con frutos rojos", "Ensalada de lomo fino con rúcula y granada", "Bowl de calamar salteado con pasta de maíz", "Seco criollo de costilla con frijoles canarios y ají panca", "Yogur de coco con camu camu", "Batido peri-entreno (día pesas)"]) assert.ok(effort(name) >= 1, `${name} no es simple (${effort(name)})`);
// El tofu es cotidiano para quien no come carne; un gusto declarado también lo es.
const tofu = "Saltado de tofu firme + arroz";
assert.ok(effort(tofu, { ...omni, diet: ["vegetariano"] }) < effort(tofu));
assert.ok(effort("Papaya con lúcuma", { ...omni, preferredIngredients: "lúcuma" }) < effort("Papaya con lúcuma"));
// Quien cocina acepta más tiempo, no ingredientes raros.
const cook = { ...omni, cookingLevel: "cook" };
assert.ok(effort("Locro de zapallo con quinua + tofu", cook) < effort("Locro de zapallo con quinua + tofu"));
assert.equal(effort("Ensalada de lomo fino con rúcula y granada", cook), effort("Ensalada de lomo fino con rúcula y granada"));
// Un ingrediente que se sume luego al catálogo no pasa por común.
const future = { ingredients: [{ id: 1, name: "Trufa negra", kcal: 100, p: 1, c: 1, f: 1 }], dishes: [{ id: 1, name: "X", slot: "cena", prep_minutes: 5 }], dishIng: [{ dish_id: 1, ingredient_id: 1, grams: 50 }] };
assert.ok(d.dishEffort(future.dishes[0], omni, future) >= 1);

// ── 2. El filtro conserva opciones, lo elegido y lo habitual ─────────────────
const lunch = d.compatibleDishesForSlot("almuerzo", omni, catalog, { cookingLevel: "basic" });
const simple = d.simpleDishes(lunch, omni, catalog);
assert.ok(simple.length >= 12 && simple.length < lunch.length);
assert.ok(!simple.some((x) => /calamar|granada|nopal|mejillones/i.test(x.name)));
const few = lunch.slice(0, 5);
assert.equal(d.simpleDishes(few, omni, catalog), few, "con pocas opciones no se recorta");
const odd = dish("Tacos de nopal y frijol negro");
assert.ok(!simple.includes(odd));
assert.ok(d.simpleDishes(lunch, omni, catalog, { keep: odd.slug }).includes(odd), "el plato habitual nunca se filtra");
assert.ok(d.simpleDishes(lunch, { ...omni, preferredDishes: "Tacos de nopal y frijol negro" }, catalog).includes(odd), "ni el plato favorito");

// ── 3. Semanas completas: simples, variadas y en meta ────────────────────────
for (const [diet, target] of [["omnivoro", { kcal: 2200, p: 150, c: 230, f: 70 }], ["vegetariano", { kcal: 1800, p: 110, c: 200, f: 55 }]]) for (const cookingLevel of ["none", "basic", "cook"]) {
  const prefs = { mealCount: 4, diet: [diet], cookingLevel };
  const week = d.planNutritionWeek({ prefs, dayTarget: target, catalog, numDays: 7, startDate: "2026-12-29", varietySeed: "req430" });
  const meals = week.days.flatMap((x) => x.comidas), label = `${diet}/${cookingLevel}`;
  const mean = meals.reduce((sum, m) => sum + d.dishEffort(catalog.dishes.find((x) => x.slug === m.dishSlug), prefs, catalog), 0) / meals.length;
  assert.ok(mean < 0.8, `${label}: esfuerzo medio ${mean.toFixed(2)}`);
  week.days.forEach((x) => { const kcal = x.comidas.reduce((sum, m) => sum + m.kcal, 0); assert.ok(Math.abs(kcal - target.kcal) / target.kcal <= 0.05, `${label}: ${kcal} kcal`); });
  assert.ok(new Set(week.days.map((x) => x.comidas.map((m) => m.dishSlug).join())).size === 7, `${label}: siete días distintos`);
}
console.log("REQ-430 platos simples de todos los días — OK");
