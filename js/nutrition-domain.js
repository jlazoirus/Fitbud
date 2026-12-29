// Módulo puro de dominio nutricional de Fitbros — autoridad local para targets,
// macros de recetas, restricciones dietarias, slots y tolerancias de validación.
// Sin DOM ni estado global. Requiere js/nutrition-pure.js cargado antes.
// Compatible con navegador (<script src="js/nutrition-domain.js">) y Node.js
// (primero import "../js/nutrition-pure.js", luego este módulo).
(function(root){
  "use strict";

  // ── Vocabulario canónico de slots de comida ─────────────────────────────────
  const MEAL_SLOT_VOCAB=new Set(["desayuno","media_manana","almuerzo","merienda","snack","cena","recena"]);
  const CUISINE_TAG_VOCAB=new Set(["criolla","mediterranea","mexicana","asiatica"]);
  // El perfil guarda las claves de CUISINE_LABELS (nutrition-pure.js), no los tags
  // del catálogo: sin este puente "mexican"/"peruvian" no coincidían con ningún plato.
  const CUISINE_PREF_ALIASES={
    peruvian:["criolla"],mediterranean:["mediterranea"],italian:["mediterranea"],
    asian:["asiatica"],mexican:["mexicana"],latin:["criolla","mexicana"],latinoamericana:["criolla","mexicana"],
  };

  // ── Tolerancias explícitas por nivel ────────────────────────────────────────
  // TARGET_KCAL_DELTA : targets calculados (calculateMacroTargets) — garantía post-REQ-77.
  // DAY_KCAL_PCT      : día completo generado — suma de comidas vs. meta.
  // DAY_PROTEIN_MIN   : proteína mínima — >= DAY_PROTEIN_MIN_PCT * target.p.
  // DAY_CARB_PCT      : carbohidratos del día — solo advertencia, no bloqueo.
  // SLOT_KCAL_PCT     : slot individual — tolerancia amplia para facilitar sustitución.
  // REPLACEMENT_KCAL  : reemplazo de un plato — dentro de este margen es rebalanceable
  //                     sin advertir al usuario; fuera conviene notificar.
  const NUTRITION_TOLERANCES={
    TARGET_KCAL_DELTA:10,
    DAY_KCAL_PCT:0.15,
    DAY_PROTEIN_MIN_PCT:0.85,
    DAY_CARB_PCT:0.30,
    SLOT_KCAL_PCT:0.25,
    SLOT_HEAVY_KCAL_PCT:0.15,
    REPLACEMENT_KCAL_PCT:0.20,
  };

  // Contrato estricto de aplicabilidad nutricional (REQ-128).
  // REQ-139: runtimeActive=true — el contrato se evalúa sobre el día ya cerrado
  // por finalizeNutritionDay() y solo alimenta un aviso suave no bloqueante en
  // el cliente (dietContractNoticeText() en index.html). Nunca rechaza ni
  // bloquea aplicar/guardar un día: finalizedDayIsComplete() (cobertura de
  // slots) sigue siendo el único criterio de "aplicable".
  const DIET_CONTRACT=Object.freeze({
    version:1,
    runtimeActive:true,
    authoritativeKcal:"catalog_ingredient_kcal",
    kcal:Object.freeze({percent:0.03,minDelta:50}),
    protein:Object.freeze({grams:5}),
    carbs:Object.freeze({grams:8}),
    fat:Object.freeze({grams:8}),
  });

  // ── kcal derivadas de macros ────────────────────────────────────────────────
  function kcalFromMacros(p,c,f){return Math.round(p*4+c*4+f*9);}

  // ── Macros de receta desde ingredientes + gramos ────────────────────────────
  // lines   : [{ingredient_id, grams}]
  // ingMap  : {[id]: {kcal, protein_g, carbs_g, fat_g}}
  // kcal se toma del ingrediente directamente, no derivado de 4/4/9, para
  // respetar valores de base de datos que incluyen fibra, alcohol u otros.
  function macrosFromIngredientMap(lines,ingMap){
    let kcal=0,p=0,c=0,f=0;
    (lines||[]).forEach(l=>{
      const ing=ingMap&&ingMap[+l.ingredient_id];
      if(!ing||l.grams==null)return;
      const g=+l.grams/100;
      kcal+=(ing.kcal||0)*g;
      p+=(ing.protein_g||0)*g;
      c+=(ing.carbs_g||0)*g;
      f+=(ing.fat_g||0)*g;
    });
    return{kcal:Math.round(kcal),p:Math.round(p),c:Math.round(c),f:Math.round(f)};
  }

  // ── Slots de comida para un conteo dado ────────────────────────────────────
  // Pura: no requiere prefs completo, solo el número de comidas (2-6).
  // Depende de MEAL_SLOT_TEMPLATES expuesto por nutrition-pure.js.
  function mealSlotsForCount(count){
    const templates=root.MEAL_SLOT_TEMPLATES;
    if(!templates)throw new Error("nutrition-pure.js debe cargarse antes de nutrition-domain.js");
    const tpl=templates[+count]||templates[4];
    return tpl.map(([id,slot])=>({id,slot}));
  }

  function mealSlotsForProfile(prefs){
    if(!root.mealSlotTemplate)return mealSlotsForCount(prefs&&prefs.mealCount);
    return root.mealSlotTemplate(prefs).map(([id,slot])=>({id,slot}));
  }

  // ── Términos de restricción del perfil ─────────────────────────────────────
  // Pura: toma prefs (objeto), no depende de la variable global `profile`.
  // Equivalente a coachHardRestrictions() de index.html.
  function allergyTermsForProfile(prefs){
    const p=prefs||{};
    const terms=String(p.allergies||"").split(/[,;]/).map(x=>x.trim()).filter(Boolean);
    const diet=Array.isArray(p.diet)?p.diet:[];
    if(diet.includes("sin_huevo")||diet.includes("vegano"))
      terms.push("huevo","clara de huevo","yema");
    if(diet.includes("vegano"))
      terms.push("queso","yogur","yogurt","parmesano","leche evaporada","lácteo","lacteo");
    if(diet.includes("vegetariano")||diet.includes("vegano"))
      terms.push("carne","pollo","pavo","cerdo","ternera","res","jamón","chorizo","tocino",
        "pescado","atún","salmón","trucha","merluza","gamba","langostino","camarón",
        "marisco","calamar","pulpo","anchoa","sardina");
    return[...new Set(terms.map(x=>x.toLowerCase()))];
  }

  // ── Matcher de restricción sobre texto libre ────────────────────────────────
  // Usa coachTextHasTerms de nutrition-pure.js para evitar falsos positivos
  // como "pollo" en "repollo" (matcher de palabra completa, REQ-66).
  // Devuelve el término que dispara el bloqueo, o "" si no hay conflicto.
  function foodTextViolatesTerms(text,terms){
    if(!text||!terms||!terms.length)return"";
    const fn=root.coachTextHasTerms;
    if(fn)return fn(text,terms);
    // Fallback si nutrition-pure.js no está cargado: substring (sin garantía de falsos positivos)
    return terms.find(t=>String(text).toLowerCase().includes(t))||"";
  }

  // ── Validadores ─────────────────────────────────────────────────────────────
  function ok(errors){return{ok:errors.length===0,errors};}

  // Target de usuario: invariante post-REQ-77.
  // |kcal - (p*4+c*4+f*9)| <= TARGET_KCAL_DELTA
  function validateTargetConsistency(t){
    const errors=[];
    if(!t||typeof t!=="object")return ok(["targets debe ser un objeto."]);
    const kcal=Number(t.kcal),p=Number(t.p),c=Number(t.c),f=Number(t.f);
    if(!Number.isFinite(kcal)||!Number.isFinite(p)||!Number.isFinite(c)||!Number.isFinite(f))
      return ok(["kcal, p, c, f deben ser números finitos."]);
    const sum=p*4+c*4+f*9;
    const delta=Math.abs(kcal-sum);
    if(delta>NUTRITION_TOLERANCES.TARGET_KCAL_DELTA)
      errors.push("|kcal("+kcal+")-suma_macros("+sum+")| = "+delta+" > "+NUTRITION_TOLERANCES.TARGET_KCAL_DELTA);
    return ok(errors);
  }

  // Día completo: suma de comidas vs. target diario.
  // errors = bloqueo; warns = sugerencia de ajuste.
  function validateDayTotals(totals,target){
    const errors=[],warns=[];
    const tol=NUTRITION_TOLERANCES;
    const off=(v,t,pct)=>t>0&&Math.abs(v-t)>t*pct;
    if(off(totals.kcal,target.kcal,tol.DAY_KCAL_PCT))
      errors.push("kcal del día "+Math.round(totals.kcal)+" fuera de ±"+Math.round(tol.DAY_KCAL_PCT*100)+"% de "+target.kcal+".");
    if(totals.p<target.p*tol.DAY_PROTEIN_MIN_PCT)
      errors.push("Proteína "+Math.round(totals.p)+" g por debajo del "+Math.round(tol.DAY_PROTEIN_MIN_PCT*100)+"% de la meta ("+target.p+" g).");
    if(off(totals.c,target.c,tol.DAY_CARB_PCT))
      warns.push("Carbohidratos "+Math.round(totals.c)+" g lejos de la meta ("+target.c+" g).");
    return{ok:errors.length===0,errors,warns};
  }

  function dietContractTolerance(metric,targetValue){
    const t=Math.abs(num(targetValue));
    if(metric==="kcal")return Math.max(DIET_CONTRACT.kcal.minDelta,t*DIET_CONTRACT.kcal.percent);
    if(metric==="p")return DIET_CONTRACT.protein.grams;
    if(metric==="c")return DIET_CONTRACT.carbs.grams;
    if(metric==="f")return DIET_CONTRACT.fat.grams;
    return 0;
  }

  function validateDietContractTotals(totals,target){
    const errors=[],residual={},tolerances={};
    [
      ["kcal","kcal","kcal"],
      ["p","p","proteina"],
      ["c","c","carbohidratos"],
      ["f","f","grasa"],
    ].forEach(([metric,key,label])=>{
      const actual=num(totals&&totals[key]);
      const goal=num(target&&target[key]);
      const delta=actual-goal;
      const tolerance=dietContractTolerance(metric,goal);
      residual[key]=Math.round(delta*10)/10;
      tolerances[key]=Math.round(tolerance*10)/10;
      if(Math.abs(delta)>tolerance){
        const unit=metric==="kcal"?"kcal":"g";
        errors.push(`${label} ${Math.round(actual)} ${unit} fuera del contrato (${Math.round(goal)} ${unit}, tolerancia ±${Math.round(tolerance*10)/10} ${unit}).`);
      }
    });
    return{ok:errors.length===0,errors,residual,tolerances,contractVersion:DIET_CONTRACT.version};
  }

  // Slot individual vs. target de ese slot.
  function validateSlotMacros(slotMacros,slotTarget){
    const errors=[];
    const tol=NUTRITION_TOLERANCES.SLOT_KCAL_PCT;
    if(slotTarget&&slotTarget.kcal>0&&Math.abs(slotMacros.kcal-slotTarget.kcal)>slotTarget.kcal*tol)
      errors.push("Slot kcal "+slotMacros.kcal+" fuera de ±"+Math.round(tol*100)+"% de "+slotTarget.kcal+".");
    return ok(errors);
  }

  // Reemplazo de plato: indica si la diferencia de kcal es rebalanceable
  // ajustando el resto del día sin advertencia al usuario.
  function validateReplacementFeasibility(replacementKcal,originalKcal){
    const tol=NUTRITION_TOLERANCES.REPLACEMENT_KCAL_PCT;
    const delta=replacementKcal-originalKcal;
    const pct=originalKcal>0?Math.abs(delta)/originalKcal:1;
    return{rebalanceable:pct<=tol,delta:Math.round(delta),pct:Math.round(pct*100)};
  }

  // ── Solver determinista de porciones (REQ-80) ──────────────────────────────
  const SNACK_COMPATIBLE_SLOTS=["media_manana","merienda","snack","recena"];
  const SHAKE_COMPATIBLE_SLOTS=["media_manana","merienda","snack","recena","batido"];

  function num(value,fallback){
    const n=Number(value);
    return Number.isFinite(n)?n:(fallback==null?0:fallback);
  }

  function asArray(value){
    if(Array.isArray(value))return value.map(x=>String(x).trim()).filter(Boolean);
    if(typeof value==="string")return value.replace(/[{}"]/g,"").split(",").map(x=>x.trim()).filter(Boolean);
    return [];
  }

  function solverKey(value){
    const fn=root.coachKey;
    if(fn)return fn(value);
    return String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
  }

  function slugFor(row){
    return String(row&&(row.slug||row.ingredientSlug||row.dishSlug)||"").trim()||solverKey(row&&row.name).replace(/_/g,"-");
  }

  function macroPer100(ingredient){
    return {
      kcal:num(ingredient&&ingredient.kcal),
      p:num(ingredient&&(ingredient.protein_g!=null?ingredient.protein_g:ingredient.p)),
      c:num(ingredient&&(ingredient.carbs_g!=null?ingredient.carbs_g:ingredient.c)),
      f:num(ingredient&&(ingredient.fat_g!=null?ingredient.fat_g:ingredient.f)),
    };
  }

  function macrosForIngredient(ingredient,grams){
    const m=macroPer100(ingredient),g=num(grams)/100;
    return {kcal:m.kcal*g,p:m.p*g,c:m.c*g,f:m.f*g};
  }

  function addMacros(a,b){
    a.kcal+=b.kcal;a.p+=b.p;a.c+=b.c;a.f+=b.f;
    return a;
  }

  function roundMacros(m){
    return {kcal:Math.round(m.kcal),p:Math.round(m.p),c:Math.round(m.c),f:Math.round(m.f)};
  }

  function catalogMaps(catalog){
    const ingredients=Array.isArray(catalog&&catalog.ingredients)?catalog.ingredients:[];
    const byId=new Map(),bySlug=new Map(),byName=new Map();
    ingredients.forEach(ing=>{
      if(ing&&ing.id!=null)byId.set(String(ing.id),ing);
      const slug=slugFor(ing);if(slug)bySlug.set(slug,ing);
      const key=solverKey(ing&&ing.name);if(key)byName.set(key,ing);
    });
    return {ingredients,byId,bySlug,byName};
  }

  function ingredientForLine(line,maps){
    if(!line)return null;
    if(line.ingredient&&typeof line.ingredient==="object")return line.ingredient;
    if(line.ingredient_id!=null&&maps.byId.has(String(line.ingredient_id)))return maps.byId.get(String(line.ingredient_id));
    const slug=String(line.ingredientSlug||line.ingredient_slug||line.slug||"").trim();
    if(slug&&maps.bySlug.has(slug))return maps.bySlug.get(slug);
    const nameKey=solverKey(line.name||line.nombre||line.ingredient_name);
    return nameKey?maps.byName.get(nameKey)||null:null;
  }

  function dishLines(dish,catalog,maps){
    if(!dish)return[];
    const source=Array.isArray(dish.ingredients)?dish.ingredients
      :Array.isArray(dish.lines)?dish.lines
      :Array.isArray(catalog&&catalog.dishIng)?catalog.dishIng.filter(line=>String(line.dish_id)===String(dish.id))
      :Array.isArray(catalog&&catalog.dishIngredients)?catalog.dishIngredients.filter(line=>String(line.dish_id)===String(dish.id))
      :[];
    return source.map(line=>{
      const ingredient=ingredientForLine(line,maps);
      return {raw:line,ingredient,grams:num(line.grams!=null?line.grams:line.gramos)};
    }).filter(line=>line.grams>0);
  }

  function dishText(dish,catalog,maps){
    return [dish&&dish.name,dish&&dish.notes,...dishLines(dish,catalog,maps).map(line=>line.ingredient&&line.ingredient.name)]
      .filter(Boolean).join(" ");
  }

  function foodBlockTermsForProfile(prefs,includeSoft){
    const p=prefs||{},diet=Array.isArray(p.diet)?p.diet:[];
    const terms=allergyTermsForProfile(p);
    if(diet.includes("sin_lacteos"))terms.push("leche","lácteo","lacteo","queso","yogur","yogurt","parmesano","cottage");
    if(diet.includes("sin_gluten"))terms.push("gluten","trigo","pasta","fideos","pan","pita","tortilla integral");
    if(diet.includes("vegano"))terms.push("miel");
    if(includeSoft===true)String(p.dislikedIngredients||"").split(/[,;]/).map(x=>x.trim()).filter(Boolean).forEach(term=>terms.push(term));
    return [...new Set(terms.map(t=>String(t||"").trim()).filter(Boolean))];
  }

  function foodTextConflictForProfile(text,prefs,options){
    const includeSoft=options&&Object.prototype.hasOwnProperty.call(options,"includeSoft")
      ?options.includeSoft===true
      :true;
    return foodTextViolatesTerms(text,foodBlockTermsForProfile(prefs,includeSoft));
  }

  // REQ-349: mismo veto para una prescripción existente y una propuesta nueva.
  // Revisar también la receta evita que un nombre como "Bowl de fruta" oculte yogur.
  function mealPreferenceConflict(meal,prefs,catalog){
    if(!meal)return "";
    if(mealNameBlockedByProfile(meal,prefs))return "plato rechazado";
    const dish=findDishForMeal(meal,catalog||{});
    const text=[meal.nombre||meal.name,...(Array.isArray(meal.ingredientes)?meal.ingredientes:[]).map(i=>i&&i.nombre||i&&i.name),
      dish?dishText(dish,catalog,catalogMaps(catalog)):""].filter(Boolean).join(" ");
    const conflict=foodTextConflictForProfile(text,prefs,{includeSoft:true});
    if(conflict)return conflict;
    return dish&&!dishDietAllowed(dish,prefs,catalog,catalogMaps(catalog))?"restricción alimentaria":"";
  }

  // REQ-130: dislikedIngredients bloquea en el solver
  // determinista, igual que en el prompt de IA (coachFoodBlockTerms de index.html).
  // Antes el solver solo excluía alergias/patrón dietario y dejaba pasar disgustos
  // declarados, así que el fallback determinista podía seguir sugiriendo ingredientes
  // que el usuario marcó como "no me gusta".
  function solverRestrictionTerms(prefs){
    return foodBlockTermsForProfile(prefs,true);
  }

  // Gustos declarados (REQ-119): términos positivos de ingredientes/platos favoritos.
  // Separados de foodBlockTermsForProfile porque no bloquean, solo priorizan.
  function likedTermsForProfile(prefs){
    const p=prefs||{};
    const terms=[
      ...String(p.preferredIngredients||"").split(/[,;]/),
      ...String(p.preferredDishes||"").split(/[,;]/),
    ].map(x=>x.trim()).filter(Boolean);
    return [...new Set(terms.map(t=>t.toLowerCase()))];
  }

  function normalizeCuisineTag(value){
    const key=solverKey(value).replace(/_/g,"");
    if(key==="mediterranea"||key==="mediterraneo")return"mediterranea";
    if(key==="peruana"||key==="peruano"||key==="criollaperuana"||key==="criollo")return"criolla";
    return CUISINE_TAG_VOCAB.has(key)?key:"";
  }

  function cuisineTagsForDish(dish){
    return [...new Set(asArray(dish&&dish.cuisine_tags).map(normalizeCuisineTag).filter(Boolean))];
  }

  function preferredCuisineTags(prefs){
    const tags=[];
    asArray(prefs&&prefs.preferredCuisines).forEach(value=>{
      const alias=CUISINE_PREF_ALIASES[solverKey(value).replace(/_/g,"")];
      if(alias)tags.push(...alias);
      else{const tag=normalizeCuisineTag(value);if(tag)tags.push(tag);}
    });
    return [...new Set(tags)];
  }

  // Penalización suave por repetir una cocina que el usuario no eligió: evita
  // que un día (o una semana) quede dominado por la cocina con más platos que
  // cuadran macros (p. ej. tacos/burritos en almuerzo). Las cocinas preferidas
  // no se penalizan: si el usuario pide mexicana, puede repetirla.
  function cuisineRepeatPenalty(dish,preferred,dayCuisines,recentCuisines){
    let penalty=0;
    cuisineTagsForDish(dish).forEach(tag=>{
      if(preferred.includes(tag))return;
      const p=(dayCuisines.get(tag)||0)*0.08+Math.min(0.08,(recentCuisines.get(tag)||0)*0.02);
      if(p>penalty)penalty=p;
    });
    return penalty;
  }

  // Ajuste suave de score (no bloqueante): platos con ingredientes/nombres que
  // coinciden con gustos declarados bajan de score (mejor), con disgustos suben
  // (peor) para que el determinista evite disgustos cuando hay alternativas.
  function preferenceScoreAdjustment(dish,prefs,catalog,maps){
    const p=prefs||{};
    const liked=likedTermsForProfile(p);
    const preferredCuisines=preferredCuisineTags(p);
    const disliked=String(p.dislikedIngredients||"").split(/[,;]/).map(x=>x.trim()).filter(Boolean);
    if(!liked.length&&!preferredCuisines.length&&!disliked.length)return 0;
    const text=dishText(dish,catalog,maps);
    let adj=0;
    if(liked.length&&foodTextViolatesTerms(text,liked))adj-=0.12;
    const cuisineTags=cuisineTagsForDish(dish);
    if(preferredCuisines.length&&cuisineTags.some(tag=>preferredCuisines.includes(tag)))adj-=0.10;
    if(disliked.length&&foodTextViolatesTerms(text,disliked))adj+=0.15;
    return adj;
  }

  // REQ-120: clave estable de plato (slug si existe, si no nombre normalizado).
  // Debe coincidir con el patrón `dish.slug||coachKey(dish.name)` usado en index.html
  // para identificar platos en changeMealCandidatePool y flujos relacionados.
  function dishBlockKey(dish){
    return String(dish&&dish.slug||"").trim()||solverKey(dish&&dish.name);
  }
  function isDishBlockedByProfile(dish,prefs){
    const list=Array.isArray(prefs&&prefs.blockedDishes)?prefs.blockedDishes:[];
    if(!list.length)return false;
    const key=dishBlockKey(dish);
    return !!key&&list.some(b=>b&&b.key===key);
  }

  function dishDietAllowed(dish,prefs,catalog,maps){
    const diet=Array.isArray(prefs&&prefs.diet)?prefs.diet:[];
    const tags=asArray(dish&&dish.diet_tags);
    if(tags.length){
      if(diet.includes("vegano")&&!tags.includes("vegano"))return false;
      if(diet.includes("vegetariano")&&!tags.includes("vegetariano")&&!tags.includes("vegano"))return false;
    }
    if(isDishBlockedByProfile(dish,prefs))return false;
    const text=dishText(dish,catalog,maps);
    return !foodTextViolatesTerms(text,solverRestrictionTerms(prefs));
  }

  const ANIMAL_PROTEIN_TERMS=[
    "carne","pollo","pavo","cerdo","ternera","res","lomo","jamon","jamón",
    "pescado","atun","atún","salmon","salmón","trucha","merluza","gamba",
    "langostino","camaron","camarón","marisco","calamar","pulpo","huevo",
    "clara","yema","queso","yogur","yogurt","cottage","lacteo","lácteo",
  ];
  const ANIMAL_PROTEIN_RELAX_TERMS=[
    "carne","pollo","pavo","cerdo","ternera","res","pescado","atun","atún",
    "salmon","salmón","marisco","gamba","langostino","camaron","camarón",
  ];

  function textHasAnimalProtein(text){
    return !!foodTextViolatesTerms(text,ANIMAL_PROTEIN_TERMS);
  }
  // Patrón alimentario sobre texto libre: una comida propia no trae etiquetas de dieta.
  function dietAllowsText(text,prefs){
    const diet=Array.isArray(prefs&&prefs.diet)?prefs.diet:[];
    return !(diet.includes("vegano")&&textHasAnimalProtein(text))
      &&!(diet.includes("vegetariano")&&foodTextViolatesTerms(text,ANIMAL_PROTEIN_RELAX_TERMS));
  }

  function dishHasAnimalProtein(dish,catalog,maps){
    const localMaps=maps||catalogMaps(catalog);
    return textHasAnimalProtein(dishText(dish,catalog,localMaps));
  }

  function mealHasAnimalProtein(meal,catalog){
    const maps=catalogMaps(catalog);
    const dish=findDishForMeal(meal,catalog);
    if(dish&&dishHasAnimalProtein(dish,catalog,maps))return true;
    const text=[
      meal&&meal.nombre,
      meal&&meal.name,
      ...(Array.isArray(meal&&meal.ingredientes)?meal.ingredientes.map(ing=>ing&&ing.nombre||ing&&ing.name):[]),
    ].filter(Boolean).join(" ");
    return textHasAnimalProtein(text);
  }

  function omnivoreAnimalProteinRelaxed(prefs){
    const text=[prefs&&prefs.dislikedIngredients,prefs&&prefs.allergies].filter(Boolean).join(", ");
    return !!foodTextViolatesTerms(text,ANIMAL_PROTEIN_RELAX_TERMS);
  }

  function requiresOmnivoreAnimalProtein(prefs){
    const diet=Array.isArray(prefs&&prefs.diet)?prefs.diet:[];
    return diet.includes("omnivoro")
      &&!diet.includes("vegetariano")
      &&!diet.includes("vegano")
      &&!omnivoreAnimalProteinRelaxed(prefs||{});
  }

  function validateOmnivoreAnimalProtein(comidas,prefs,catalog){
    const required=requiresOmnivoreAnimalProtein(prefs);
    const relaxed=!required&&Array.isArray(prefs&&prefs.diet)
      &&prefs.diet.includes("omnivoro")
      &&omnivoreAnimalProteinRelaxed(prefs||{});
    if(!required)return{ok:true,required:false,relaxed,warns:[]};
    const ok=(comidas||[]).some(meal=>mealHasAnimalProtein(meal,catalog||{}));
    const warns=ok?[]:[{
      type:"omnivore_animal_protein_missing",
      message:"El patrón come de todo debe incluir al menos una comida con proteína animal si no contradice tus preferencias.",
    }];
    return{ok,required:true,relaxed:false,warns};
  }

  function compatibleSlotsForDish(dish){
    const declared=asArray(dish&&dish.compatible_slots);
    const base=declared.length?declared:(dish&&dish.slot?[String(dish.slot)]:[]);
    const expanded=[];
    base.forEach(slot=>{
      if(slot==="snack")expanded.push(...SNACK_COMPATIBLE_SLOTS);
      else if(slot==="batido")expanded.push(...SHAKE_COMPATIBLE_SLOTS);
      else expanded.push(slot);
    });
    return [...new Set(expanded.filter(Boolean))];
  }

  function mealWeightForDish(dish){
    return String(dish&&dish.meal_weight||"").trim().toLowerCase();
  }

  function mainSlotIdForPrefs(prefs){
    const p=prefs||{};
    const count=Math.min(6,Math.max(2,Number.parseInt(p.mealCount,10)||4));
    const mainIndex=Math.min(Math.max(1,Number.parseInt(p.mainMealIndex,10)||2),count)-1;
    const slots=mealSlotsForProfile(p);
    return slots[mainIndex]&&slots[mainIndex].id;
  }

  function dishAllowedForSlotMoment(dish,slot,prefs){
    const slotId=typeof slot==="string"?slot:(slot&&slot.id)||"";
    const weight=mealWeightForDish(dish);
    if(!slotId||!weight)return true;
    if(slotId==="desayuno")return weight!=="heavy"||mainSlotIdForPrefs(prefs)===slotId;
    if(["media_manana","merienda","recena"].includes(slotId))return weight==="light";
    return true;
  }

  // REQ-170: las comidas que propone el coach casi nunca coinciden con un plato
  // del catálogo, así que no tienen meal_weight ni compatible_slots y se saltaban
  // los filtros de momento del día: un "lomo saltado" pasaba como desayuno. Para
  // esas comidas se revisa el NOMBRE contra platos típicos de almuerzo/cena
  // (comparación por tokens: "res" no coincide con "fresas"). Los ingredientes no
  // se revisan: "galletas de arroz", "harina de arroz" o los frijoles de unos
  // huevos rancheros son desayunos/snacks legítimos.
  const HEAVY_MEAL_TERMS=Object.freeze([
    "arroz con","con arroz","arroz tapado","chaufa","tacu tacu",
    "tallarin","tallarines","fideos","espagueti","spaghetti","lasana","macarrones",
    "lomo","saltado","guiso","estofado","sudado","seco de","cau cau","carapulcra","aji de gallina",
    "lentejas","menestra","pizza","hamburguesa","parrilla","parrillada","asado","costilla","costillas",
    "chuleta","milanesa","cazuela","bistec","carne de res","cerdo","pure de papa","pollo a la brasa",
  ]);
  const LIGHT_MOMENT_SLOTS=new Set(["desayuno","media_manana","merienda","recena"]);
  function slotMomentTextConflict(text,slot,prefs){
    const slotId=typeof slot==="string"?slot:(slot&&slot.id)||"";
    if(!LIGHT_MOMENT_SLOTS.has(slotId))return"";
    if(slotId==="desayuno"&&mainSlotIdForPrefs(prefs)===slotId)return"";
    return foodTextViolatesTerms(text,HEAVY_MEAL_TERMS);
  }
  // REQ-169: un nombre rechazado (permanente o en la sesión) bloquea también
  // comidas propuestas que no coinciden con ningún plato del catálogo.
  function mealNameBlockedByProfile(meal,prefs){
    const list=Array.isArray(prefs&&prefs.blockedDishes)?prefs.blockedDishes:[];
    const key=solverKey(meal&&(meal.nombre||meal.name||meal.dishName));
    return !!key&&list.some(b=>b&&(b.key===key||solverKey(b.name)===key));
  }

  // REQ-254: cuánto cocina la persona. none = armar o calentar; basic = una
  // sartén o hervir; cook = recetas de varios pasos. Sin preferencia no se filtra.
  const COOKING_LEVELS=["none","basic","cook"];
  function normalizedCookingLevel(value){
    const v=String(value||"").trim().toLowerCase();
    return COOKING_LEVELS.includes(v)?v:"";
  }
  function cookingLevelForDish(dish){return normalizedCookingLevel(dish&&dish.cooking_level);}
  // Un plato sin clasificar (catálogo sin la migración) no se excluye: sin datos
  // fiables, filtrar dejaría franjas vacías.
  function dishAllowedForCookingLevel(dish,level){
    const max=normalizedCookingLevel(level);
    if(!max||max==="cook")return true;
    const own=cookingLevelForDish(dish);
    return !own||COOKING_LEVELS.indexOf(own)<=COOKING_LEVELS.indexOf(max);
  }
  function nextCookingLevel(level){
    const i=COOKING_LEVELS.indexOf(normalizedCookingLevel(level));
    return i>=0&&i<COOKING_LEVELS.length-1?COOKING_LEVELS[i+1]:"";
  }

  // opts.cookingLevel permite relajar el nivel sin tocar las preferencias.
  // ── REQ-430: platos de todos los días antes que platos elaborados ───────────
  // Ingredientes que se consiguen en cualquier mercado. Todo lo demás (granada, setas
  // shiitake, amaranto, calamar...) cuenta como especial, también lo que se agregue
  // al catálogo más adelante.
  const EVERYDAY_INGREDIENTS=new RegExp("^("+[
    "avena","arroz_cocido","arroz_integral","quinua_cocida","pasta_integral","fideos_de_trigo","papa","camote","yuca","choclo","maiz_choclo","cancha",
    "pan_de_molde","pan_integral$","pan_pita","wrap_integral","tortilla","galletas_de_arroz","cereal","granola",
    "huevo_entero","claras","pechuga_de_pollo","pollo_deshilachado","pollo_rostizado","pollo_molido","pechuga_de_pavo","jamon_de_pavo","carne_de_res","chuleta_de_cerdo","lomo_de_cerdo",
    "atun","sardinas","salmon","merluza","tilapia","trucha","camarones",
    "lentejas","garbanzos_cocidos","frijoles","pallares","hummus",
    "yogur_griego","queso_fresco","queso_cottage","queso_panela","mozzarella","parmesano","leche_descremada","leche_entera","leche_vegetal","leche_de_soya","leche_evaporada","proteina",
    "verduras","brocoli","tomate","salsa_de_tomate","salsa_de_soya","cebolla","lechuga","pepino","zanahoria","espinaca","zapallo","zucchini","pimiento","champinones","repollo","coliflor","apio","palta","limon","cilantro","aji_amarillo","aceituna",
    "platano","fruta","frutos","fresa","manzana","pera","naranja","mango","papaya","pina","sandia","melon","arandanos",
    "aceite_de_oliva","aceite_de_canola","miel","mermelada","mantequilla_de_mani","mani","almendras","nueces","chia",
  ].join("|")+")");
  // Para quien no come carne, estas son su proteína habitual, no un ingrediente raro.
  const PLANT_PROTEINS=/^(tofu|soya|yogur_de_soya|edamame|tempeh|seitan)/;
  const JARGON_DISH=/refeed|peri_entreno|diet_break/;
  const SIMPLE_EFFORT=1,SIMPLE_MIN_OPTIONS=12;
  // Qué tan lejos está un plato de «lo preparo cualquier día»: 0 es lo más simple.
  function dishEffort(dish,prefs,catalog,maps){
    const index=maps||catalogMaps(catalog),lines=dishLines(dish,catalog,index);
    const diet=Array.isArray(prefs&&prefs.diet)?prefs.diet:[],plant=diet.includes("vegano")||diet.includes("vegetariano");
    const liked=likedTermsForProfile(prefs);
    // Un ingrediente especial pesa más si casi ningún otro plato lo usa.
    const special=lines.reduce((sum,line)=>{
      const name=line.ingredient&&line.ingredient.name||line.nombre||"",key=solverKey(name);
      if(!key||EVERYDAY_INGREDIENTS.test(key)||plant&&PLANT_PROTEINS.test(key)||liked.length&&foodTextViolatesTerms(name,liked))return sum;
      const uses=(Array.isArray(catalog&&catalog.dishIng)?catalog.dishIng:[]).filter(row=>String(row.ingredient_id)===String(line.ingredient&&line.ingredient.id)).length;
      return sum+(uses<=2?1.5:1);
    },0);
    const minutes=num(dish&&dish.prep_minutes)||({none:5,basic:15,cook:35})[dish&&dish.cooking_level]||15;
    // Quien dijo que le gusta cocinar acepta más tiempo, no ingredientes difíciles de conseguir.
    const slack=normalizedCookingLevel(prefs&&prefs.cookingLevel)==="cook"?20:0;
    return special+Math.max(0,lines.length-4)*0.5+(minutes>25+slack?1:0)+(minutes>35+slack?1:0)+(JARGON_DISH.test(solverKey(dish&&dish.name))?1:0);
  }
  // Deja los platos simples de una franja. Si son pocos, suma los siguientes más
  // simples hasta tener variedad para una semana. Los de una cocina que el usuario eligió, sus platos
  // favoritos y los de `keep` siguen disponibles.
  function simpleDishes(candidates,prefs,catalog,opts){
    const list=Array.isArray(candidates)?candidates:[],min=opts&&opts.min||SIMPLE_MIN_OPTIONS;
    if(list.length<=min)return list;
    const maps=catalogMaps(catalog),keep=opts&&opts.keep,cuisines=preferredCuisineTags(prefs);
    const rows=list.map(dish=>({dish,effort:dishEffort(dish,prefs,catalog,maps)}));
    const cap=Math.max(SIMPLE_EFFORT-0.01,rows.map(row=>row.effort).sort((a,b)=>a-b)[min-1]);
    const favorites=String(prefs&&prefs.preferredDishes||"").split(/[,;]/).map(solverKey).filter(Boolean);
    return rows.filter(({dish,effort})=>effort<=cap||keep&&slugFor(dish)===keep||favorites.includes(solverKey(dish.name))
      ||effort<2&&cuisineTagsForDish(dish).some(tag=>cuisines.includes(tag))).map(row=>row.dish);
  }

  function compatibleDishesForSlot(slot,prefs,catalog,opts){
    const slotId=typeof slot==="string"?slot:(slot&&slot.id)||"";
    const maps=catalogMaps(catalog);
    const level=opts&&opts.cookingLevel!==undefined?opts.cookingLevel:prefs&&prefs.cookingLevel;
    return (Array.isArray(catalog&&catalog.dishes)?catalog.dishes:[]).filter(dish=>{
      if(!compatibleSlotsForDish(dish).includes(slotId))return false;
      if(!dishAllowedForSlotMoment(dish,slotId,prefs||{}))return false;
      if(!dishAllowedForCookingLevel(dish,level))return false;
      return dishDietAllowed(dish,prefs||{},catalog||{},maps);
    });
  }
  const COOKING_SLOT_LABELS={desayuno:"el desayuno",media_manana:"la media mañana",almuerzo:"el almuerzo",merienda:"la merienda",snack:"el snack",cena:"la cena",recena:"la recena"};
  function cookingRelaxedWarn(slotId,from,to){
    return{type:"cooking_level_relaxed",slot_id:slotId,from,to,
      message:`Hoy no encontramos algo más simple para ${COOKING_SLOT_LABELS[slotId]||slotId}: va una opción ${to==="cook"?"con más preparación":"que pide cocinar un poco"}.`};
  }

  function splitWeighted(total,count,index,mainIndex){
    if(count<=1||!Number.isInteger(mainIndex)||mainIndex<0||mainIndex>=count){
      const base=Math.floor(num(total)/Math.max(1,count));
      return index===count-1?Math.round(num(total)-base*(count-1)):base;
    }
    const mainShare=count<=2?0.5:count===3?0.4:0.3;
    const main=Math.round(num(total)*mainShare),rest=num(total)-main,others=count-1;
    if(index===mainIndex)return main;
    const otherIndex=index<mainIndex?index:index-1;
    const base=Math.floor(rest/others);
    return otherIndex===others-1?Math.round(rest-base*(others-1)):base;
  }

  function mealSlotTargets(dayTarget,prefs,workoutContext){
    const p=prefs||{};
    const count=Math.min(6,Math.max(2,Number.parseInt(p.mealCount,10)||4));
    const slots=mealSlotsForProfile(p);
    const mainIndex=Math.min(Math.max(1,Number.parseInt(p.mainMealIndex,10)||2),count)-1;
    return slots.map((slot,index)=>{
      const target={
        kcal:splitWeighted(dayTarget&&dayTarget.kcal,count,index,mainIndex),
        p:splitWeighted(dayTarget&&dayTarget.p,count,index,mainIndex),
        c:splitWeighted(dayTarget&&dayTarget.c,count,index,mainIndex),
        f:splitWeighted(dayTarget&&dayTarget.f,count,index,mainIndex),
      };
      if(workoutContext&&workoutContext.isTrainingDay&&(slot.id==="almuerzo"||slot.id==="merienda")){
        target.c=Math.round(target.c*1.05);
      }
      return {...slot,index,target};
    });
  }

  function slotKcalCeiling(slotTarget,prefs){
    const target=slotTarget&&slotTarget.target?slotTarget.target:slotTarget;
    const kcal=num(target&&target.kcal);
    if(!(kcal>0))return 0;
    const p=prefs||{};
    const count=Math.min(6,Math.max(2,Number.parseInt(p.mealCount,10)||4));
    const mainIndex=Math.min(Math.max(1,Number.parseInt(p.mainMealIndex,10)||2),count)-1;
    const index=Number.isInteger(slotTarget&&slotTarget.index)?slotTarget.index:-1;
    if(index===mainIndex)return 0;
    return Math.round(kcal*(1+NUTRITION_TOLERANCES.SLOT_HEAVY_KCAL_PCT));
  }

  function categoryLimit(ingredient,baseMax){
    const text=solverKey((ingredient&&ingredient.name)+" "+(ingredient&&ingredient.category));
    if(/aceite/.test(text))return Math.min(baseMax,25);
    if(/proteina_en_polvo|caseina/.test(text))return Math.min(baseMax,90);
    if(/mantequilla|mani|chia|palta|aceituna/.test(text))return Math.min(baseMax,120);
    if(/verdura|fruta/.test(text))return Math.min(baseMax,500);
    return Math.min(baseMax,420);
  }

  function lineLimits(line){
    const raw=line.raw||{},base=line.grams;
    const scalable=raw.scalable!==false&&raw.scalable!=="false";
    const step=Math.max(1,num(raw.step_g!=null?raw.step_g:raw.stepG,5));
    if(!scalable)return{min:base,max:base,step,scalable:false};
    const min=Math.max(1,num(raw.min_g!=null?raw.min_g:raw.minG,Math.max(5,Math.round(base*0.5))));
    const rawMax=num(raw.max_g!=null?raw.max_g:raw.maxG,Math.max(base,Math.round(base*2)));
    const max=Math.max(min,categoryLimit(line.ingredient,rawMax));
    return{min,max,step,scalable:true};
  }

  function clampStep(value,limits){
    const clipped=Math.min(limits.max,Math.max(limits.min,num(value)));
    const stepped=Math.round(clipped/limits.step)*limits.step;
    return Math.min(limits.max,Math.max(limits.min,stepped));
  }

  function scoreMacros(macros,target){
    const t=target||{};
    const rel=(a,b)=>Math.abs(num(a)-num(b))/Math.max(1,num(b));
    const proteinPenalty=macros.p<num(t.p)?1.45:0.45;
    return rel(macros.kcal,t.kcal)*1.4+
      rel(macros.p,t.p)*proteinPenalty+
      rel(macros.c,t.c)*0.55+
      rel(macros.f,t.f)*0.55;
  }

  function macrosFromSolvedLines(lines){
    const total={kcal:0,p:0,c:0,f:0};
    lines.forEach(line=>addMacros(total,macrosForIngredient(line.ingredient,line.grams)));
    return total;
  }

  function optimizeLines(source,target,seedScale){
    const lines=source.map(line=>{
      const limits=lineLimits(line);
      return {...line,limits,grams:clampStep(line.grams*(seedScale||1),limits)};
    });
    let bestScore=scoreMacros(macrosFromSolvedLines(lines),target);
    for(let iter=0;iter<140;iter++){
      let improved=false;
      for(let i=0;i<lines.length;i++){
        const line=lines[i];
        if(!line.limits.scalable)continue;
        let bestGrams=line.grams;
        for(const dir of [1,-1]){
          const next=clampStep(line.grams+dir*line.limits.step,line.limits);
          if(next===line.grams)continue;
          line.grams=next;
          const s=scoreMacros(macrosFromSolvedLines(lines),target);
          if(s+0.0001<bestScore){bestScore=s;bestGrams=next;improved=true;}
        }
        line.grams=bestGrams;
      }
      if(!improved)break;
    }
    return{lines,score:bestScore,macros:macrosFromSolvedLines(lines)};
  }

  function solveDishPortion(dish,mealTarget,options){
    const catalog=(options&&options.catalog)||{};
    const maps=catalogMaps(catalog);
    const lines=dishLines(dish,catalog,maps);
    if(!lines.length)return{ok:false,no_solution:"dish_without_ingredients",dish,score:Infinity};
    const missing=lines.find(line=>!line.ingredient||macroPer100(line.ingredient).kcal<=0);
    if(missing)return{ok:false,no_solution:"ingredient_without_macros",dish,score:Infinity,line:missing.raw};
    const base=macrosFromSolvedLines(lines);
    const seeds=[1];
    if(base.kcal>0&&mealTarget&&mealTarget.kcal>0)seeds.push(mealTarget.kcal/base.kcal);
    if(base.p>0&&mealTarget&&mealTarget.p>0)seeds.push(mealTarget.p/base.p);
    let best=null;
    seeds.forEach(seed=>{
      const solved=optimizeLines(lines,mealTarget,Math.max(0.35,Math.min(2.5,seed)));
      if(!best||solved.score<best.score)best=solved;
    });
    const rounded=roundMacros(best.macros);
    const residual={
      kcal:Math.round(num(mealTarget&&mealTarget.kcal)-rounded.kcal),
      p:Math.round(num(mealTarget&&mealTarget.p)-rounded.p),
      c:Math.round(num(mealTarget&&mealTarget.c)-rounded.c),
      f:Math.round(num(mealTarget&&mealTarget.f)-rounded.f),
    };
    return{
      ok:true,dish,score:best.score,macros:rounded,residual,
      ingredients:best.lines.map(line=>{
        const m=roundMacros(macrosForIngredient(line.ingredient,line.grams));
        return {
          ingredient_id:line.ingredient&&line.ingredient.id,
          ingredientSlug:slugFor(line.ingredient),
          nombre:line.ingredient&&line.ingredient.name,
          gramos:Math.round(line.grams),
          kcal:m.kcal,proteina_g:m.p,carbohidratos_g:m.c,grasa_g:m.f,
        };
      }),
    };
  }

  // Hash determinista → [0,1). Usado como desempate de variedad por fecha:
  // el mismo día siempre produce el mismo plan, pero días distintos rotan
  // entre platos casi equivalentes en vez de repetir siempre el mismo ganador.
  function seededJitter(seed){
    let h=2166136261;
    const s=String(seed||"");
    for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}
    return ((h>>>0)%1000)/1000;
  }
  // Peso del desempate de variedad. Con 0.03 casi nunca superaba la diferencia
  // de score entre platos vecinos y todos los usuarios con metas parecidas
  // recibían el mismo plato; globalClosePass() cierra luego los macros del día.
  const VARIETY_JITTER_WEIGHT=0.10;
  // REQ-319: el día lleva fruta. En los momentos donde encaja, un plato con fruta
  // gana esta ventaja mientras el día no llegue a su mínimo (2 comidas con fruta
  // desde 4 comidas al día; 1 con menos).
  const FRUIT_SLOTS=new Set(["desayuno","media_manana","merienda","snack","recena"]);
  const FRUIT_BONUS=0.12;
  function fruitMealsTarget(mealCount){return mealCount>=4?2:1;}

  // ── REQ-360/412: comidas habituales, lo que el usuario cumple en cada franja ──
  // Lo que la persona come 2 o más veces en una franja se vuelve a sugerir,
  // haya quedado o no el día en meta: la porción la ajusta el solver. Las
  // restricciones vigentes, los descartes y los platos bloqueados siguen
  // mandando (el plato habitual solo entra si sigue siendo candidato compatible
  // de su franja).
  const HABIT_RULES={
    windowDays:28,      // historial que se mira hacia atrás
    minLoggedDays:1,
    minQualifiedDays:0,
    requireGoal:false,  // REQ-412: no hace falta que el día quede en meta
    minRepeats:2,       // veces que debe repetirse el plato en esa franja
    minShare:0.5,       // y en al menos la mitad de los días con esa franja registrada
    minReplacements:2,  // o las veces que reemplazó a lo sugerido en esa franja
    minMisses:2,        // veces saltado o reemplazado para dejar de sugerirlo
    kcalPct:0.10,       // meta (dayMeetsMacroGoal): kcal a ±10 %
    proteinPct:0.90,    // y proteína ≥ 90 %
  };
  // Bonificación del plato habitual en su franja. El score del solver va de ~0.1
  // (encaje perfecto) a ~1.5 (malo): con 1.0 el habitual gana siempre que su
  // porción pueda ajustarse razonablemente a la franja.
  const HABIT_BONUS=1.0;

  // ¿El día consumido llegó a la meta? Criterio de registro real (más amplio que
  // DIET_CONTRACT, que es para el menú prescrito): kcal ±10 % y proteína ≥ 90 %.
  function dayMeetsMacroGoal(totals,target){
    const tk=num(target&&target.kcal),tp=num(target&&target.p);
    const k=num(totals&&totals.kcal),p=num(totals&&(totals.p!=null?totals.p:totals.proteina_g));
    if(tk<=0||k<=0)return false;
    if(Math.abs(k-tk)>tk*HABIT_RULES.kcalPct)return false;
    if(tp>0&&p<tp*HABIT_RULES.proteinPct)return false;
    return true;
  }

  // REQ-413: {drop:true} propone repartir una franja que casi nunca se registra;
  // skip trae claves improvementKey() ya aceptadas o descartadas; max, el tope.
  const improvementKey=change=>`${change&&change.type}:${change&&change.slot}`;
  function analyzeIntakeDays(history,target,slots,{prefs={},catalog={},drop=false,skip=[],max=3}={}){
    const days=Array.isArray(history)?history:[];
    const average={kcal:0,p:0,c:0,f:0};
    days.forEach(day=>addMacros(average,mealMacrosForTotals(day.totals)));
    Object.keys(average).forEach(key=>average[key]/=Math.max(1,days.length));
    const entries=days.flatMap(day=>day.meals||[]).filter(meal=>meal.nombre);
    const bySlot=slots.map(({id,slot})=>{
      const logged=days.map(day=>(day.meals||[]).filter(meal=>slotIdForMeal(meal)===id));
      const counts=new Map();
      logged.forEach(meals=>{
        const distinct=new Map(meals.filter(meal=>meal.nombre).map(meal=>[solverKey(meal.nombre),meal.nombre]));
        distinct.forEach((name,key)=>{
          const current=counts.get(key)||{name,count:0};
          current.count++;
          counts.set(key,current);
        });
      });
      const repeated=[...counts.values()].sort((a,b)=>b.count-a.count)[0];
      const total=logged.flat().reduce((sum,meal)=>addMacros(sum,mealMacrosForTotals(meal)),{kcal:0,p:0,c:0,f:0});
      Object.keys(total).forEach(key=>total[key]/=Math.max(1,days.length));
      return {id,label:slot,average:roundMacros(total),missed:logged.filter(meals=>!meals.length).length,repeated:repeated?.count>=2?repeated.name:null};
    });
    const highlight=bySlot.filter(slot=>slot.average.p>0).sort((a,b)=>b.average.p-a.average.p)[0]||null;
    const changes=[];
    if(!days.length||dayMeetsMacroGoal(average,target))return {average:roundMacros(average),bySlot,highlight,changes};

    const compatible=entries.filter(meal=>!mealPreferenceConflict(meal,prefs,catalog)
      &&dietAllowsText([meal.nombre,...(meal.ingredientes||[]).map(line=>line.nombre||line.name)].join(" "),prefs));
    const candidates=[];
    const tk=num(target.kcal),tp=num(target.p);
    const calorieGap=tk-average.kcal,proteinGap=tp-average.p;
    const score=delta=>Math.abs(calorieGap)/Math.max(1,tk)+Math.max(0,proteinGap)/Math.max(1,tp)
      -Math.abs(calorieGap-delta.kcal)/Math.max(1,tk)-Math.max(0,proteinGap-delta.p)/Math.max(1,tp);
    const propose=(type,meal,delta,details)=>{
      if(skip.includes(improvementKey({type,slot:slotIdForMeal(meal)})))return;
      const impact=score(delta);
      if(impact>0||type==="add")candidates.push({type,slot:slotIdForMeal(meal),dish:meal.nombre,delta:roundMacros(delta),...details,impact});
    };
    const maps=catalogMaps(catalog);
    const dropped=drop&&slots.length>2?bySlot.map(slot=>{
      const asked=days.filter(day=>!Array.isArray(day.slots)||day.slots.includes(slot.id));
      return {...slot,asked:asked.length,empty:asked.filter(day=>!(day.meals||[]).some(meal=>slotIdForMeal(meal)===slot.id)).length};
    }).filter(slot=>slot.asked>=3&&slot.empty*2>=slot.asked&&!skip.includes(improvementKey({type:"drop",slot:slot.id})))
      .sort((a,b)=>b.empty/b.asked-a.empty/a.asked)[0]:null;
    if(dropped)candidates.push({type:"drop",slot:dropped.id,impact:0});
    if(tp>0&&average.p<tp*.9&&compatible.length){
      const meal=compatible.filter(entry=>!skip.includes(improvementKey({type:"add",slot:slotIdForMeal(entry)}))).sort((a,b)=>mealMacrosForTotals(b).p-mealMacrosForTotals(a).p)[0];
      // Un suplemento en polvo no va sobre un almuerzo o una cena.
      const plate=meal&&["almuerzo","cena"].includes(slotIdForMeal(meal));
      const additions=maps.ingredients.filter(ingredient=>ingredient.name&&!(plate&&/polvo|caseina|whey|suplement/.test(solverKey(ingredient.name)))&&dietAllowsText(ingredient.name,prefs)
        &&!mealPreferenceConflict({nombre:ingredient.name},prefs,catalog))
        .map(ingredient=>({ingredient,delta:macrosForIngredient(ingredient,50)}))
        .filter(({delta})=>delta.p>=4&&delta.kcal>0)
        .sort((a,b)=>score(b.delta)-score(a.delta));
      if(meal&&additions.length){
        const {ingredient,delta}=additions[0];
        propose("add",meal,delta,{ingredient:ingredient.name,ingredientId:ingredient.id,grams:50});
      }
    }
    if(tk>0&&Math.abs(calorieGap)>tk*.1){
      const direction=Math.sign(calorieGap);
      compatible.forEach(meal=>{
        const lines=(meal.ingredientes||[]).map(line=>({grams:num(line.grams??line.gramos),ingredient:ingredientForLine(line,maps)}))
          .filter(({grams,ingredient})=>ingredient&&grams>0&&macroPer100(ingredient).kcal>0);
        const selected=lines.sort((a,b)=>macrosForIngredient(b.ingredient,b.grams).kcal-macrosForIngredient(a.ingredient,a.grams).kcal)[0];
        if(selected){
          const grams=Math.round(selected.grams/4);
          if(grams>0)propose("portion",meal,macrosForIngredient(selected.ingredient,direction*grams),
            {ingredient:selected.ingredient.name,ingredientId:selected.ingredient.id,grams:direction*grams});
        }else{
          const macros=mealMacrosForTotals(meal);
          propose("portion",meal,Object.fromEntries(Object.entries(macros).map(([key,value])=>[key,value*direction/4])),{factor:1+direction/4});
        }
      });
    }
    bySlot.forEach(slot=>{
      const meals=compatible.filter(meal=>slotIdForMeal(meal)===slot.id);
      const repeated=meals.find(meal=>meal.nombre===slot.repeated);
      if(repeated)meals.filter(meal=>meal.nombre!==repeated.nombre&&meal.dishSlug).forEach(meal=>{
        const from=mealMacrosForTotals(repeated),to=mealMacrosForTotals(meal);
        propose("swap",repeated,Object.fromEntries(Object.keys(to).map(key=>[key,to[key]-from[key]])),
          {replacement:meal.nombre,replacementSlug:meal.dishSlug});
      });
      if(slot.missed>=2&&calorieGap>0&&!(dropped&&dropped.id===slot.id))meals.forEach(meal=>propose("fill",meal,mealMacrosForTotals(meal),meal.dishSlug?{dishSlug:meal.dishSlug}:{}));
    });
    const types=new Set();
    const rank=change=>change.type==="add"?2:change.type==="drop"?1:0;
    const ranked=candidates.sort((a,b)=>rank(b)-rank(a)||b.impact-a.impact);
    ranked.filter(change=>{
      if(types.has(change.type))return false;
      types.add(change.type);
      return true;
    }).slice(0,max)
      .sort((a,b)=>b.impact-a.impact).forEach(({impact,...change})=>changes.push(change));
    return {average:roundMacros(average),bySlot,highlight,changes};
  }

  // REQ-413: aplica una mejora aceptada (add o portion) a una comida pendiente del
  // mismo plato. Devuelve la comida nueva, o null si no aplica.
  function improveMealEntry(entry,change){
    if(!entry||!change||solverKey(entry.nombre)!==solverKey(change.dish))return null;
    const next={...entry,ingredientes:(entry.ingredientes||[]).map(line=>({...line}))};
    const shift=(delta,ratio)=>{
      [["kcal","kcal"],["proteina_g","p"],["carbohidratos_g","c"],["grasa_g","f"]].forEach(([field,key])=>{
        next[field]=Math.max(0,Math.round(num(entry[field])+num(delta&&delta[key])*ratio));
      });
      return next;
    };
    const line=next.ingredientes.find(item=>solverKey(item.nombre||item.name)===solverKey(change.ingredient||""));
    if(change.type==="add"){
      if(line)line.gramos=Math.round(num(line.gramos)+num(change.grams));
      else next.ingredientes.push({nombre:change.ingredient,gramos:Math.round(num(change.grams))});
      return shift(change.delta,1);
    }
    if(change.type!=="portion")return null;
    if(num(change.factor)>0){
      next.ingredientes.forEach(item=>{item.gramos=Math.round(num(item.gramos)*change.factor);});
      return shift({kcal:entry.kcal,p:entry.proteina_g,c:entry.carbohidratos_g,f:entry.grasa_g},change.factor-1);
    }
    if(!line||!num(change.grams))return null;
    // Nunca quita más de la mitad de la línea.
    const grams=Math.max(num(change.grams),-num(line.gramos)/2);
    line.gramos=Math.round(num(line.gramos)+grams);
    return shift(change.delta,grams/num(change.grams));
  }

  const habitKey=meal=>String(meal&&meal.dishSlug||"").trim()||solverKey(meal&&(meal.nombre||meal.name)||"");
  // REQ-412: platos sugeridos que no se cumplen. day.missed trae lo sugerido que
  // se saltó o se reemplazó; day.meals, lo comido; day.chosen, lo que el usuario
  // puso a mano: levanta la pausa y solo cuenta lo que pase desde entonces.
  // Devuelve {slot:[clave]}: la clave es el slug del catálogo o el nombre.
  function pausedSuggestions(history,opts){
    const rules={...HABIT_RULES,...(opts||{})};
    const stats=new Map();
    const at=(slot,key)=>{
      if(!stats.has(slot))stats.set(slot,new Map());
      const dishes=stats.get(slot);
      if(!dishes.has(key))dishes.set(key,{missed:[],done:[],lastChosen:""});
      return dishes.get(key);
    };
    (Array.isArray(history)?history:[]).forEach(day=>{
      const date=String(day&&day.date||"");if(!date)return;
      const each=(list,apply)=>(Array.isArray(list)?list:[]).forEach(meal=>{
        const slot=slotIdForMeal(meal),key=habitKey(meal);
        if(slot&&key)apply(at(slot,key));
      });
      each(day.missed,s=>{s.missed.push(date);});
      each(day.meals,s=>{s.done.push(date);});
      each(day.chosen,s=>{if(date>s.lastChosen)s.lastChosen=date;});
    });
    const out={};
    stats.forEach((dishes,slot)=>{
      const keys=[...dishes].filter(([,s])=>{
        const missed=s.missed.filter(date=>date>s.lastChosen).length;
        return missed>=rules.minMisses&&s.done.filter(date=>date>=s.lastChosen).length<missed;
      }).map(([key])=>key);
      if(keys.length)out[slot]=keys.sort();
    });
    return out;
  }

  // history: [{date:"YYYY-MM-DD", totals:{kcal,p,c,f}, target:{kcal,p,c,f},
  //            meals:[{slot_id, dishSlug?, nombre, replaced?}]}] — solo comidas registradas.
  // Devuelve {ready, loggedDays, qualifiedDays, bySlot:{slot:{dishSlug,nombre,count,days,share}}}.
  // REQ-406: el primer menú tras «Tus primeros días» parte de lo registrado en
  // el periodo: días completos (ya filtrados por quien llama), sin exigir meta,
  // con 2 repeticiones en la franja y en al menos la mitad de esos días. Solo
  // platos del catálogo (con dishSlug); las comidas propias son REQ-407.
  // REQ-407: también cuentan las comidas propias (sin dishSlug); se sirven con
  // customHabitMeal() a partir de sus valores registrados.
  const INTAKE_HABIT_RULES={minLoggedDays:1,minQualifiedDays:0,minRepeats:2,minShare:0.5,requireGoal:false,requireSlug:false,shareOfAllDays:true};
  function learnHabitualMeals(history,opts){
    const rules={...HABIT_RULES,...(opts&&opts.mode==="intake"?INTAKE_HABIT_RULES:{}),...(opts||{})};
    const rows=(Array.isArray(history)?history:[])
      .filter(day=>day&&day.date&&Array.isArray(day.meals)&&day.meals.length)
      .sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const seenDates=new Set();
    const logged=rows.filter(day=>!seenDates.has(day.date)&&seenDates.add(day.date));
    const qualified=rules.requireGoal===false?logged:logged.filter(day=>dayMeetsMacroGoal(day.totals,day.target));
    const result={ready:false,loggedDays:logged.length,qualifiedDays:qualified.length,bySlot:{}};
    if(logged.length<rules.minLoggedDays||qualified.length<rules.minQualifiedDays)return result;
    const perSlot=new Map();
    const paused=rules.paused||pausedSuggestions(history);
    qualified.forEach((day,recency)=>{
      const seenSlots=new Set();
      day.meals.forEach(meal=>{
        const slot=slotIdForMeal(meal);
        const nombre=String(meal&&(meal.nombre||meal.name)||"").trim();
        const slug=String(meal&&meal.dishSlug||"").trim();
        const key=slug||solverKey(nombre);
        if(!slot||!key||seenSlots.has(slot)||(rules.requireSlug&&!slug))return;
        seenSlots.add(slot);
        if(!perSlot.has(slot))perSlot.set(slot,{days:0,dishes:new Map()});
        const entry=perSlot.get(slot);
        entry.days++;
        const prev=entry.dishes.get(key)||{dishSlug:slug||null,nombre,count:0,replacements:0,lastRecency:recency,values:{kcal:0,p:0,c:0,f:0},valued:0,ingredientes:null};
        prev.count++;
        if(meal.replaced)prev.replacements++;
        // REQ-407: valores promedio y líneas de la vez más reciente, para servir
        // una comida propia sin pasar por el catálogo.
        const k=num(meal&&meal.kcal);
        if(k>0){prev.values.kcal+=k;prev.values.p+=num(meal.p!=null?meal.p:meal.proteina_g);prev.values.c+=num(meal.c!=null?meal.c:meal.carbohidratos_g);prev.values.f+=num(meal.f!=null?meal.f:meal.grasa_g);prev.valued++;}
        if(!prev.ingredientes)prev.ingredientes=scalableLines(meal);
        if(!prev.dishSlug&&slug)prev.dishSlug=slug;
        entry.dishes.set(key,prev);
      });
    });
    perSlot.forEach((entry,slot)=>{
      // REQ-412: lo que está en pausa no es hábito; lo que se come en su lugar
      // toma la franja aunque no llegue a la mitad de los días.
      const shareOf=dish=>dish.count/(rules.shareOfAllDays?qualified.length:entry.days);
      const best=[...entry.dishes.entries()].filter(([key])=>!(paused[slot]||[]).includes(key)).map(([,dish])=>dish)
        .filter(dish=>dish.count>=rules.minRepeats&&shareOf(dish)>=rules.minShare||dish.replacements>=rules.minReplacements)
        .sort((a,b)=>b.count-a.count||a.lastRecency-b.lastRecency)[0];
      if(!best)return;
      const share=shareOf(best);
      result.bySlot[slot]={dishSlug:best.dishSlug,nombre:best.nombre,count:best.count,days:entry.days,share:Number(share.toFixed(2)),...(best.replacements?{replacements:best.replacements}:{})};
      if(!best.dishSlug){
        if(!best.valued)return void delete result.bySlot[slot];
        const v=best.values,n=best.valued;
        result.bySlot[slot].values={kcal:v.kcal/n,p:v.p/n,c:v.c/n,f:v.f/n};
        if(best.ingredientes)result.bySlot[slot].ingredientes=best.ingredientes;
      }
    });
    result.ready=Object.keys(result.bySlot).length>0;
    return result;
  }

  // Líneas por gramos con base conocida, o null: una comida guardada solo con totales
  // no debe tapar las líneas de otra vez que sí se registró por alimento.
  function scalableLines(meal){
    const lines=(Array.isArray(meal&&meal.ingredientes)?meal.ingredientes:[])
      .filter(line=>line&&num(line.gramos!=null?line.gramos:line.grams)>0&&line.base);
    return lines.length?lines:null;
  }

  // ── REQ-429: lo que el usuario ya registró va antes que el catálogo ─────────
  // Basta con haberlo registrado una vez. Se agrupa por tipo de comida: los
  // momentos ligeros (media mañana, merienda, snack, recena) comparten lista.
  const KNOWN_MEALS_DAYS=90;
  const KNOWN_MAX_WEIGHT=3;
  const SNACK_SLOTS=new Set(["media_manana","merienda","snack","recena"]);
  function mealTypeForSlot(slot){
    const key=solverKey(slot);
    return SNACK_SLOTS.has(key)?"snack":MEAL_SLOT_VOCAB.has(key)?key:"";
  }
  // history: mismo formato que learnHabitualMeals. Devuelve {tipo:[comida]}, primero
  // lo más repetido y, a igualdad, lo más reciente. Lo pausado (REQ-412) no entra.
  // Lo que no tiene franja (un extra sin clasificar) queda aparte, en `other`.
  function knownMealsFromHistory(history,opts){
    const paused=opts&&opts.paused||{};
    const pausedKeys=type=>new Set(Object.entries(paused).filter(([slot])=>mealTypeForSlot(slot)===type).flatMap(([,keys])=>keys||[]));
    const byType=new Map();
    (Array.isArray(history)?history:[]).filter(day=>day&&day.date)
      .sort((a,b)=>String(b.date).localeCompare(String(a.date))).forEach(day=>{
        (day.meals||[]).forEach(meal=>{
          const key=habitKey(meal),nombre=String(meal&&(meal.nombre||meal.name)||"").trim();
          if(!key||!nombre)return;
          const type=mealTypeForSlot(slotIdForMeal(meal))||"other";
          if(!byType.has(type))byType.set(type,new Map());
          const list=byType.get(type);
          const entry=list.get(key)||{key,dishSlug:String(meal.dishSlug||"").trim()||null,nombre,count:0,lastDate:String(day.date),sum:{kcal:0,p:0,c:0,f:0},valued:0,ingredientes:null};
          entry.count++;
          if(num(meal.kcal)>0){addMacros(entry.sum,mealMacrosForTotals(meal));entry.valued++;}
          if(!entry.ingredientes)entry.ingredientes=scalableLines(meal);
          list.set(key,entry);
        });
      });
    const out={};
    byType.forEach((list,type)=>{
      const skip=pausedKeys(type);
      const meals=[...list.values()].filter(entry=>!skip.has(entry.key)&&(entry.dishSlug||entry.valued))
        .sort((a,b)=>b.count-a.count||b.lastDate.localeCompare(a.lastDate)||a.key.localeCompare(b.key))
        .map(({sum,valued,ingredientes,...entry})=>({...entry,
          ...(valued?{values:{kcal:sum.kcal/valued,p:sum.p/valued,c:sum.c/valued,f:sum.f/valued}}:{}),
          ...(ingredientes?{ingredientes}:{})}));
      if(meals.length)out[type]=meals;
    });
    return out;
  }

  // Cómo se puede servir hoy una comida conocida en una franja: "solve" si es un plato
  // del catálogo que encaja allí (el motor ajusta la receta), "fixed" con los valores
  // que registró el usuario, o "" si una restricción vigente la excluye.
  function knownMealMode(meal,slotId,prefs,catalog){
    if(!meal||mealPreferenceConflict(meal,prefs,catalog))return "";
    const dish=meal.dishSlug&&(Array.isArray(catalog&&catalog.dishes)?catalog.dishes:[]).find(d=>slugFor(d)===meal.dishSlug);
    if(dish&&compatibleDishesForSlot(slotId,prefs,catalog).includes(dish)&&solveDishPortion(dish,{kcal:400,p:25,c:45,f:12},{catalog}).ok)return "solve";
    if(!dish&&!dietAllowsText([meal.nombre,...(meal.ingredientes||[]).map(line=>line.nombre||line.name)].join(" "),prefs))return "";
    return meal.values&&num(meal.values.kcal)>0?"fixed":"";
  }
  // Comida conocida lista para una franja, con la porción ajustada a su meta.
  function serveKnownMeal(meal,slotId,slotTarget,prefs,catalog){
    const mode=knownMealMode(meal,slotId,prefs,catalog);
    if(!mode)return null;
    if(mode==="fixed")return customHabitMeal(meal,slotId,slotTarget);
    const dish=catalog.dishes.find(d=>slugFor(d)===meal.dishSlug);
    const solved=solveDishPortion(dish,slotTarget,{catalog});
    return solved.ok?{...normalizeSolvedMeal(solved,{id:slotId}),habit:true}:null;
  }

  // Turnos repartidos según cuántas veces se registró cada comida (tope 3), sin
  // repetir seguido mientras haya otra: [a×3, b, c] → a b a c a.
  function knownRotation(pool){
    const items=pool.map(meal=>({meal,weight:Math.min(KNOWN_MAX_WEIGHT,Math.max(1,num(meal.count))),turn:0}));
    const total=items.reduce((sum,item)=>sum+item.weight,0),out=[];
    for(let i=0;i<total;i++){
      items.forEach(item=>{item.turn+=item.weight;});
      const next=items.reduce((best,item)=>item.turn>best.turn?item:best);
      next.turn-=total;
      out.push(next.meal);
    }
    return out;
  }
  // Qué comida conocida toca en cada franja de una fecha. Un hábito claro (más de la
  // mitad de los días, un reemplazo repetido o un cambio aceptado) se queda con su
  // franja; las demás rotan entre todo lo registrado para ese tipo de comida.
  // opts: {date, slots:[id], habits:{slot:hábito}, taken:[clave o nombre], allow(meal,slot)}
  // turn adelanta la rotación («Preparar otra semana»). La misma fecha y el mismo turno
  // siempre dan lo mismo. Las franjas sin nada conocido no salen.
  function knownMealsForDate(known,opts){
    const {date,slots=[],habits={},taken=[],turn=0,allow=()=>true}=opts||{};
    const used=new Set(taken.filter(Boolean).flatMap(value=>[String(value),solverKey(value)]));
    const isUsed=meal=>used.has(habitKey(meal))||used.has(solverKey(meal.nombre));
    const take=(slot,meal)=>{out[slot]=meal;used.add(habitKey(meal));used.add(solverKey(meal.nombre));};
    const out={},poolFor=slot=>(known&&known[mealTypeForSlot(slot)]||[]).filter(meal=>!isUsed(meal)&&allow(meal,slot));
    slots.forEach(slot=>{
      const habit=habits&&habits[slot];
      if(!habit||isUsed(habit)||!allow(habit,slot))return;
      if(habit.change||num(habit.share)>0.5||num(habit.replacements)>=HABIT_RULES.minReplacements||poolFor(slot).length<2)take(slot,habit);
    });
    const time=Date.parse(String(date)+"T00:00:00Z");
    const dayNumber=Number.isFinite(time)?Math.floor(time/864e5):0;
    const yesterday=Number.isFinite(time)?new Date(time-864e5).toISOString().slice(0,10):"";
    slots.forEach(slot=>{
      if(out[slot])return;
      const pool=poolFor(slot);
      if(!pool.length)return;
      const rotation=knownRotation(pool),start=(dayNumber+Math.max(0,num(turn)))%rotation.length;
      const ordered=[...rotation.slice(start),...rotation.slice(0,start)];
      take(slot,ordered.find(meal=>meal.lastDate!==yesterday)||ordered[0]);
    });
    return out;
  }

  // REQ-407: una comida propia habitual (sin plato del catálogo) entra al menú
  // con su nombre y sus valores, con la porción ajustada a la meta de la franja.
  // Con líneas por gramos se escalan con lineLimits()/clampStep(); solo con
  // totales, un multiplicador de 0,5 a 1,5 en pasos de 0,25.
  const CUSTOM_PORTIONS=[0.5,0.75,1,1.25,1.5];
  function customHabitMeal(habit,slotId,slotTarget){
    const v=habit&&habit.values;
    const tk=num(slotTarget&&slotTarget.kcal);
    if(!v||!(num(v.kcal)>0)||!(tk>0))return null;
    const ratio=tk/num(v.kcal);
    const lines=Array.isArray(habit.ingredientes)?habit.ingredientes:[];
    const r1=x=>Math.round(num(x)*10)/10;
    if(lines.length){
      const scaled=lines.map(line=>{
        const grams=num(line.gramos!=null?line.gramos:line.grams);
        const limits=lineLimits({grams,raw:{}});
        const g=clampStep(grams*ratio,limits);
        const b=line.base||{};
        return {nombre:line.nombre||line.name,gramos:g,kcal:num(b.kcal)*g/100,p:num(b.p)*g/100,c:num(b.c)*g/100,f:num(b.f)*g/100};
      });
      const t=scaled.reduce((sum,l)=>({kcal:sum.kcal+l.kcal,p:sum.p+l.p,c:sum.c+l.c,f:sum.f+l.f}),{kcal:0,p:0,c:0,f:0});
      return {slot_id:slotId,nombre:habit.nombre,kcal:Math.round(t.kcal),proteina_g:r1(t.p),carbohidratos_g:r1(t.c),grasa_g:r1(t.f),
        ingredientes:scaled.map(l=>({nombre:l.nombre,gramos:l.gramos})),habit:true,custom:true};
    }
    const portion=CUSTOM_PORTIONS.reduce((best,m)=>Math.abs(m-ratio)<Math.abs(best-ratio)?m:best,1);
    return {slot_id:slotId,nombre:habit.nombre,kcal:Math.round(num(v.kcal)*portion),proteina_g:r1(num(v.p)*portion),carbohidratos_g:r1(num(v.c)*portion),grasa_g:r1(num(v.f)*portion),
      ingredientes:[],habit:true,custom:true,portion};
  }

  // REQ-406: los cambios aceptados en «Así comes» van encima de los hábitos.
  // swap y fill cambian el plato de la franja (si es del catálogo); add y portion
  // quedan como ajustes de ingredientes del plato de esa franja.
  function applyIntakeChanges(learned,accepted){
    const bySlot={...((learned&&learned.bySlot)||{})},adjust=[];
    (Array.isArray(accepted)?accepted:[]).forEach(change=>{
      if(!change||!change.slot)return;
      if(change.type==="swap"&&change.replacementSlug){
        bySlot[change.slot]={dishSlug:change.replacementSlug,nombre:change.replacement,count:0,days:0,share:0,change:"swap"};
      }else if(change.type==="fill"&&change.dishSlug&&!bySlot[change.slot]){
        bySlot[change.slot]={dishSlug:change.dishSlug,nombre:change.dish,count:0,days:0,share:0,change:"fill"};
      }else if(change.type==="add"&&change.ingredient&&num(change.grams)>0){
        adjust.push({slot:change.slot,dish:change.dish,type:"add",ingredient:change.ingredient,grams:num(change.grams)});
      }else if(change.type==="portion"){
        adjust.push({slot:change.slot,dish:change.dish,type:"portion",ingredient:change.ingredient||null,grams:num(change.grams),factor:num(change.factor)||null});
      }
    });
    return {ready:Object.keys(bySlot).length>0||adjust.length>0,bySlot,adjust};
  }
  // Aplica los ajustes a las comidas de un día propuesto (antes del cierre del
  // día). Solo toca la comida de la franja que sigue siendo el mismo plato.
  function applyIntakeAdjustments(comidas,adjust){
    const list=(Array.isArray(comidas)?comidas:[]).map(c=>({...c,ingredientes:(c.ingredientes||[]).map(line=>({...line}))}));
    (Array.isArray(adjust)?adjust:[]).forEach(a=>{
      const meal=list.find(c=>c.slot_id===a.slot&&solverKey(c.nombre)===solverKey(a.dish));
      if(!meal)return;
      const grams=line=>num(line.gramos!=null?line.gramos:line.grams);
      const setGrams=(line,value)=>{const g=Math.max(5,Math.round(value/5)*5);if(line.gramos!=null)line.gramos=g;else line.grams=g;};
      if(a.type==="add"){
        const line=meal.ingredientes.find(l=>solverKey(l.nombre||l.name)===solverKey(a.ingredient));
        if(line)setGrams(line,grams(line)+a.grams);
        else meal.ingredientes.push({nombre:a.ingredient,gramos:Math.round(a.grams)});
        meal.intakeChange=true;
      }else if(a.type==="portion"){
        if(a.ingredient){
          const line=meal.ingredientes.find(l=>solverKey(l.nombre||l.name)===solverKey(a.ingredient));
          if(line){setGrams(line,grams(line)+a.grams);meal.intakeChange=true;}
        }else if(a.factor>0){
          meal.ingredientes.forEach(line=>setGrams(line,grams(line)*a.factor));
          meal.intakeChange=true;
        }
      }
    });
    return list;
  }

  // Normaliza ctx.habitualBySlot (objeto o Map) a Map slot → dishSlug.
  function habitSlugMap(habitual){
    const out=new Map();
    if(!habitual)return out;
    const entries=habitual instanceof Map?[...habitual.entries()]:Object.entries(habitual.bySlot||habitual);
    entries.forEach(([slot,habit])=>{
      const slug=typeof habit==="string"?habit:habit&&habit.dishSlug;
      if(slot&&slug)out.set(solverKey(slot),String(slug));
    });
    return out;
  }

  // REQ-412: ctx.pausedBySlot ({slot:[clave]}) a Map slot → Set de claves.
  function pausedKeyMap(paused){
    return new Map(Object.entries(paused||{}).map(([slot,keys])=>[solverKey(slot),new Set(Array.isArray(keys)?keys:[])]));
  }

  function dishHasFruit(dish,catalog,maps){
    return dishLines(dish,catalog,maps||catalogMaps(catalog)).some(line=>/fruta/i.test(String(line.ingredient&&line.ingredient.category||"")));
  }

  // kcal base de un plato con sus gramajes de receta (proxy barato para pre-rankear).
  function dishBaseKcal(dish,catalog,maps){
    const lines=dishLines(dish,catalog,maps);
    if(!lines.length)return 0;
    const missing=lines.find(line=>!line.ingredient||macroPer100(line.ingredient).kcal<=0);
    if(missing)return 0;
    return macrosFromSolvedLines(lines).kcal;
  }

  function planDeterministicNutritionDay(ctx){
    const prefs=ctx&&ctx.prefs||{};
    const dayTarget=ctx&&ctx.dayTarget||ctx&&ctx.target||{kcal:2000,p:150,c:200,f:65};
    const generatedTargets=mealSlotTargets(dayTarget,prefs,ctx&&ctx.workoutContext);
    const slots=(Array.isArray(ctx&&ctx.slots)&&ctx.slots.length?ctx.slots:generatedTargets).map((slot,index)=>({
      id:slot.id||slot.slot_id||generatedTargets[index]&&generatedTargets[index].id,
      slot:slot.slot||slot.label||generatedTargets[index]&&generatedTargets[index].slot,
      target:(generatedTargets[index]&&generatedTargets[index].target)||generatedTargets[generatedTargets.length-1].target,
      index,
    })).filter(slot=>slot.id);
    const catalog=ctx&&ctx.catalog||{};
    const maps=catalogMaps(catalog);
    const dateSeed=ctx&&ctx.date?String(ctx.date):"";
    // varietySeed (id de usuario) separa los planes de usuarios distintos el
    // mismo día; sin él, la semilla era solo la fecha y todos veían lo mismo.
    const varietySeed=ctx&&ctx.varietySeed?String(ctx.varietySeed):"";
    const jitterSeed=varietySeed?varietySeed+"|"+dateSeed:dateSeed;
    const preferredCuisines=preferredCuisineTags(prefs);
    const dishBySlug=new Map((Array.isArray(catalog.dishes)?catalog.dishes:[]).map(dish=>[slugFor(dish),dish]));
    const mainIngredientCache=new Map();
    const mainIngredients=dish=>{
      const key=slugFor(dish);
      if(!mainIngredientCache.has(key))mainIngredientCache.set(key,new Set(dishLines(dish,catalog,maps)
        .filter(line=>line.ingredient&&num(line.grams)>=30).map(line=>slugFor(line.ingredient))));
      return mainIngredientCache.get(key);
    };
    const recentCuisines=new Map(),dayCuisines=new Map();
    const recentForCuisine=ctx&&(ctx.recentUsed instanceof Set||ctx.recentUsed instanceof Map)?ctx.recentUsed:new Set();
    recentForCuisine.forEach((value,key)=>{
      const slug=recentForCuisine instanceof Map?key:value;
      cuisineTagsForDish(dishBySlug.get(slug)).forEach(tag=>recentCuisines.set(tag,(recentCuisines.get(tag)||0)+1));
    });
    const used=new Set(),comidas=[],diagnostics=[],causes=[],cookingWarns=[];
    const habits=habitSlugMap(ctx&&ctx.habitualBySlot);
    const pausedMap=pausedKeyMap(ctx&&ctx.pausedBySlot);
    const userCooking=normalizedCookingLevel(prefs.cookingLevel);
    const fruitTarget=fruitMealsTarget(slots.length);
    let fruitMeals=0;
    // REQ-360: las franjas con plato habitual se resuelven primero, para que lo
    // conserven aunque otra franja también lo hubiera elegido.
    const solveOrder=habits.size?[...slots.filter(slot=>habits.has(slot.id)),...slots.filter(slot=>!habits.has(slot.id))]:slots;
    solveOrder.forEach(slot=>{
      // REQ-254: si no hay nada al nivel de cocina elegido, se sube un nivel y se avisa.
      let level=userCooking;
      let candidates=compatibleDishesForSlot(slot.id,prefs,catalog,{cookingLevel:level});
      while(!candidates.length&&nextCookingLevel(level)){
        level=nextCookingLevel(level);
        candidates=compatibleDishesForSlot(slot.id,prefs,catalog,{cookingLevel:level});
      }
      // REQ-412: lo que no se cumple en esta franja no se sugiere, salvo que no quede otra opción.
      const pausedKeys=pausedMap.get(solverKey(slot.id));
      if(pausedKeys){
        const active=candidates.filter(dish=>!pausedKeys.has(slugFor(dish))||slugFor(dish)===habits.get(slot.id));
        if(active.length)candidates=active;
      }
      candidates=simpleDishes(candidates,prefs,catalog,{keep:habits.get(slot.id)});
      if(candidates.length&&level!==userCooking)cookingWarns.push(cookingRelaxedWarn(slot.id,userCooking,level));
      if(!candidates.length){
        causes.push({slot:slot.id,reason:"slot_without_candidates"});
        return;
      }
      const prevDayUsed=ctx&&ctx.prevDayUsed instanceof Set?ctx.prevDayUsed:new Set();
      const recentUsed=ctx&&(ctx.recentUsed instanceof Set||ctx.recentUsed instanceof Map)?ctx.recentUsed:new Set();
      // Pre-rankeo por cercanía calórica al slot: con catálogos grandes, los 48
      // platos que reciben solver completo son los de tamaño más apropiado,
      // no los primeros en orden arbitrario del catálogo.
      const targetKcal=num(slot.target&&slot.target.kcal);
      const habitSlug=habits.get(slot.id)||"";
      let best=null;
      const viable=[];
      const ranked=candidates
        .map(dish=>({dish,baseKcal:dishBaseKcal(dish,catalog,maps)}))
        .sort((a,b)=>{
          const fresh=Number(recentUsed.has(slugFor(a.dish)))-Number(recentUsed.has(slugFor(b.dish)));
          if(fresh)return fresh;
          const da=a.baseKcal>0?Math.abs(a.baseKcal-targetKcal):Infinity;
          const db=b.baseKcal>0?Math.abs(b.baseKcal-targetKcal):Infinity;
          return da-db;
        });
      const shortlist=ranked.slice(0,48);
      // Retain the closest portions too: novelty must not discard the only
      // solvable recipes when many unused dishes have unsuitable base sizes.
      [...ranked].sort((a,b)=>Math.abs(a.baseKcal-targetKcal)-Math.abs(b.baseKcal-targetKcal)).slice(0,8).forEach(candidate=>{
        if(!shortlist.includes(candidate))shortlist.push(candidate);
      });
      // REQ-360: el plato habitual de la franja siempre recibe solver aunque su
      // receta base no esté entre las 48 de tamaño más parecido.
      if(habitSlug&&!shortlist.some(({dish})=>slugFor(dish)===habitSlug)){
        const habitual=ranked.find(({dish})=>slugFor(dish)===habitSlug);
        if(habitual)shortlist.push(habitual);
      }
      shortlist.forEach(({dish})=>{
        const solved=solveDishPortion(dish,slot.target,{catalog});
        if(!solved.ok){
          diagnostics.push({slot:slot.id,dish:dish.name,reason:solved.no_solution});
          return;
        }
        const slug=slugFor(dish);
        // El plato habitual de otra franja queda reservado para ella: aquí cuenta como repetido.
        const reservedElsewhere=!!habits.size&&slug!==habitSlug&&[...habits.values()].includes(slug);
        const reuse=used.has(slug)||reservedElsewhere?0.18:0;
        // El habitual no paga la penalización de repetición entre días: repetirlo es la idea.
        const isHabit=!reuse&&!!habitSlug&&slug===habitSlug;
        const yesterday=(!isHabit&&!reuse&&prevDayUsed.size&&prevDayUsed.has(slug))?0.10:0;
        const recent=(!isHabit&&!reuse&&!yesterday&&recentUsed.size&&recentUsed.has(slug))?0.06:0;
        const jitter=!isHabit&&jitterSeed?seededJitter(jitterSeed+"|"+slot.id+"|"+slug)*VARIETY_JITTER_WEIGHT:0;
        const prefAdj=preferenceScoreAdjustment(dish,prefs,catalog,maps);
        const cuisineAdj=isHabit?0:cuisineRepeatPenalty(dish,preferredCuisines,dayCuisines,recentCuisines);
        const hasFruit=FRUIT_SLOTS.has(slot.id)&&dishHasFruit(dish,catalog,maps);
        const fruitAdj=hasFruit&&fruitMeals<fruitTarget?-FRUIT_BONUS:0;
        const habitAdj=isHabit?-HABIT_BONUS:0;
        const score=solved.score+reuse+yesterday+recent+jitter+prefAdj+cuisineAdj+fruitAdj+habitAdj;
        const repeats=isHabit?0:(recentUsed instanceof Map?(recentUsed.get(slug)||0):Number(recentUsed.has(slug)));
        // Ingredient overlap distinguishes genuinely different dishes from renamed bowls.
        const own=mainIngredients(dish);
        let similarity=0;
        prevDayUsed.forEach(previous=>{
          const other=dishBySlug.get(previous);if(!other)return;
          const theirs=mainIngredients(other),union=new Set([...own,...theirs]);
          if(union.size)similarity=Math.max(similarity,[...own].filter(id=>theirs.has(id)).length/union.size);
        });
        viable.push({...solved,rankScore:score,hasFruit,isHabit,
          repeats:repeats+(prevDayUsed.has(slug)?2:0)+(used.has(slug)||reservedElsewhere?4:0),similarity});
      });
      // Rotate among nutritionally comparable portions; never trade restrictions
      // or a large nutritional error for novelty. Habits remain intentional repeats.
      const minScore=Math.min(...viable.map(candidate=>candidate.rankScore));
      // REQ-430: con menos platos para elegir, se admite algo más de margen hasta tener
      // uno distinto por día de la semana; el cierre del día corrige las porciones.
      const byScore=[...viable].sort((a,b)=>a.rankScore-b.rankScore);
      const margin=Math.max(minScore+0.20,Math.min(minScore+0.40,byScore.length?byScore[Math.min(6,byScore.length-1)].rankScore:0));
      best=viable.filter(candidate=>candidate.rankScore<=margin).sort((a,b)=>
        Number(b.isHabit)-Number(a.isHabit)||a.repeats-b.repeats||
        (a.rankScore+a.similarity*0.15)-(b.rankScore+b.similarity*0.15))[0];
      if(!best){
        causes.push({slot:slot.id,reason:(diagnostics.find(d=>d.slot===slot.id)||{}).reason||"no_viable_candidate"});
        return;
      }
      used.add(slugFor(best.dish));
      if(best.hasFruit)fruitMeals++;
      cuisineTagsForDish(best.dish).forEach(tag=>dayCuisines.set(tag,(dayCuisines.get(tag)||0)+1));
      comidas.push({
        slot_id:slot.id,
        nombre:best.dish.name,
        dishSlug:slugFor(best.dish),
        dishId:best.dish.id,
        ...(cookingLevelForDish(best.dish)?{cookingLevel:cookingLevelForDish(best.dish)}:{}),
        ingredientes:best.ingredients.map(({nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g})=>({
          nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g,
        })),
        kcal:best.macros.kcal,
        proteina_g:best.macros.p,
        carbohidratos_g:best.macros.c,
        grasa_g:best.macros.f,
        residual:best.residual,
        score:Number(best.score.toFixed(4)),
        ...(best.isHabit?{habit:true}:{}),
      });
    });
    if(habits.size){
      const order=new Map(slots.map(slot=>[slot.id,slot.index]));
      comidas.sort((a,b)=>order.get(a.slot_id)-order.get(b.slot_id));
    }
    const totals=roundMacros(comidas.reduce((sum,meal)=>addMacros(sum,{
      kcal:num(meal.kcal),p:num(meal.proteina_g),c:num(meal.carbohidratos_g),f:num(meal.grasa_g),
    }),{kcal:0,p:0,c:0,f:0}));
    const validation=validateDayTotals(totals,dayTarget);
    if(!validation.ok){
      validation.errors.forEach(error=>{
        causes.push({reason:/Proteína/i.test(error)?"protein_insufficient":"kcal_out_of_tolerance",detail:error});
      });
    }
    const omnivoreAnimal=validateOmnivoreAnimalProtein(comidas,prefs,catalog);
    const noSolution=causes.length>0;
    return {
      ok:!noSolution,
      status:noSolution?"no_solution":"ok",
      no_solution:noSolution?causes:null,
      diagnostics,
      totals,
      target:{kcal:num(dayTarget.kcal),p:num(dayTarget.p),c:num(dayTarget.c),f:num(dayTarget.f)},
      residual:{
        kcal:Math.round(num(dayTarget.kcal)-totals.kcal),
        p:Math.round(num(dayTarget.p)-totals.p),
        c:Math.round(num(dayTarget.c)-totals.c),
        f:Math.round(num(dayTarget.f)-totals.f),
      },
      explicacion:noSolution
        ?"Preparamos la opción más viable con tu catálogo actual."
        :`Tu día quedó en ${totals.kcal} kcal con ${totals.p} g de proteína, dentro de tu meta y respetando tus restricciones.`,
      comidas,
      warns:[...(validation.warns||[]),...omnivoreAnimal.warns,...cookingWarns],
      cookingWarns,
      omnivoreAnimalProtein:omnivoreAnimal,
    };
  }

  // ── Motor de reemplazos equivalentes (REQ-83) ────────────────────────────────

  // Devuelve candidatos ordenados por cercanía al target de la comida actual.
  // meal: {slot_id, kcal, proteina_g, carbohidratos_g, grasa_g}
  // candidates: platos del catálogo ya filtrados por slot/dieta
  // mealTarget: {kcal,p,c,f} objetivo del slot
  // catalog: objeto {ingredients, dishes, dishIng}
  function rankReplacementCandidates(meal,candidates,mealTarget,catalog,prefs){
    const currentKcal=num(meal&&meal.kcal)||0;
    const currentP=num(meal&&meal.proteina_g)||0;
    const maps=catalogMaps(catalog);
    const results=[];
    (candidates||[]).slice(0,60).forEach(dish=>{
      const solved=solveDishPortion(dish,mealTarget,{catalog});
      if(!solved.ok)return;
      const m=solved.macros;
      const deltaKcal=m.kcal-currentKcal;
      const proximity=Math.abs(deltaKcal)/Math.max(50,currentKcal);
      results.push({
        dish,
        macros:m,
        ingredients:solved.ingredients,
        score:solved.score+proximity*0.5+preferenceScoreAdjustment(dish,prefs,catalog,maps),
        deltaKcal:Math.round(deltaKcal),
        deltaP:Math.round(m.p-currentP),
        deltaC:Math.round(m.c-(num(meal&&meal.carbohidratos_g)||0)),
        deltaF:Math.round(m.f-(num(meal&&meal.grasa_g)||0)),
      });
    });
    return results.sort((a,b)=>a.score-b.score);
  }

  // Evalúa si un reemplazo necesita rebalancear y qué comidas futuras son candidatas.
  // dayMeals: array de comidas del día [{id, slot, kcal, ...}]
  // dayLog: day_log.state con {meals:{[id]:{done, ovr}}}
  // changedSlotId: slot que cambia
  // deltaKcal: diferencia de kcal del nuevo plato vs. el original (puede ser negativa)
  // Devuelve {rebalanceNeeded, futureMeals:[{id,slot}], warns}
  function solveReplacement(changedSlotId,deltaKcal,dayMeals,dayLog){
    const tol=NUTRITION_TOLERANCES.REPLACEMENT_KCAL_PCT;
    const absRatio=Math.abs(num(deltaKcal))/Math.max(50,num(deltaKcal<0?deltaKcal*-1:1)+50);
    // Rebalanceo si el cambio supera la tolerancia del slot
    const rebalanceNeeded=Math.abs(num(deltaKcal))>50;
    const mealIdx=(dayMeals||[]).findIndex(m=>m.id===changedSlotId);
    const futureMeals=(dayMeals||[]).filter((m,i)=>{
      if(mealIdx>=0&&i<=mealIdx)return false;
      const ms=dayLog&&dayLog.meals&&dayLog.meals[m.id];
      if(ms&&ms.done)return false;
      // No rebalancear si tiene edición manual (ovr sin gen=true)
      if(ms&&ms.ovr&&!ms.ovr.gen&&!ms.ovr.nutritionPlan)return false;
      return true;
    });
    const warns=[];
    if(rebalanceNeeded&&!futureMeals.length){
      warns.push("No hay comidas futuras sin registrar para compensar. El total del día quedará ajustado.");
    }
    return{rebalanceNeeded,futureMeals,warns};
  }

  // Genera los ajustes de rebalanceo para comidas futuras redistribuyendo el delta.
  // futureMeals: array de {id, slot, kcal, dishSlug} — ya filtrado por solveReplacement
  // deltaKcal: kcal a compensar en las comidas futuras (negativo = absorber exceso)
  // dayTarget: {kcal,p,c,f} objetivo del día
  // prefs: preferencias del perfil
  // catalog: catálogo completo
  // Devuelve [{slot_id, slot, adjustKcal, newOvr?}]
  function rebalanceFutureMeals(futureMeals,deltaKcal,dayTarget,prefs,catalog){
    if(!futureMeals||!futureMeals.length)return[];
    const adjustKcal=Math.round(-num(deltaKcal)/futureMeals.length);
    const targets=mealSlotTargets(dayTarget,prefs,null);
    return futureMeals.map(fm=>{
      const slotTarget=targets.find(t=>t.id===fm.id);
      if(!slotTarget)return{slot_id:fm.id,slot:fm.slot,adjustKcal,newOvr:null};
      const adjTarget={
        kcal:Math.max(100,slotTarget.target.kcal+adjustKcal),
        p:Math.max(5,slotTarget.target.p),
        c:Math.max(5,slotTarget.target.c),
        f:Math.max(2,slotTarget.target.f),
      };
      // Si la comida futura tiene dishSlug (prescripción del nutritionPlan), re-solver la porción
      let newOvr=null;
      if(fm.dishSlug&&catalog){
        const dish=(Array.isArray(catalog.dishes)?catalog.dishes:[]).find(d=>slugFor(d)===fm.dishSlug);
        if(dish){
          const solved=solveDishPortion(dish,adjTarget,{catalog});
          if(solved.ok){
            newOvr={
              name:dish.name,dishName:dish.name,gen:true,nutritionPlan:true,
              kcal:solved.macros.kcal,p:solved.macros.p,c:solved.macros.c,f:solved.macros.f,
              ingredientes:solved.ingredients.map(({nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g})=>
                ({nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g})),
            };
          }
        }
      }
      return{slot_id:fm.id,slot:fm.slot,adjustKcal,newOvr};
    });
  }

  // ── Normalización de ingredientes propuestos por el coach (REQ-84) ───────────
  // Busca un ingrediente en el catálogo por slug o por nombre normalizado.
  // Retorna {ingredient, matched}.
  function normalizeCoachIngredient(ingName,ingSlug,maps){
    if(ingSlug){const by=maps.bySlug.get(String(ingSlug).trim().toLowerCase());if(by)return{ingredient:by,matched:true};}
    const key=solverKey(ingName);
    if(key){const by=maps.byName.get(key);if(by)return{ingredient:by,matched:true};}
    return{ingredient:null,matched:false};
  }

  // Recalcula macros de una comida usando el catálogo real (ignora macros declarados por el coach).
  // comida: {ingredientes:[{nombre, gramos, ingredientSlug?}]}
  // Retorna {macros, knownCount, unknownCount, unknownNames, ingredientesResolved}
  function recalcCoachMealMacros(comida,catalog){
    const maps=catalogMaps(catalog);
    const ings=Array.isArray(comida&&comida.ingredientes)?comida.ingredientes:[];
    const acc={kcal:0,p:0,c:0,f:0};
    let knownCount=0,unknownCount=0;
    const unknownNames=[];
    const ingredientesResolved=ings.map(ing=>{
      const ingName=String(ing.nombre||ing.name||"").trim();
      const ingSlug=String(ing.ingredientSlug||ing.slug||"").trim();
      const grams=num(ing.gramos!=null?ing.gramos:ing.grams);
      const{ingredient,matched}=normalizeCoachIngredient(ingName,ingSlug,maps);
      if(matched&&ingredient){
        const m=macrosForIngredient(ingredient,grams);
        addMacros(acc,m);
        knownCount++;
        return{nombre:ingName,gramos:grams,matched:true,ingredientSlug:slugFor(ingredient),...roundMacros(m)};
      }
      unknownCount++;
      unknownNames.push(ingName);
      return{nombre:ingName,gramos:grams,matched:false,needs_catalog_review:true};
    });
    return{macros:roundMacros(acc),knownCount,unknownCount,unknownNames,ingredientesResolved};
  }

  // ── Puerta pura final de normalizacion nutricional (REQ-129 etapa 1) ────────
  // Dormida: aun no cambia runtime ni rechazo visible. Sirve para que canarios y
  // tests ejerzan una unica autoridad determinista antes de conectarla al shell.
  function normalizeFinalizeSlots(ctx,dayTarget,prefs){
    const generatedTargets=mealSlotTargets(dayTarget,prefs,ctx&&ctx.workoutContext);
    const source=Array.isArray(ctx&&ctx.slots)&&ctx.slots.length?ctx.slots:generatedTargets;
    return source.map((slot,index)=>{
      const fallback=generatedTargets[index]||generatedTargets[generatedTargets.length-1]||{};
      const rawId=slot&&((slot.id!=null&&slot.id)||(slot.slot_id!=null&&slot.slot_id)||slot.slotId||slot.slot);
      const id=solverKey(rawId||fallback.id);
      return {
        id:MEAL_SLOT_VOCAB.has(id)?id:(fallback.id||id),
        slot:(slot&&(slot.slot||slot.label||slot.name))||fallback.slot||id,
        target:(slot&&slot.target)||fallback.target||dayTarget,
        index,
      };
    }).filter(slot=>slot.id);
  }

  function proposalMealsFromContext(ctx){
    const proposal=ctx&&ctx.proposal;
    if(Array.isArray(proposal))return proposal;
    if(Array.isArray(proposal&&proposal.comidas))return proposal.comidas;
    if(Array.isArray(ctx&&ctx.comidas))return ctx.comidas;
    return [];
  }

  function lockedMealsFromContext(ctx){
    const source=ctx&&ctx.lockedMeals;
    if(Array.isArray(source))return source;
    if(source&&typeof source==="object"){
      return Object.entries(source).map(([slotId,meal])=>({
        ...(meal&&typeof meal==="object"?meal:{}),
        slot_id:(meal&&meal.slot_id)||slotId,
      }));
    }
    return [];
  }

  function cloneMeal(meal){
    return JSON.parse(JSON.stringify(meal||{}));
  }

  function slotIdForMeal(meal,slotFallback){
    const raw=meal&&(meal.slot_id||meal.slotId||meal.id||meal.slot)||slotFallback;
    const key=solverKey(raw);
    return MEAL_SLOT_VOCAB.has(key)?key:key;
  }

  function mealMacrosForTotals(meal){
    return {
      kcal:num(meal&&meal.kcal),
      p:num(meal&&(meal.proteina_g!=null?meal.proteina_g:meal.p)),
      c:num(meal&&(meal.carbohidratos_g!=null?meal.carbohidratos_g:meal.c)),
      f:num(meal&&(meal.grasa_g!=null?meal.grasa_g:meal.f)),
    };
  }

  function findDishForMeal(meal,catalog){
    const dishes=Array.isArray(catalog&&catalog.dishes)?catalog.dishes:[];
    if(!dishes.length)return null;
    const dishId=meal&&(meal.dishId||meal.dish_id);
    if(dishId!=null){
      const byId=dishes.find(dish=>String(dish.id)===String(dishId));
      if(byId)return byId;
    }
    const slug=String(meal&&(meal.dishSlug||meal.dish_slug||meal.slug)||"").trim();
    if(slug){
      const bySlug=dishes.find(dish=>slugFor(dish)===slug);
      if(bySlug)return bySlug;
    }
    const nameKey=solverKey(meal&&(meal.nombre||meal.name||meal.dishName));
    return nameKey?dishes.find(dish=>solverKey(dish&&dish.name)===nameKey)||null:null;
  }

  function normalizeSolvedMeal(solved,slot){
    return {
      slot_id:slot.id,
      nombre:solved.dish&&solved.dish.name,
      dishSlug:slugFor(solved.dish),
      dishId:solved.dish&&solved.dish.id,
      ingredientes:solved.ingredients.map(({nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g})=>({
        nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g,
      })),
      kcal:solved.macros.kcal,
      proteina_g:solved.macros.p,
      carbohidratos_g:solved.macros.c,
      grasa_g:solved.macros.f,
      residual:solved.residual,
      score:Number((solved.score||0).toFixed(4)),
      source:"catalog_solver",
    };
  }

  function normalizeProposalMeal(meal,slot,prefs,catalog,maps){
    const dish=findDishForMeal(meal,catalog);
    const label=meal&&(meal.nombre||meal.name||meal.dishName)||"comida propuesta";
    if(dish){
      if(!compatibleSlotsForDish(dish).includes(slot.id)){
        return{ok:false,reason:"dish_slot_incompatible",detail:`${dish.name} no corresponde a ${slot.id}.`,meal};
      }
      if(!dishAllowedForSlotMoment(dish,slot.id,prefs)){
        return{ok:false,reason:"dish_slot_weight_incompatible",detail:`${dish.name} es demasiado contundente para ${slot.id}.`,meal};
      }
      if(!dishDietAllowed(dish,prefs,catalog,maps)){
        return{ok:false,reason:"dish_restricted",detail:`${dish.name} no respeta las preferencias/restricciones.`,meal};
      }
      if(!dishAllowedForCookingLevel(dish,prefs&&prefs.cookingLevel)){
        return{ok:false,reason:"dish_cooking_level",detail:`${dish.name} pide más cocina de la que elegiste.`,meal};
      }
    }else{
      if(mealNameBlockedByProfile(meal,prefs)){
        return{ok:false,reason:"dish_blocked_by_user",detail:String(label),meal};
      }
      const heavy=slotMomentTextConflict(label,slot.id,prefs);
      if(heavy){
        return{ok:false,reason:"slot_moment_heuristic",detail:`${label} no corresponde a ${slot.id} (${heavy}).`,meal};
      }
    }

    const ingredients=Array.isArray(meal&&meal.ingredientes)?meal.ingredientes:[];
    if(ingredients.length){
      const text=[label,...ingredients.map(ing=>ing&&ing.nombre||ing&&ing.name)].filter(Boolean).join(" ");
      const conflict=foodTextViolatesTerms(text,solverRestrictionTerms(prefs));
      if(conflict){
        return{ok:false,reason:"restricted_ingredient",detail:conflict,meal};
      }
      const recalculated=recalcCoachMealMacros(meal,catalog);
      if(recalculated.unknownCount>0){
        return{ok:false,reason:"unknown_ingredient",detail:recalculated.unknownNames.join(", "),meal};
      }
      const macros=recalculated.macros;
      return{ok:true,meal:{
        slot_id:slot.id,
        nombre:String(label),
        dishSlug:dish?slugFor(dish):String(meal&&meal.dishSlug||meal&&meal.dish_slug||"").trim(),
        dishId:dish&&dish.id,
        ingredientes:recalculated.ingredientesResolved.map(ing=>({
          nombre:ing.nombre,
          gramos:Math.round(num(ing.gramos)),
          ingredientSlug:ing.ingredientSlug,
          kcal:ing.kcal,
          proteina_g:ing.p,
          carbohidratos_g:ing.c,
          grasa_g:ing.f,
        })),
        kcal:macros.kcal,
        proteina_g:macros.p,
        carbohidratos_g:macros.c,
        grasa_g:macros.f,
        source:"proposal_recalculated",
      }};
    }

    if(dish){
      const solved=solveDishPortion(dish,slot.target,{catalog});
      if(!solved.ok)return{ok:false,reason:solved.no_solution||"dish_without_solution",meal};
      return{ok:true,meal:normalizeSolvedMeal(solved,slot)};
    }

    return{ok:false,reason:"meal_without_catalog_match",detail:String(label),meal};
  }

  function contractCauseKey(error){
    const text=String(error||"").toLowerCase();
    if(text.includes("kcal"))return"kcal_contract";
    if(text.includes("proteina"))return"protein_contract";
    if(text.includes("carbohidratos"))return"carbs_contract";
    if(text.includes("grasa"))return"fat_contract";
    return"contract_miss";
  }

  function dayResidual(target,totals){
    return {
      kcal:Math.round(num(target&&target.kcal)-num(totals&&totals.kcal)),
      p:Math.round(num(target&&target.p)-num(totals&&totals.p)),
      c:Math.round(num(target&&target.c)-num(totals&&totals.c)),
      f:Math.round(num(target&&target.f)-num(totals&&totals.f)),
    };
  }

  // ── Pasada global de cierre macro (REQ-137) ─────────────────────────────────
  // El solver por comida (solveDishPortion) ya deja cada slot cerca de su target,
  // pero los residuos de cada comida se acumulan y el día completo puede quedar
  // fuera de DIET_CONTRACT aunque cada slot individual parezca razonable. Esta
  // pasada trata todas las líneas escalables de las comidas NO bloqueadas como
  // una única bolsa de palancas y hace hill-climbing sobre los macros del día
  // completo (no por comida), respetando siempre lineLimits()/clampStep().
  function ingredientLeverCategory(ingredient){
    const cat=String(ingredient&&ingredient.category||"").toLowerCase();
    const text=solverKey((ingredient&&ingredient.name)+" "+cat);
    if(/legumbre|prote/.test(cat))return"protein";
    if(/grasa/.test(cat)||/aceite|manteca|mantequilla|palta|aguacate|aceituna/.test(text))return"fat";
    if(/cereal|fruta/.test(cat))return"carb";
    const m=macroPer100(ingredient);
    const pKcal=m.p*4,cKcal=m.c*4,fKcal=m.f*9;
    const total=pKcal+cKcal+fKcal;
    if(total<=0)return"neutral";
    if(pKcal/total>=0.35)return"protein";
    if(fKcal/total>=0.45)return"fat";
    if(cKcal/total>=0.45)return"carb";
    return"neutral";
  }

  // REQ-171: comidas propuestas por el coach casi nunca coinciden por nombre con
  // un plato del catálogo. Antes quedaban fuera de la pasada global y el día no
  // convergía a la meta de kcal (el prompt delega el ajuste fino al motor). Sus
  // ingredientes ya resueltos escalan entre 0.5× y 1.75× de lo propuesto, con
  // los mismos topes por categoría que las recetas del catálogo.
  const PROPOSAL_SCALE_MIN=0.5;
  const PROPOSAL_SCALE_MAX=1.75;
  function proposalLineRaw(grams){
    const g=num(grams);
    return {
      scalable:g>=5,
      min_g:Math.max(5,Math.round(g*PROPOSAL_SCALE_MIN)),
      max_g:Math.max(5,Math.round(g*PROPOSAL_SCALE_MAX)),
      step_g:g>=100?10:5,
    };
  }

  // Reconstruye, por cada comida no bloqueada, los límites reales de escalado
  // (min_g/max_g/step_g) buscando el plato de catálogo original; sin plato, usa
  // límites relativos a lo propuesto (REQ-171).
  function collectGlobalLines(comidas,catalog,maps,lockedSlotIds){
    const lines=[];
    (comidas||[]).forEach(meal=>{
      if(!meal||lockedSlotIds.has(meal.slot_id))return;
      const dish=findDishForMeal(meal,catalog);
      const ings=Array.isArray(meal.ingredientes)?meal.ingredientes:[];
      if(!dish){
        if(meal.source!=="proposal_recalculated")return;
        ings.forEach((ing,index)=>{
          const ingredient=ingredientForLine(ing,maps);
          if(!ingredient||macroPer100(ingredient).kcal<0)return;
          const limits=lineLimits({raw:proposalLineRaw(ing.gramos),grams:num(ing.gramos),ingredient});
          if(!limits.scalable)return;
          lines.push({meal,index,ingredient,grams:num(ing.gramos),limits,lever:ingredientLeverCategory(ingredient)});
        });
        return;
      }
      const rawLines=dishLines(dish,catalog,maps);
      const rawBySlug=new Map(rawLines.map(line=>[slugFor(line.ingredient),line]));
      ings.forEach((ing,index)=>{
        const slug=String(ing.ingredientSlug||"").trim();
        const rawLine=rawBySlug.get(slug);
        const ingredient=rawLine&&rawLine.ingredient;
        if(!ingredient||macroPer100(ingredient).kcal<0)return;
        const limits=lineLimits({raw:rawLine.raw,grams:num(ing.gramos),ingredient});
        if(!limits.scalable)return;
        lines.push({meal,index,ingredient,grams:num(ing.gramos),limits,lever:ingredientLeverCategory(ingredient)});
      });
    });
    return lines;
  }

  function rebuildMealFromLineUpdates(meal,updates){
    const ingredientes=meal.ingredientes.map((ing,index)=>{
      const upd=updates.get(index);
      if(!upd)return ing;
      const m=roundMacros(macrosForIngredient(upd.ingredient,upd.grams));
      return {...ing,gramos:Math.round(upd.grams),kcal:m.kcal,proteina_g:m.p,carbohidratos_g:m.c,grasa_g:m.f};
    });
    const macros=roundMacros(ingredientes.reduce((sum,ing)=>addMacros(sum,{
      kcal:num(ing.kcal),p:num(ing.proteina_g),c:num(ing.carbohidratos_g),f:num(ing.grasa_g),
    }),{kcal:0,p:0,c:0,f:0}));
    return {...meal,ingredientes,kcal:macros.kcal,proteina_g:macros.p,carbohidratos_g:macros.c,grasa_g:macros.f,source:meal.source||"global_close_pass"};
  }

  // Objetivo de la pasada global (REQ-166). scoreMacros() pondera kcal ×1.4 y
  // proteína hasta ×1.45 pero carbohidratos y grasa solo ×0.55, así que cerrar
  // el día con ese score sacrifica carbohidratos a cambio de precisión en
  // kcal/proteína — exactamente lo que DIET_CONTRACT reprueba, con tolerancias
  // duras y simétricas. Aquí cada métrica se mide en múltiplos de SU tolerancia
  // de contrato y se eleva al cuadrado: las 4 pesan igual en unidades de
  // contrato, y el error grande domina sobre el chico.
  //
  // Se mantiene continuo a propósito. Un objetivo escalonado (plano dentro de
  // tolerancia, salto al salir) deja al hill-climbing sin gradiente: ningún
  // paso de una línea mejora el score y la búsqueda se clava en el punto de
  // partida. Medido: escalonado 205/378, continuo cuadrático 289/378.
  //
  // scoreMacros() NO cambia: sigue siendo el score por comida de
  // solveDishPortion()/optimizeLines(), que decide qué plato gana cada slot.
  // Esta función solo reparte gramos entre platos ya elegidos.
  function scoreDayAgainstContract(macros,target){
    const t=target||{};
    const term=(actual,goal,metric)=>{
      const g=num(goal);
      if(g<=0)return 0;
      const dev=Math.abs(num(actual)-g)/Math.max(1,num(dietContractTolerance(metric,g)));
      return dev*dev;
    };
    return term(macros.kcal,t.kcal,"kcal")+
      term(macros.p,t.p,"p")+
      term(macros.c,t.c,"c")+
      term(macros.f,t.f,"f");
  }

  // Hill-climbing sobre TODAS las líneas ajustables del día (no por comida),
  // puntuando con scoreDayAgainstContract(totales_del_día, target). fixedTotals
  // acumula lo que no se puede tocar (comidas bloqueadas + ingredientes no
  // escalables).
  function globalClosePass(comidas,target,catalog,maps,lockedSlotIds){
    const lines=collectGlobalLines(comidas,catalog,maps,lockedSlotIds);
    if(!lines.length)return comidas;
    const adjustable=new Set(lines.map(l=>l.meal.slot_id+"|"+l.index));
    const fixedTotals={kcal:0,p:0,c:0,f:0};
    (comidas||[]).forEach(meal=>{
      const ings=Array.isArray(meal.ingredientes)?meal.ingredientes:[];
      ings.forEach((ing,index)=>{
        if(adjustable.has(meal.slot_id+"|"+index))return;
        addMacros(fixedTotals,{kcal:num(ing.kcal),p:num(ing.proteina_g),c:num(ing.carbohidratos_g),f:num(ing.grasa_g)});
      });
    });
    const currentDayMacros=()=>lines.reduce((sum,line)=>addMacros(sum,macrosForIngredient(line.ingredient,line.grams)),{...fixedTotals});
    let bestScore=scoreDayAgainstContract(currentDayMacros(),target);
    for(let iter=0;iter<120;iter++){
      let improved=false;
      for(const line of lines){
        if(!line.limits.scalable)continue;
        let bestGrams=line.grams;
        for(const dir of [1,-1]){
          const next=clampStep(line.grams+dir*line.limits.step,line.limits);
          if(next===line.grams)continue;
          const prevGrams=line.grams;
          line.grams=next;
          const score=scoreDayAgainstContract(currentDayMacros(),target);
          line.grams=prevGrams;
          if(score+0.0001<bestScore){bestScore=score;bestGrams=next;improved=true;}
        }
        line.grams=bestGrams;
      }
      if(!improved)break;
    }
    const byMeal=new Map();
    lines.forEach(line=>{
      if(!byMeal.has(line.meal))byMeal.set(line.meal,new Map());
      byMeal.get(line.meal).set(line.index,{grams:line.grams,ingredient:line.ingredient});
    });
    return comidas.map(meal=>{
      const updates=byMeal.get(meal);
      return updates?rebuildMealFromLineUpdates(meal,updates):meal;
    });
  }

  // Complemento de catálogo (Alcance #3): si tras la pasada global el día sigue
  // fuera de contrato por defecto (falta kcal/proteína/carbohidratos/grasa,
  // nunca por exceso), busca un snack/batido compatible que reduzca el residual
  // sin romper restricciones. Solo se acepta si mejora estrictamente el número
  // de métricas fuera de contrato; nunca reemplaza comidas existentes.
  function attemptContractComplement(comidas,target,totals,contract,prefs,catalog,maps,usedSlugs){
    if(contract.ok)return null;
    const residual=dayResidual(target,totals);
    if(residual.kcal<=0)return null;
    const candidateSlots=new Set([...SNACK_COMPATIBLE_SLOTS,...SHAKE_COMPATIBLE_SLOTS]);
    const dishes=Array.isArray(catalog&&catalog.dishes)?catalog.dishes:[];
    const complementTarget={
      kcal:Math.max(0,residual.kcal),
      p:Math.max(0,residual.p),
      c:Math.max(0,residual.c),
      f:Math.max(0,residual.f),
    };
    let best=null;
    const candidates=dishes.filter(dish=>!usedSlugs.has(slugFor(dish))
      &&compatibleSlotsForDish(dish).some(s=>candidateSlots.has(s))
      &&dishDietAllowed(dish,prefs,catalog,maps)
      &&dishAllowedForCookingLevel(dish,prefs&&prefs.cookingLevel));
    simpleDishes(candidates,prefs,catalog).forEach(dish=>{
      const solved=solveDishPortion(dish,complementTarget,{catalog});
      if(!solved.ok)return;
      const newTotals=roundMacros(addMacros({...totals},solved.macros));
      const newContract=validateDietContractTotals(newTotals,target);
      const improvement=contract.errors.length-newContract.errors.length;
      if(improvement<=0)return;
      if(!best||improvement>best.improvement||(improvement===best.improvement&&solved.score<best.solved.score)){
        best={dish,solved,newTotals,newContract,improvement};
      }
    });
    if(!best)return null;
    return {
      meal:{
        slot_id:"complemento",
        nombre:best.dish.name,
        dishSlug:slugFor(best.dish),
        dishId:best.dish.id,
        ingredientes:best.solved.ingredients.map(({nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g})=>({
          nombre,gramos,ingredientSlug,kcal,proteina_g,carbohidratos_g,grasa_g,
        })),
        kcal:best.solved.macros.kcal,
        proteina_g:best.solved.macros.p,
        carbohidratos_g:best.solved.macros.c,
        grasa_g:best.solved.macros.f,
        source:"contract_complement",
      },
      totals:best.newTotals,
      contract:best.newContract,
    };
  }

  function finalizeNutritionDay(ctx){
    const prefs=ctx&&ctx.prefs||{};
    const dayTarget=ctx&&ctx.dayTarget||ctx&&ctx.target||{kcal:2000,p:150,c:200,f:65};
    const target={kcal:num(dayTarget.kcal),p:num(dayTarget.p),c:num(dayTarget.c),f:num(dayTarget.f)};
    const catalog=ctx&&ctx.catalog||{};
    const maps=catalogMaps(catalog);
    const slots=normalizeFinalizeSlots(ctx,target,prefs);
    const bySlot=new Map();
    const habits=habitSlugMap(ctx&&ctx.habitualBySlot);
    const pausedMap=pausedKeyMap(ctx&&ctx.pausedBySlot),pausedProposals=new Map();
    const lockedSlotIds=new Set();
    const diagnostics=[];
    const causes=[];

    lockedMealsFromContext(ctx).forEach(locked=>{
      const slotId=slotIdForMeal(locked);
      if(!slotId)return;
      const copy=cloneMeal(locked);
      if(!copy.slot_id)copy.slot_id=slotId;
      bySlot.set(slotId,copy);
      lockedSlotIds.add(slotId);
    });

    const slotById=new Map(slots.map(slot=>[slot.id,slot]));
    proposalMealsFromContext(ctx).forEach((meal,index)=>{
      const slotId=slotIdForMeal(meal,slots[index]&&slots[index].id);
      const slot=slotById.get(slotId)||slots[index];
      if(!slot){
        diagnostics.push({reason:"proposal_without_slot",detail:meal&&meal.nombre||meal&&meal.name||""});
        return;
      }
      if(lockedSlotIds.has(slot.id)){
        diagnostics.push({slot:slot.id,reason:"slot_locked",detail:"La comida registrada se conserva sin cambios."});
        return;
      }
      if(bySlot.has(slot.id)){
        diagnostics.push({slot:slot.id,reason:"duplicate_slot",detail:"Ya existe una comida para este slot."});
        return;
      }
      const normalized=normalizeProposalMeal(meal,slot,prefs,catalog,maps);
      // REQ-412: una propuesta en pausa solo queda si no hay otra para la franja.
      if(normalized.ok&&(pausedMap.get(solverKey(slot.id))||new Set()).has(habitKey(normalized.meal))
        &&normalized.meal.dishSlug!==habits.get(slot.id)){
        pausedProposals.set(slot.id,normalized.meal);
        diagnostics.push({slot:slot.id,reason:"suggestion_paused",detail:String(normalized.meal.nombre||"")});
      }else if(normalized.ok){
        bySlot.set(slot.id,normalized.meal);
      }else{
        diagnostics.push({slot:slot.id,reason:normalized.reason,detail:normalized.detail||"",mealName:meal&&meal.nombre||meal&&meal.name||""});
      }
    });

    // REQ-360/429: un hábito cuyo plato ya está registrado en otra franja no se aplica.
    // Si solo estaba propuesto allí, manda la franja donde el usuario lo come y la otra
    // busca otro plato: nunca se repite dentro del día.
    habits.forEach((habitSlug,slotId)=>{
      const elsewhere=[...bySlot.entries()].filter(([id,meal])=>id!==slotId&&meal&&meal.dishSlug===habitSlug).map(([id])=>id);
      if(elsewhere.some(id=>lockedSlotIds.has(id)))habits.delete(slotId);
      else elsewhere.forEach(id=>bySlot.delete(id));
    });
    const fallback=planDeterministicNutritionDay({
      prefs,
      dayTarget:target,
      catalog,
      slots,
      workoutContext:ctx&&ctx.workoutContext,
      date:ctx&&ctx.date,
      varietySeed:ctx&&ctx.varietySeed,
      prevDayUsed:ctx&&ctx.prevDayUsed,
      recentUsed:ctx&&ctx.recentUsed,
      habitualBySlot:habits,
      pausedBySlot:ctx&&ctx.pausedBySlot,
    });
    const fallbackBySlot=new Map((fallback.comidas||[]).map(meal=>[slotIdForMeal(meal),meal]));
    // REQ-360: si el motor pudo servir el plato habitual de una franja (sigue
    // permitido y su porción encaja), gana sobre una propuesta distinta. Las
    // comidas registradas (lockedMeals) nunca se tocan.
    habits.forEach((habitSlug,slotId)=>{
      if(lockedSlotIds.has(slotId)||!bySlot.has(slotId))return;
      const current=bySlot.get(slotId);
      const habitMeal=fallbackBySlot.get(slotId);
      if(current&&current.dishSlug===habitSlug){current.habit=true;return;}
      if(!habitMeal||!habitMeal.habit)return;
      // Nunca dos veces el mismo plato en el día: si otra franja ya lo tiene, se respeta.
      const elsewhere=[...bySlot.entries()].some(([id,meal])=>id!==slotId&&meal&&meal.dishSlug===habitSlug);
      if(elsewhere)return;
      bySlot.set(slotId,{...cloneMeal(habitMeal),source:"habit"});
      diagnostics.push({slot:slotId,reason:"habit_preferred",detail:String(habitMeal.nombre||"")});
    });
    slots.forEach(slot=>{
      if(bySlot.has(slot.id))return;
      const meal=fallbackBySlot.get(slot.id);
      if(!meal&&pausedProposals.has(slot.id)){bySlot.set(slot.id,pausedProposals.get(slot.id));return;}
      if(meal){
        bySlot.set(slot.id,{...cloneMeal(meal),source:"deterministic_fallback"});
      }else{
        const fallbackCause=(fallback.no_solution||[]).find(item=>item&&item.slot===slot.id);
        causes.push({slot:slot.id,reason:(fallbackCause&&fallbackCause.reason)||"slot_without_solution"});
      }
    });

    const usedSlugsBeforeClose=new Set(slots.map(slot=>bySlot.get(slot.id)).filter(Boolean).map(meal=>meal.dishSlug).filter(Boolean));
    let comidas=globalClosePass(slots.map(slot=>bySlot.get(slot.id)).filter(Boolean),target,catalog,maps,lockedSlotIds);
    let totals=roundMacros(comidas.reduce((sum,meal)=>addMacros(sum,mealMacrosForTotals(meal)),{kcal:0,p:0,c:0,f:0}));
    let contract=validateDietContractTotals(totals,target);
    let complement=null;
    if(!contract.ok&&!(ctx&&ctx.noComplement)){
      const attempt=attemptContractComplement(comidas,target,totals,contract,prefs,catalog,maps,usedSlugsBeforeClose);
      if(attempt){
        comidas=[...comidas,attempt.meal];
        totals=attempt.totals;
        contract=attempt.contract;
        complement={dishSlug:attempt.meal.dishSlug,nombre:attempt.meal.nombre};
      }
    }
    const omnivoreAnimal=validateOmnivoreAnimalProtein(comidas,prefs,catalog);
    // REQ-254: el aviso de nivel relajado solo aplica a franjas que quedaron con la opción de respaldo.
    const fallbackSlots=new Set(comidas.filter(meal=>meal&&meal.source==="deterministic_fallback").map(slotIdForMeal));
    const finalCookingWarns=(fallback.cookingWarns||[]).filter(w=>fallbackSlots.has(w.slot_id));
    if(!contract.ok){
      contract.errors.forEach(error=>{
        causes.push({reason:contractCauseKey(error),detail:error});
      });
      if(lockedMealsFromContext(ctx).length){
        causes.push({reason:"locked_meal_contract_miss",detail:"Una comida registrada impide cerrar el contrato del día."});
      }
    }
    const status=causes.length||!contract.ok?"no_solution":"ok";
    return {
      ok:status==="ok",
      status,
      no_solution:status==="no_solution"?causes:null,
      diagnostics,
      totals,
      target,
      residual:dayResidual(target,totals),
      contract,
      complement,
      warns:[...omnivoreAnimal.warns,...finalCookingWarns],
      cookingWarns:finalCookingWarns,
      omnivoreAnimalProtein:omnivoreAnimal,
      comidas,
      fallbackDiagnostics:fallback.diagnostics||[],
      source:"finalizeNutritionDay",
    };
  }

  // ── Lista de compras desde plan semanal estructurado ─────────────────────────
  // days: array de {comidas:[{ingredientes:[{ingredientSlug, nombre, gramos}]}]}
  // Agrupa por ingredientSlug (o slugFor como fallback) y suma gramos.
  function buildShoppingListFromNutritionPlan(days){
    const totals=new Map();
    (days||[]).forEach(day=>{
      const comidas=Array.isArray(day.comidas)?day.comidas:((day.result&&day.result.comidas)||[]);
      comidas.forEach(c=>{
        (c.ingredientes||[]).forEach(ing=>{
          const key=(ing.ingredientSlug||"").trim()||slugFor(ing);
          if(!key)return;
          const prev=totals.get(key)||{slug:key,nombre:ing.nombre||key,category:ing.category||"",gramos:0};
          totals.set(key,{...prev,gramos:prev.gramos+Math.round(Number(ing.gramos||0))});
        });
      });
    });
    return[...totals.values()].sort((a,b)=>b.gramos-a.gramos);
  }

  // ── Puntuación de variedad semanal ───────────────────────────────────────────
  // days: misma estructura que planNutritionWeek devuelve.
  // Devuelve {score:0-1, warnings:[{slot, message, type}]}.
  function scoreWeeklyVariety(days){
    const slotSlugs={},habitSlots=new Set();
    (days||[]).forEach(day=>{
      const comidas=Array.isArray(day.comidas)?day.comidas:((day.result&&day.result.comidas)||[]);
      comidas.forEach(c=>{
        const slot=c.slot_id||c.slot;if(!slot)return;
        if(!slotSlugs[slot])slotSlugs[slot]=[];
        // REQ-360: repetir el plato habitual de la franja es intencional, no falta de variedad.
        if(c.habit){habitSlots.add(slot);slotSlugs[slot].push("");return;}
        slotSlugs[slot].push(c.dishSlug||slugFor(c)||"");
      });
    });
    const warnings=[];
    let totalSlots=0,diverseSlots=0;
    Object.entries(slotSlugs).forEach(([slot,slugs])=>{
      totalSlots++;
      const filled=slugs.filter(Boolean);
      if(!filled.length&&habitSlots.has(slot)){diverseSlots++;return;}
      const unique=new Set(filled).size;
      if(unique>1)diverseSlots++;
      const consecutive=filled.filter((s,i)=>i>0&&s&&s===filled[i-1]).length;
      if(consecutive>0){
        warnings.push({slot,message:"El mismo plato se repite en días consecutivos ("+slot+")",type:"consecutive"});
      } else if(unique===1&&filled.length>1){
        warnings.push({slot,message:"Sin variedad en "+slot+": mismo plato todos los días",type:"no_variety"});
      }
    });
    return{score:totalSlots>0?diverseSlots/totalSlots:1,warnings};
  }

  // ── Planner semanal determinista ─────────────────────────────────────────────
  // ctx: {prefs, dayTarget, catalog, numDays?=7, workoutContext?, varietySeed?}
  // Usa planDeterministicNutritionDay para cada día, pasando prevDayUsed para
  // penalizar (no bloquear) repetición de platos entre días consecutivos.
  function planNutritionWeek(ctx){
    const prefs=ctx&&ctx.prefs||{};
    const dayTarget=ctx&&ctx.dayTarget||ctx&&ctx.target||{kcal:2000,p:150,c:200,f:65};
    const catalog=ctx&&ctx.catalog||{};
    const numDays=Math.min(Math.max(1,Number((ctx&&ctx.numDays)||7)),14);
    const workoutContext=ctx&&ctx.workoutContext||null;
    const days=[];
    let prevDayUsed=new Set();
    const recentUsed=ctx&&ctx.recentUsed instanceof Map?new Map(ctx.recentUsed):new Map();
    const weekSeed=ctx&&ctx.startDate?String(ctx.startDate):"";
    for(let i=0;i<numDays;i++){
      const result=planDeterministicNutritionDay({
        prefs,dayTarget,catalog,workoutContext,prevDayUsed,recentUsed,
        date:weekSeed?weekSeed+"+"+i:"",
        varietySeed:ctx&&ctx.varietySeed,
        habitualBySlot:ctx&&(ctx.habitualByDay?ctx.habitualByDay[i]:ctx.habitualBySlot),
        pausedBySlot:ctx&&ctx.pausedBySlot,
      });
      prevDayUsed=new Set((result.comidas||[]).map(c=>c.dishSlug||"").filter(Boolean));
      prevDayUsed.forEach(slug=>recentUsed.set(slug,(recentUsed.get(slug)||0)+1));
      days.push({
        dayIndex:i,
        comidas:result.comidas||[],
        totals:result.totals,
        target:result.target,
        ok:result.ok,
        warns:result.warns||[],
        no_solution:result.no_solution||null,
      });
    }
    const n=days.length||1;
    const avgKcal=Math.round(days.reduce((s,d)=>s+(d.totals&&d.totals.kcal||0),0)/n);
    const avgProt=Math.round(days.reduce((s,d)=>s+(d.totals&&d.totals.p||0),0)/n);
    const variety=scoreWeeklyVariety(days);
    const shoppingList=buildShoppingListFromNutritionPlan(days);
    return{
      ok:days.every(d=>d.ok),
      days,
      weekSummary:{avgKcal,avgProt,target:dayTarget},
      variety,
      shoppingList,
      warns:variety.warnings,
    };
  }

  // ── Namespace ────────────────────────────────────────────────────────────────
  const FITBUD_NUTRITION_DOMAIN={
    MEAL_SLOT_VOCAB,
    NUTRITION_TOLERANCES,
    DIET_CONTRACT,
    kcalFromMacros,
    macrosFromIngredientMap,
    mealSlotsForCount,
    allergyTermsForProfile,
    foodTextViolatesTerms,
    foodBlockTermsForProfile,
    foodTextConflictForProfile,
    mealPreferenceConflict,
    likedTermsForProfile,
    cuisineTagsForDish,
    preferredCuisineTags,
    preferenceScoreAdjustment,
    dishBlockKey,
    isDishBlockedByProfile,
    validateTargetConsistency,
    validateDayTotals,
    dietContractTolerance,
    validateDietContractTotals,
    validateSlotMacros,
    validateReplacementFeasibility,
    scoreDayAgainstContract,
    mealSlotTargets,
    slotKcalCeiling,
    compatibleSlotsForDish,
    mealWeightForDish,
    dishAllowedForSlotMoment,
    slotMomentTextConflict,
    mealNameBlockedByProfile,
    compatibleDishesForSlot,dishEffort,simpleDishes,
    COOKING_LEVELS,normalizedCookingLevel,cookingLevelForDish,dishAllowedForCookingLevel,nextCookingLevel,
    textHasAnimalProtein,
    mealHasAnimalProtein,
    findDishForMeal,
    requiresOmnivoreAnimalProtein,
    validateOmnivoreAnimalProtein,
    finalizeNutritionDay,
    solveDishPortion,
    planDeterministicNutritionDay,
    rankReplacementCandidates,
    solveReplacement,
    rebalanceFutureMeals,
    recalcCoachMealMacros,
    buildShoppingListFromNutritionPlan,
    scoreWeeklyVariety,
    planNutritionWeek,
    HABIT_RULES,
    dayMeetsMacroGoal,
    analyzeIntakeDays,
    learnHabitualMeals,
    KNOWN_MEALS_DAYS,mealTypeForSlot,knownMealsFromHistory,knownMealMode,serveKnownMeal,knownMealsForDate,
    pausedSuggestions,
    improvementKey,
    improveMealEntry,
    INTAKE_HABIT_RULES,
    applyIntakeChanges,
    applyIntakeAdjustments,
    customHabitMeal,
  };
  root.FITBUD_NUTRITION_DOMAIN=FITBUD_NUTRITION_DOMAIN;
  // Exponer selectos como globals para call-sites de index.html que lo necesiten.
  // No se expone macrosFromIngredientMap como global para no colisionar con
  // la función homónima (macrosFromLines) de index.html que usa ingById().
  root.MEAL_SLOT_VOCAB=MEAL_SLOT_VOCAB;
  root.NUTRITION_TOLERANCES=NUTRITION_TOLERANCES;
  root.DIET_CONTRACT=DIET_CONTRACT;
  root.kcalFromMacros=kcalFromMacros;
  root.allergyTermsForProfile=allergyTermsForProfile;
  root.foodTextViolatesTerms=foodTextViolatesTerms;
  root.validateTargetConsistency=validateTargetConsistency;
  root.validateDayTotals=validateDayTotals;
  root.dietContractTolerance=dietContractTolerance;
  root.validateDietContractTotals=validateDietContractTotals;
  root.validateSlotMacros=validateSlotMacros;
  root.validateReplacementFeasibility=validateReplacementFeasibility;
  root.mealSlotTargets=mealSlotTargets;
  root.slotKcalCeiling=slotKcalCeiling;
  root.compatibleSlotsForDish=compatibleSlotsForDish;
  root.mealWeightForDish=mealWeightForDish;
  root.dishAllowedForSlotMoment=dishAllowedForSlotMoment;
  root.compatibleDishesForSlot=compatibleDishesForSlot;
  root.dishAllowedForCookingLevel=dishAllowedForCookingLevel;
  root.textHasAnimalProtein=textHasAnimalProtein;
  root.mealHasAnimalProtein=mealHasAnimalProtein;
  root.findDishForMeal=findDishForMeal;
  root.requiresOmnivoreAnimalProtein=requiresOmnivoreAnimalProtein;
  root.validateOmnivoreAnimalProtein=validateOmnivoreAnimalProtein;
  root.finalizeNutritionDay=finalizeNutritionDay;
  root.solveDishPortion=solveDishPortion;
  root.planDeterministicNutritionDay=planDeterministicNutritionDay;
})(typeof window!=="undefined"?window:globalThis);
