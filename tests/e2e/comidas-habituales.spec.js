// REQ-360/412: "Preparar mi semana" repite lo que el usuario come en cada franja
// (si siempre desayuna lo mismo, se le sugiere lo mismo) y evita lo que no cumple. Red simulada (el coach responde con el mock
// de helpers.js); cero llamadas pagadas.
import { test, expect } from "@playwright/test";
import { installMocks, seedLoggedInUser, gotoApp, autoDismissNudges, completePrefs, daysFromToday, USER_ID, collectConsoleErrors } from "./helpers.js";

const dish=(id,name,slug,slots)=>({id,name,slug,compatible_slots:slots,slot:slots[0],diet_tags:["omnivoro","vegetariano","vegano"],meal_weight:"light",meal_form:"bowl",needs_kitchen:false,cooking_minutes:5});
const all=["desayuno","almuerzo","cena"];
const dishes=[
  dish(101,"Yogur con plátano","yogur-platano",all),
  dish(102,"Avena con plátano y almendras","avena-platano",all),
  dish(103,"Pollo con arroz y brócoli","pollo-arroz",["almuerzo","cena"]),
  dish(104,"Atún con papa y palta","atun-papa",["almuerzo","cena"]),
  dish(105,"Fruta con almendras","fruta-almendras",all),
  dish(106,"Avena con palta","avena-palta",all),
];
const recipes={101:[[3,200],[9,100]],102:[[7,80],[9,100],[12,30]],103:[[1,180],[6,200],[13,100],[10,10]],104:[[2,180],[8,220],[11,60]],105:[[9,160],[12,60]],106:[[7,100],[11,80]]};
const lines=Object.entries(recipes).flatMap(([id,ings])=>ings.map(([ingredient_id,grams])=>({dish_id:+id,ingredient_id,grams,scalable:true,min_g:5,max_g:600,step_g:5})));
const byId=id=>dishes.find(d=>d.id===id);
// Comida registrada con los macros que el usuario anotó ese día.
const eaten=(id,kcal,p,c,f)=>({done:true,ovr:{name:byId(id).name,kcal,p,c,f,gen:true,dishSlug:byId(id).slug,ingredientes:[]}});
const row=(date,meals)=>({user_id:USER_ID,log_date:date,state:{meals,extras:[],workoutDone:false},updated_at:"2026-01-01T00:00:00Z"});
// Meta del perfil de prueba: 2200 kcal / 160 g proteína.
function history({onTarget=true}={}){
  const lunches=[103,104,105];
  return Array.from({length:7},(_,i)=>row(daysFromToday(-(i+1)),{
    desayuno:eaten(106,600,45,60,20),
    almuerzo:eaten(lunches[i%3],onTarget?850:400,onTarget?65:30,90,25),
    cena:eaten(103,onTarget?750:300,onTarget?55:20,70,20),
  }));
}

async function boot(page,context,opts={}){
  const prompts=[],errors=collectConsoleErrors(page);
  page.on("request",r=>{if(r.url().includes("/api/claude")){try{prompts.push(JSON.stringify(r.postDataJSON()));}catch(_){prompts.push("");}}});
  const prefs=completePrefs({planStartDate:daysFromToday(-8),planDurationWeeks:4,planEndDate:daysFromToday(19),diet:["omnivoro"],...opts.prefs});
  const mocks=await installMocks(context,{prefs,tables:{dishes:{rows:dishes},dish_ingredients:{rows:lines},day_log:{rows:opts.days||[]},plan_versions:{rows:[]}}});
  await seedLoggedInUser(page);await autoDismissNudges(page);await gotoApp(page);
  await expect.poll(()=>page.evaluate(()=>nutritionReadyUser===uid()&&!_authBusy&&DB.loaded)).toBe(true);
  // Sin coach: la semana sale del motor local del catálogo.
  if(opts.offlineCoach)await page.evaluate(()=>{window.aiAvailable=()=>false;});
  return{...mocks,prompts,errors};
}
async function prepareWeek(page){
  await page.locator('[data-tab="nutricion"]').click();
  await page.locator(".nutrition-week").getByRole("button",{name:"Preparar mi semana",exact:true}).click();
  await expect(page.locator('#genwOut button[onclick="applyWeekPlan()"]')).toBeVisible();
  return page.evaluate(()=>window._genWeek.daysData.map(d=>(d.comidas.find(c=>c.slot_id==="desayuno")||{}).nombre));
}

