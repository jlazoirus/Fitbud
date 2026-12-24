import assert from "node:assert/strict";
import "../exercise-catalog.js";
import "../workout-player.js";

const player=globalThis.FITBUD_WORKOUT_PLAYER;
const catalog=globalThis.FITBUD_EXERCISES;

assert.ok(player,"El dominio del reproductor debe estar disponible");
assert.ok(Array.isArray(catalog)&&catalog.length>=40,"El catálogo debe cargar los ejercicios publicados");

const strengthWorkout={
  id:"fullA",
  kind:"Gimnasio",
  name:"Gimnasio · Full body A",
};
const strengthExercises=["back-squat","bench-press","seated-cable-row"].map(slug=>catalog.find(item=>item.slug===slug));
const strength=player.buildPrescription({
  workout:strengthWorkout,
  exercises:strengthExercises,
  context:{week:3,durationWeeks:10,sessionMinutes:60},
});

assert.equal(strength.sessionType,"strength");
assert.equal(strength.steps[0].phase,"warmup");
assert.equal(strength.steps.at(-1).phase,"cooldown");
assert.equal(strength.steps.filter(step=>step.type==="strength").length,3);
assert.ok(strength.steps.filter(step=>step.type==="strength").every(step=>
  step.prescribedSets===4&&step.reps&&step.restSeconds&&step.tempo&&step.targetRpe&&step.targetRir
),"Cada ejercicio de fuerza debe tener dosis completa");

const cardio=player.buildPrescription({
  workout:{id:"calidad",kind:"Running",name:"Running · calidad",sport:"running",phaseIndex:0},
  exercises:[catalog.find(item=>item.slug==="run-intervals")],
  context:{week:1,durationWeeks:10,sessionMinutes:55},
});
assert.equal(cardio.sessionType,"cardio");
assert.equal(cardio.steps[0].phase,"warmup");
assert.equal(cardio.steps.at(-1).phase,"cooldown");
assert.equal(cardio.steps.filter(step=>step.phase==="main").length,6);
assert.ok(cardio.steps.some(step=>step.phase==="recovery"));
assert.ok(cardio.steps.every(step=>step.durationSeconds>0&&step.target&&step.intensity));

const started=Date.parse("2026-06-15T10:00:00.000Z");
const execution=player.createExecution(strength,started);
assert.equal(execution.status,"in_progress");
assert.equal(execution.steps[1].sets.length,4);
assert.equal(player.elapsedSeconds(execution,started+125000),125);

execution.timer={
  running:true,
  endsAt:new Date(started+90000).toISOString(),
  remainingSeconds:90,
};
assert.equal(player.timerRemaining(execution.timer,started+30000),60);

execution.steps[0].status="done";
execution.steps[1].sets[0].done=true;
execution.steps[1].status="done";
assert.deepEqual(player.progress(execution),{completed:2,skipped:0,declined:0,total:5,remaining:3});
assert.deepEqual(player.strengthTotals(execution),{completedSets:1,totalSets:12});
// REQ-185: las series extra solo cuentan si se hicieron.
execution.steps[1].sets.push({done:false},{done:true});
assert.deepEqual(player.strengthTotals(execution),{completedSets:2,totalSets:13});
execution.steps[1].sets.splice(4,2);

const restored=player.normalizeExecution(JSON.parse(JSON.stringify(execution)),strength,started+180000);
assert.equal(restored.steps[1].sets[0].done,true);
assert.equal(restored.workoutId,strengthWorkout.id);

const customWorkout={
  id:"generated-2026-06-16-fullA",
  kind:"Gimnasio",
  name:"Fuerza personalizada",
  generatedPrescription:{
    objective:"Practicar técnica con carga controlada",
    durationMinutes:50,
    exercises:[
      {exerciseId:"back-squat",sets:2,reps:"6-8",restSeconds:150,targetRpe:5,targetRir:4,tempo:"3-1-1"},
      {exerciseId:"bench-press",sets:2,reps:"8",restSeconds:120,targetRpe:6,targetRir:3,tempo:"2-1-1"},
    ],
    blocks:[],
  },
};
const custom=player.buildPrescription({
  workout:customWorkout,
  exercises:["back-squat","bench-press"].map(slug=>catalog.find(item=>item.slug===slug)),
  context:{week:1,durationWeeks:10,sessionMinutes:60},
});
assert.deepEqual(custom.steps.filter(step=>step.type==="strength").map(step=>step.prescribedSets),[2,2]);
assert.equal(custom.steps[1].restSeconds,150);
assert.equal(custom.objective,"Practicar técnica con carga controlada");

console.log("Reproductor validado: fuerza, cardio, plan personalizado, temporizador y recuperación persistente.");

// REQ-212: calentamiento y vuelta a la calma con movimientos concretos según la zona.
{
  const build=slugs=>player.buildPrescription({
    workout:{id:"x",kind:"Gimnasio",name:"x"},
    exercises:slugs.map(slug=>catalog.find(item=>item.slug===slug)),
    context:{week:2,durationWeeks:10,sessionMinutes:60},
  });
  const legs=build(["back-squat","romanian-deadlift","walking-lunge"]);
  const upper=build(["bench-press","seated-cable-row","overhead-press"]);
  for(const session of [legs,upper]){
    const warm=session.steps[0],cool=session.steps.at(-1);
    assert.ok(warm.movements.length>=4&&warm.movements.length<=6,"El calentamiento trae de 4 a 6 movimientos");
    assert.ok(cool.movements.length>=4,"La vuelta a la calma trae movimientos concretos");
    assert.ok([...warm.movements,...cool.movements].every(m=>m.name&&m.dose),"Cada movimiento tiene nombre y dosis");
  }
  const names=step=>step.movements.map(m=>m.name).join("|");
  assert.notEqual(names(legs.steps[0]),names(upper.steps[0]),"Piernas y tren superior calientan distinto");
  assert.match(names(legs.steps[0]),/cadera|Sentadilla/,"Piernas calienta cadera y rodillas");
  assert.match(names(upper.steps[0]),/brazos|pared/,"Tren superior calienta hombros");
  const run=player.buildPrescription({workout:{id:"base",kind:"Correr",name:"r",sport:"running"},exercises:[],context:{sessionMinutes:45}});
  assert.ok(run.steps[0].movements.length>=3&&run.steps.at(-1).movements.length>=3,"El cardio también lista movimientos");
  console.log("REQ-212: calentamiento y vuelta a la calma con movimientos por zona.");
}

// REQ-232: la última vez que se hizo el ejercicio, para elegir la carga de hoy.
{
  const set=(reps,load,rpe,done=true)=>({done,reps,load,rpe,completedAt:null});
  const days={
    "2026-10-06":{workoutExecution:{steps:[{type:"strength",exerciseSlug:"back-squat",unit:"reps",sets:[set(8,"35",7),set(8,"35",7)]}]}},
    "2026-10-13":{workoutExecution:{steps:[
      {type:"timed",label:"Calentamiento"},
      {type:"strength",exerciseSlug:"back-squat",unit:"reps",variation:"progression",sets:[set(8,"40",8),set(7," 42.5 ",9),set(null,"",null,false)]},
    ]}},
    "2026-10-16":{workoutExecution:{steps:[{type:"strength",exerciseSlug:"back-squat",sets:[set(null,"",null,false)]}]}},
    "2026-10-20":{workoutExecution:{steps:[{type:"strength",exerciseSlug:"back-squat",sets:[set(10,"50",8)]}]}},
  };
  const last=player.lastPerformance(days,"back-squat","2026-10-20");
  assert.equal(last.date,"2026-10-13","Toma la sesión anterior más reciente con series hechas, no la de hoy ni una sin series");
  assert.equal(last.variation,"progression");
  assert.deepEqual(last.sets,[{reps:8,load:"40",rpe:8},{reps:7,load:"42.5",rpe:9}],"Solo las series hechas, con la carga tal como se anotó");
  assert.equal(player.lastPerformance(days,"bench-press","2026-10-20"),null,"Sin historial del ejercicio no hay dato");
  assert.equal(player.lastPerformance(days,"back-squat","2026-10-06"),null,"Nada anterior a la primera sesión");
  assert.equal(player.lastPerformance(null,"back-squat","2026-10-20"),null);
  console.log("REQ-232: última carga registrada por ejercicio.");
}