for(const [width,offlineCoach] of [[320,true],[390,false],[1280,true]])test(`una semana en meta con el mismo desayuno: se sugiere ese desayuno (${width}px, ${offlineCoach?"motor local":"coach"})`,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const {prompts,errors}=await boot(page,context,{days:history(),offlineCoach});
  const learned=await page.evaluate(()=>habitualMealsForGeneration());
  expect(learned.ready).toBe(true);
  expect(learned.bySlot.desayuno.nombre).toBe("Avena con palta");
  expect(learned.bySlot.almuerzo).toBeUndefined();
  const breakfasts=await prepareWeek(page);
  expect(breakfasts.length).toBeGreaterThan(0);
  expect(new Set(breakfasts)).toEqual(new Set(["Avena con palta"]));
  await expect(page.locator('#genwOut [data-habit="1"]').first()).toBeVisible();
  await expect(page.locator("#genwOut")).toContainText("Lo que sueles comer");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if(process.env.CAPTURE_HABITS)await page.screenshot({path:`/tmp/req-360-habitos-${width}.png`,fullPage:false});
  await page.locator('#genwOut button[onclick="applyWeekPlan()"]').click();
  await expect(page.locator("#overlay")).toHaveCount(0);
  const tomorrow=daysFromToday(1);
  expect(await page.evaluate(ds=>mealValue(buildDay(ds).meals.find(m=>m.id==="desayuno"),mealState(ds,"desayuno")).name,tomorrow)).toBe("Avena con palta");
  // Lo ya registrado no cambia.
  expect(await page.evaluate(ds=>mealState(ds,"almuerzo").ovr.kcal,daysFromToday(-1))).toBe(850);
  if(offlineCoach)expect(prompts).toEqual([]);
  else{
    // El coach recibe el desayuno habitual como base y ya no lo ve entre las comidas a no repetir.
    expect(prompts.length).toBeGreaterThan(0);
    const dayPrompt=prompts.find(p=>p.includes("Comidas de días recientes a NO repetir"));
    expect(dayPrompt).toContain("desayuno: Avena con palta");
    expect(dayPrompt.split("NO repetir:")[1].split("\\n")[0]).not.toContain("Avena con palta");
  }
  expect(errors).toEqual([]);
});

test("REQ-412: los días fuera de meta también enseñan hábitos",async({page,context})=>{
  const {prompts,errors}=await boot(page,context,{days:history({onTarget:false}).slice(0,3),offlineCoach:true});
  expect(await page.evaluate(()=>habitualMealsForGeneration().bySlot.desayuno.nombre)).toBe("Avena con palta");
  expect(new Set(await prepareWeek(page))).toEqual(new Set(["Avena con palta"]));
  expect(prompts).toEqual([]);expect(errors).toEqual([]);
});

// Cuatro desayunos con avena sugerida: uno cumplido, uno saltado y dos reemplazados por pan con huevo.
const oats=byId(102),suggestedOats={name:oats.name,dishSlug:oats.slug};
const bread={name:"Pan con huevo",kcal:420,p:22,c:40,f:16,userSet:true,suggested:suggestedOats};
const unfulfilled=()=>[
  row(daysFromToday(-1),{desayuno:{done:true,ovr:bread},cena:eaten(103,700,50,70,20)}),
  row(daysFromToday(-2),{desayuno:{done:true,ovr:bread},cena:eaten(104,700,50,70,20)}),
  row(daysFromToday(-3),{desayuno:{done:false,skipped:true,ovr:{...eaten(102,450,15,60,15).ovr}}}),
  row(daysFromToday(-4),{desayuno:eaten(102,450,15,60,15)}),
];
for(const [width,offlineCoach] of [[320,true],[390,false],[1280,true]])test(`REQ-412: lo que no cumples no vuelve y su reemplazo sí (${width}px, ${offlineCoach?"motor local":"coach"})`,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const {prompts,errors,calls}=await boot(page,context,{days:unfulfilled(),offlineCoach});
  expect(await page.evaluate(()=>pausedMealsForGeneration())).toEqual({desayuno:[oats.slug]});
  expect(new Set(await prepareWeek(page))).toEqual(new Set(["Pan con huevo"]));
  if(!offlineCoach)expect(prompts.find(p=>p.includes("No sugieras estos platos"))).toContain(`desayuno: ${oats.name}`);
  // La pausa no se guarda en el perfil.
  expect(await page.evaluate(()=>JSON.stringify(profile.prefs).includes("avena-platano"))).toBe(false);
  // Ninguna medición lleva nombres de comida.
  expect(JSON.stringify(calls.filter(c=>/event/.test(c.table||"")))).not.toMatch(/Avena|Pan con huevo/);
  expect(errors).toEqual([]);
});