// REQ-236: calentamiento y vuelta a la calma son opcionales; "Ahora no" no cuenta como omitido.
{
  const prescription=player.buildPrescription({
    workout:{id:"fullA",kind:"Gimnasio",name:"Gimnasio · Full body A"},
    exercises:["back-squat","bench-press"].map(slug=>catalog.find(item=>item.slug===slug)),
    context:{week:1,durationWeeks:10,sessionMinutes:60},
  });
  const execution=player.createExecution(prescription,Date.now());
  const [warm,...rest]=execution.steps,cool=rest.at(-1);
  assert.equal(warm.optional,true,"El calentamiento es opcional");
  assert.equal(cool.optional,true,"La vuelta a la calma es opcional");
  assert.ok(execution.steps.filter(step=>step.type==="strength").every(step=>!step.optional),"Los ejercicios no son opcionales");
  assert.equal(warm.optIn,false,"Nadie lo eligió todavía");
  warm.status="declined";
  const again=player.normalizeExecution(execution,prescription,Date.now());
  assert.equal(again.steps[0].status,"declined","'declined' se conserva");
  assert.equal(again.currentStep,1,"Se pasa al primer ejercicio");
  const progress=player.progress(again);
  assert.equal(progress.total,execution.steps.length-1,"Un bloque rechazado no cuenta en el total");
  assert.equal(progress.skipped,0,"Ni como omitido");
  assert.equal(progress.declined,1);
  const forged=player.normalizeExecution({...execution,steps:execution.steps.map((step,i)=>i===1?{...step,status:"declined"}:step)},prescription,Date.now());
  assert.equal(forged.steps[1].status,"pending","Un ejercicio no puede quedar 'declined'");
  console.log("REQ-236: calentamiento y vuelta a la calma opcionales.");
  // REQ-250: elegido y luego omitido, tampoco cuenta como bloque omitido.
  const chosen=player.normalizeExecution({...execution,steps:execution.steps.map((step,i)=>i===0?{...step,optIn:true,status:"skipped"}:i===1?{...step,status:"skipped"}:step)},prescription,Date.now());
  assert.equal(chosen.steps[0].status,"declined","Un opcional omitido queda 'declined'");
  assert.equal(chosen.steps[1].status,"skipped","Un ejercicio omitido sigue siendo omitido");
  assert.equal(player.progress(chosen).skipped,1,"Solo cuenta el ejercicio");
}