test("REQ-412: reemplazar una comida del menú recuerda lo sugerido y elegirlo a mano levanta la pausa",async({page,context})=>{
  const {errors}=await boot(page,context,{days:unfulfilled(),offlineCoach:true});
  const out=await page.evaluate(({oats})=>{
    const ds=todayStr(),ms=mealState(ds,"desayuno");
    ms.ovr={name:"Yogur con plátano",dishSlug:"yogur-platano",kcal:400,p:20,c:50,f:10,gen:true};
    applyMealSubstitution(ds,"desayuno",{name:"Pan con huevo",kcal:420,p:22,c:40,f:16},true);
    const first=ms.ovr.suggested;
    // Cambiar otra vez conserva la sugerencia original; volver a ella la borra.
    applyMealSubstitution(ds,"desayuno",{name:"Tamal",kcal:420,p:22,c:40,f:16},true);
    const second=ms.ovr.suggested;
    applyMealSubstitution(ds,"desayuno",{name:"Yogur con plátano",kcal:300,p:15,c:40,f:8},true);
    const back=ms.ovr.suggested;
    const before=pausedMealsForGeneration();
    mealState(addDays(ds,1),"desayuno").ovr={name:oats.name,dishName:oats.name,userSet:true};
    return{first,second,back,before,after:pausedMealsForGeneration()};
  },{oats});
  expect(out.first).toEqual({name:"Yogur con plátano",dishSlug:"yogur-platano"});
  expect(out.second).toEqual(out.first);
  expect(out.back).toBeUndefined();
  expect(out.before).toEqual({desayuno:[oats.slug]});
  expect(out.after).toEqual({});
  expect(errors).toEqual([]);
});

test("REQ-412: un plato vetado no vuelve aunque sea el reemplazo de siempre",async({page,context})=>{
  const {errors}=await boot(page,context,{days:unfulfilled(),offlineCoach:true,prefs:{dislikedIngredients:"huevo"}});
  const breakfasts=await prepareWeek(page);
  expect(breakfasts).not.toContain("Pan con huevo");expect(breakfasts).not.toContain(oats.name);
  expect(errors).toEqual([]);
});

test("una restricción nueva manda sobre el desayuno habitual",async({page,context})=>{
  const {prompts,errors}=await boot(page,context,{days:history(),prefs:{dislikedIngredients:"palta"},offlineCoach:true});
  expect(await page.evaluate(()=>habitualBySlotForPrefs(migrateProfilePrefs(profile.prefs))&&habitualBySlotForPrefs(migrateProfilePrefs(profile.prefs)).desayuno)).toBeFalsy();
  const breakfasts=await prepareWeek(page);
  expect(breakfasts).not.toContain("Avena con palta");
  // La cena de siempre (sin palta) sigue siendo habitual; el desayuno con palta ya no.
  expect(await page.evaluate(()=>window._genWeek.daysData.every(d=>!(d.comidas.find(c=>c.slot_id==="desayuno")||{}).habit))).toBe(true);
  expect(await page.evaluate(()=>window._genWeek.daysData.every(d=>(d.comidas.find(c=>c.slot_id==="cena")||{}).nombre==="Pollo con arroz y brócoli"))).toBe(true);
  expect(prompts).toEqual([]);expect(errors).toEqual([]);
});

// ── REQ-411: cuentas con historial ven «Así comes» sin pasar por el periodo ──
const lastPrefs=calls=>{const row=calls.filter(c=>c.table==="profiles"&&c.method==="POST").at(-1).payload;return(Array.isArray(row)?row[0]:row).prefs;};
// Tres días completos (2 comidas, ≥40 % de la meta) lejos de la meta de macros.
// Menú y registros guardados (los días vacíos que crea la vista no cuentan).
const menuOf=()=>JSON.stringify(Object.entries(S.days).map(([d,st])=>[d,Object.entries(st.meals||{}).filter(([,m])=>m.ovr||m.done)]).filter(([,m])=>m.length));
const threeDays=()=>[0,1,2].map(i=>row(daysFromToday(-(i+2)),{desayuno:eaten(i<2?106:101,500,15,60,15),almuerzo:eaten(103,700,40,80,20)}));