{
  // REQ-244: la duración corre de inicio a fin, también en segundo plano;
  // una ausencia de más de una hora deja la sesión en pausa al salir.
  const t0=Date.parse("2026-10-21T18:00:00.000Z");
  const min=60000;
  const short=player.createExecution(strength,t0);
  short.awayAt=new Date(t0+10*min).toISOString();
  assert.equal(player.returnFromAway(short,t0+25*min),"counted");
  assert.equal(short.awayAt,null);
  assert.equal(short.status,"in_progress");
  assert.equal(player.elapsedSeconds(short,t0+30*min),30*60,"Los 15 min fuera de la app cuentan");

  const forgotten=player.createExecution(strength,t0);
  forgotten.awayAt=new Date(t0+20*min).toISOString();
  forgotten.timer={kind:"rest",running:true,endsAt:new Date(t0+21*min).toISOString(),remainingSeconds:90};
  assert.equal(player.returnFromAway(forgotten,t0+5*60*min),"paused");
  assert.equal(forgotten.status,"paused");
  assert.equal(forgotten.resumedAt,null);
  assert.equal(player.elapsedSeconds(forgotten,t0+6*60*min),20*60,"Una sesión olvidada se congela donde se dejó");
  assert.equal(forgotten.timer.running,false);
  assert.equal(forgotten.timer.remainingSeconds,60);

  assert.equal(player.returnFromAway(player.createExecution(strength,t0),t0+min),"none");
  const kept=player.normalizeExecution(JSON.parse(JSON.stringify(short)),strength,t0+31*min);
  assert.equal(kept.awayAt,null);
  const away=player.createExecution(strength,t0);away.awayAt=new Date(t0).toISOString();
  assert.equal(player.normalizeExecution(JSON.parse(JSON.stringify(away)),strength,t0+min).awayAt,away.awayAt,"normalizeExecution conserva awayAt");
  console.log("REQ-244: duración total con la app en segundo plano.");
}

{
  // REQ-260: el usuario puede pasar a un ejercicio posterior; mientras siga
  // pendiente, normalizeExecution no lo devuelve al primero pendiente.
  const execution=player.createExecution(strength,Date.now());
  const indexes=execution.steps.map((step,index)=>step.type==="strength"?index:-1).filter(index=>index>=0);
  assert.ok(indexes.length>=3,"La sesión de prueba tiene al menos 3 ejercicios");
  execution.steps[0].status="declined";
  execution.currentStep=indexes[2];
  const jumped=player.normalizeExecution(JSON.parse(JSON.stringify(execution)),strength,Date.now());
  assert.equal(jumped.currentStep,indexes[2],"Se queda en el ejercicio elegido");
  jumped.steps[indexes[2]].status="done";
  const back=player.normalizeExecution(JSON.parse(JSON.stringify(jumped)),strength,Date.now());
  assert.equal(back.currentStep,indexes[0],"Hecho el elegido, vuelve al primero pendiente");
  console.log("REQ-260: hacer antes un ejercicio posterior y volver al pendiente.");
}

{
  // REQ-262: un ejercicio añadido se conserva al normalizar, va antes de la
  // vuelta a la calma y cuenta para completar la sesión.
  const execution=player.createExecution(strength,Date.now());
  const exercise=catalog.find(item=>item.slug==="biceps-curl");
  const step=player.addedStrengthStep(exercise,{week:3,durationWeeks:10},"added-1");
  assert.equal(step.added,true);
  assert.equal(step.prescribedSets,4,"Dosis de la fase (semana 3 de 10: 4 series)");
  execution.steps.splice(execution.steps.length-1,0,step);
  const again=player.normalizeExecution(JSON.parse(JSON.stringify(execution)),strength,Date.now());
  assert.equal(again.steps.length,strength.steps.length+1,"El añadido se conserva");
  const index=again.steps.findIndex(item=>item.id==="added-1");
  assert.equal(index,again.steps.length-2,"Va antes de la vuelta a la calma");
  assert.equal(again.steps.at(-1).phase,"cooldown");
  assert.equal(again.steps[index].sets.length,4,"Con sus series vacías");
  assert.equal(player.progress(again).total,player.progress(player.createExecution(strength,Date.now())).total+1,"Cuenta como bloque");
  const forged=player.normalizeExecution({...execution,steps:execution.steps.concat([{id:"x",type:"timed",added:true}])},strength,Date.now());
  assert.equal(forged.steps.length,strength.steps.length+1,"Solo se conservan ejercicios de fuerza añadidos");
  console.log("REQ-262: ejercicio añadido a la sesión en curso.");
}

{
  // REQ-417: una serie a la vez. La serie en foco es la primera sin hacer; llega
  // con lo que ya tiene, con lo de la serie anterior de hoy o con el objetivo.
  const execution=player.createExecution(strength,Date.now());
  const index=execution.steps.findIndex(step=>step.type==="strength");
  const step=execution.steps[index];
  assert.equal(player.focusSetIndex(step),0,"Empieza por la primera serie");
  assert.equal(player.focusSetIndex(execution.steps[0]),-1,"Un bloque por tiempo no tiene series");
  assert.deepEqual(player.setEntryDefaults(step,0),{reps:step.defaultReps,load:""},"Sin historial: repeticiones objetivo y sin carga");

  Object.assign(step.sets[0],{done:true,reps:9,load:"42,5",completedAt:"2026-11-26T10:00:00.000Z"});
  assert.equal(player.focusSetIndex(step),1,"Registrada la primera, sigue la segunda");
  assert.deepEqual(player.setEntryDefaults(step,1),{reps:9,load:"42,5"},"La segunda llega con lo de la primera");

  Object.assign(step.sets[2],{reps:6,load:"50"});
  assert.deepEqual(player.setEntryDefaults(step,2),{reps:6,load:"50"},"Lo precargado o escrito en la serie manda");
  Object.assign(step.sets[2],{reps:null,load:""});
  // Tras sustituir el ejercicio, la serie hecha con el anterior no se arrastra.
  step.sets[0].prefillFor="otro-ejercicio";
  assert.deepEqual(player.setEntryDefaults(step,1),{reps:step.defaultReps,load:""},"No hereda carga de otro ejercicio");
  step.sets[0].prefillFor=step.exerciseSlug;
  assert.deepEqual(player.setEntryDefaults(step,1),{reps:9,load:"42,5"});

  // Las series hechas fuera de orden no cambian el foco: es la primera pendiente.
  Object.assign(step.sets[2],{done:true,reps:8,load:"45",completedAt:"2026-11-26T10:04:00.000Z"});
  assert.equal(player.focusSetIndex(step),1);
  assert.deepEqual(player.lastLoggedSet(execution),{stepIndex:index,setIndex:2},"La última registrada es la más reciente");
  Object.assign(step.sets[1],{done:true,reps:8,load:"45",completedAt:"2026-11-26T10:06:00.000Z"});
  assert.deepEqual(player.lastLoggedSet(execution),{stepIndex:index,setIndex:1});

  // Retomar: normalizar una ejecución guardada conserva las series registradas y el foco.
  const resumed=player.normalizeExecution(JSON.parse(JSON.stringify(execution)),strength,Date.now());
  const again=resumed.steps[index];
  assert.deepEqual(again.sets.slice(0,3).map(set=>[set.done,set.reps,set.load]),[[true,9,"42,5"],[true,8,"45"],[true,8,"45"]],"Retomar conserva las series");
  assert.equal(player.focusSetIndex(again),3,"Y sigue en la primera sin hacer");
  assert.equal(player.lastLoggedSet(player.createExecution(strength,Date.now())),null,"Sin series registradas no hay anterior");
  console.log("REQ-417: serie en foco, valores precargados y última serie registrada.");
}