for(const [width,skipped] of [[320,false],[390,true],[1280,false]])test(`REQ-411: con 3 días completos ofrece el resumen y arma el menú desde ellos (${width}px${skipped?", periodo saltado":""})`,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const prefs=skipped?{nutritionIntake:{version:1,status:"skipped",startedAt:daysFromToday(-8),endedAt:daysFromToday(-8),cycle:1}}:{};
  const {calls,prompts,errors}=await boot(page,context,{days:threeDays(),prefs,offlineCoach:true});
  await page.locator('[data-tab="nutricion"]').click();
  const card=page.locator(".nutrition-history");
  await expect(card).toContainText("Ya sabemos cómo comes");
  // No abre un periodo ni quita el menú vigente ni su acción.
  expect(await page.evaluate(()=>nutritionIntakeActive())).toBe(false);
  await expect(page.locator(".nutrition-week").getByRole("button",{name:"Preparar mi semana",exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const before=await page.evaluate(menuOf);
  await card.getByRole("button",{name:"Ver mi resumen"}).click();
  const review=page.getByRole("dialog",{name:"Así comes"});
  await expect(review).toContainText("Promedio de 3 días de registros en las últimas 4 semanas");
  await expect(review).toContainText("Avena con palta");
  // Mirar el resumen no cambia nada: ni estado ni menú.
  expect(await page.evaluate(()=>nutritionIntakeActive())).toBe(false);
  await review.getByRole("button",{name:"Preparar mi menú"}).click();
  await expect(page.locator('#genwOut button[onclick="applyWeekPlan()"]')).toBeVisible();
  expect(lastPrefs(calls).nutritionIntake).toMatchObject({version:1,status:"done",source:"history",firstMenuAt:null});
  expect(await page.evaluate(menuOf)).toBe(before);
  const week=await page.evaluate(()=>window._genWeek.daysData.map(d=>Object.fromEntries(d.comidas.map(c=>[c.slot_id,c.nombre]))));
  expect(week.length).toBeGreaterThan(0);
  expect(new Set(week.map(d=>d.desayuno))).toEqual(new Set(["Avena con palta"]));
  expect(new Set(week.map(d=>d.almuerzo))).toEqual(new Set(["Pollo con arroz y brócoli"]));
  await page.locator('#genwOut button[onclick="applyWeekPlan()"]').click();
  await expect.poll(()=>lastPrefs(calls).nutritionIntake.firstMenuAt).toBe(daysFromToday(0));
  await expect(card).toHaveCount(0);
  expect(prompts).toEqual([]);expect(errors).toEqual([]);
});

test("REQ-411: «Ahora no» oculta la tarjeta 28 días",async({page,context})=>{
  const {calls,errors}=await boot(page,context,{days:threeDays()});
  await page.locator('[data-tab="nutricion"]').click();
  const card=page.locator(".nutrition-history");
  await card.getByRole("button",{name:"Ahora no"}).click();
  await expect(card).toHaveCount(0);
  expect(lastPrefs(calls).intakeHistorySnoozedAt).toBe(daysFromToday(0));
  expect(lastPrefs(calls).nutritionIntake).toBeUndefined();
  const offeredAfter=n=>page.evaluate(d=>{profile.prefs.intakeHistorySnoozedAt=addDays(todayStr(),-d);return intakeHistoryOffered();},n);
  expect(await offeredAfter(27)).toBe(false);
  expect(await offeredAfter(28)).toBe(true);
  expect(errors).toEqual([]);
});

test("REQ-411: sin historial suficiente, viejo o con un periodo propio no se ofrece",async({page,context})=>{
  const {errors}=await boot(page,context,{days:[...threeDays().slice(0,2),row(daysFromToday(-30),{desayuno:eaten(106,500,15,60,15),almuerzo:eaten(103,700,40,80,20)})]});
  await page.locator('[data-tab="nutricion"]').click();
  await expect(page.locator(".nutrition-week").getByRole("button",{name:"Preparar mi semana",exact:true})).toBeVisible();
  await expect(page.locator(".nutrition-history")).toHaveCount(0);
  const offered=await page.evaluate(()=>{
    S.days[addDays(todayStr(),-1)]=structuredClone(S.days[addDays(todayStr(),-2)]);
    const out=[intakeHistoryOffered()];
    for(const status of ["observing","review","done"]){profile.prefs.nutritionIntake={version:1,status,startedAt:addDays(todayStr(),-3),cycle:1};out.push(intakeHistoryOffered());}
    return out;
  });
  expect(offered).toEqual([true,false,false,false]);
  expect(errors).toEqual([]);
});