{
  // REQ-409: carga y repeticiones sugeridas para hoy (primero repeticiones, luego carga).
  const step = { type: "strength", exerciseSlug: "bench-press", reps: "8-12", unit: "reps", prescribedSets: 3, targetRpe: 7, variation: "standard" };
  const bench = catalog.find((item) => item.slug === "bench-press");
  const session = (reps, load = "40", extra = {}) => ({ date: "2026-11-20", variation: "standard", unit: "reps", sets: reps.map((r) => ({ reps: r, load, rpe: null, ...extra })) });
  const ctx = { exercise: bench, daysSince: 4 };
  const top = player.progressionSuggestion([session([12, 12, 12])], step, ctx);
  assert.equal(top.kind, "load");
  assert.deepEqual(top.sets.map((s) => [s.reps, s.load]), [[8, "42,5"], [8, "42,5"], [8, "42,5"]], "3×12 con 40 kg en 8-12 → 42,5 kg × 8");
  assert.match(top.message, /Completaste todas las series: sube a 42,5 kg/);
  const inRange = player.progressionSuggestion([session([12, 10, 9])], step, ctx);
  assert.deepEqual(inRange.sets.map((s) => [s.reps, s.load]), [[12, "40"], [11, "40"], [10, "40"]], "dentro del rango: misma carga, una repetición más");
  assert.equal(inRange.message, "Misma carga, busca una repetición más");
  const low = player.progressionSuggestion([session([10, 8, 6])], step, ctx);
  assert.equal(low.kind, "repeat", "una serie bajo el mínimo: repetir");
  assert.deepEqual(low.sets.map((s) => s.load), ["40", "40", "40"]);
  const twice = player.progressionSuggestion([session([10, 8, 6]), session([9, 7, 6])], step, ctx);
  assert.equal(twice.kind, "down");
  assert.deepEqual(twice.sets.map((s) => s.load), ["38", "38", "38"], "dos sesiones bajo el mínimo: −5 %, redondeado a 0,5");
  const hard = player.progressionSuggestion([session([12, 12, 12], "40", { rpe: 9 })], step, ctx);
  assert.notEqual(hard.kind, "load", "al tope pero con esfuerzo 2 puntos sobre el objetivo no sube");
  // Cuánto subir.
  const squat = catalog.find((item) => item.slug === "back-squat");
  assert.equal(player.progressionSuggestion([session([12, 12, 12], "80")], { ...step, exerciseSlug: "back-squat" }, { exercise: squat }).sets[0].load, "85", "pierna pesada: +5 kg");
  assert.equal(player.progressionSuggestion([session([12, 12, 12], "20")], step, ctx).sets[0].load, "22", "nunca más del 10 %");
  assert.equal(player.progressionSuggestion([session([12, 12, 12], "80")], { ...step, exerciseSlug: "back-squat" }, { exercise: squat, gentle: true }).sets[0].load, "82,5", "modo suave: máximo 2,5 kg");
  // Casos.
  assert.equal(player.progressionSuggestion([], step, ctx), null, "sin historial no se inventa una carga");
  const band = player.progressionSuggestion([session([12, 12, 12], "banda verde")], step, ctx);
  assert.deepEqual(band.sets.map((s) => s.load), ["banda verde", "banda verde", "banda verde"], "carga no numérica: solo repeticiones");
  assert.equal(player.progressionSuggestion([session([12, 12, 12])], step, { ...ctx, deload: true }).sets[0].load, "40", "descarga: misma carga");
  assert.equal(player.progressionSuggestion([session([12, 12, 12])], step, { ...ctx, daysSince: 30 }).kind, "repeat", "más de 21 días: repetir");
  assert.equal(player.progressionSuggestion([session([12, 12, 12])], step, { ...ctx, daysSince: 50 }).sets[0].load, "36", "más de 42 días: −10 %");
  assert.equal(player.progressionSuggestion([{ ...session([12, 12, 12]), variation: "progression" }], step, ctx), null, "otra variante no cuenta");
  const pushup = catalog.find((item) => item.discipline === "bodyweight");
  const bw = player.progressionSuggestion([session([12, 12, 12], "")], { ...step, exerciseSlug: pushup.slug }, { exercise: pushup });
  assert.equal(bw.offerProgression, true, "peso corporal al tope: ofrecer la progresión");
  assert.ok(![top, inRange, low, twice, band, bw].some((s) => /RPE|RIR/.test(s.message)), "sin RPE ni RIR en los textos");
  assert.equal(player.recentPerformances({ "2026-11-20": { workoutExecution: { steps: [{ type: "strength", exerciseSlug: "bench-press", sets: [{ done: true, reps: 10, load: "40" }] }] } } }, "bench-press", "2026-11-26").length, 1);
  console.log("REQ-409: carga y repeticiones sugeridas para hoy.");
}
