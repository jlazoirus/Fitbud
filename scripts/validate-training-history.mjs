// REQ-414: qué propone la rutina según lo hecho en las últimas 4 semanas.
import assert from "node:assert/strict";
import "../js/training-routine.js";
const {analyzeTrainingHistory:analyze,improvementKey}=globalThis.FITBUD_TRAINING_ROUTINE;
const ex=(from,extra={})=>({from,to:from,skipped:false,complete:true,...extra});
const day=(week,weekday,extra={})=>({week,weekday,planned:true,outcome:"completed",seconds:3000,minutes:50,exercises:[ex("back-squat"),ex("bench-press")],...extra});
const missed=(week,weekday)=>day(week,weekday,{outcome:"pending",exercises:[]});
const plan={minDays:3};
const types=(days,ctx=plan)=>analyze(days,ctx).map(change=>change.type);
const weeks=(count,build)=>Array.from({length:count},(_,week)=>[1,3,5].map((weekday,i)=>build(week,weekday,i))).flat();
const some=(week,weekday)=>weekday===5&&week===2?missed(week,weekday):day(week,weekday); // sin mejora: falta una sesión

// Sin historial suficiente no se propone nada.
assert.deepEqual(analyze([],plan),[]);
assert.deepEqual(analyze(weeks(1,(w,d)=>day(w,d,{outcome:"partial"})),plan),[]);
assert.deepEqual(types(weeks(3,some)),[]);

// Sustitución repetida: 2 de 3 sesiones; 1 de 3 no basta, ni 2 de 5.
const squat=(times,total)=>weeks(3,some).filter(d=>d.outcome!=="pending").slice(0,total).map((d,i)=>({...d,exercises:[ex("back-squat",i<times?{to:"leg-press"}:{}),ex("bench-press")]}));
const two=d=>[...d,missed(1,6)].map((item,i)=>({...item,week:i%2}));
assert.deepEqual(analyze(two(squat(2,3)),plan).filter(c=>c.type==="swap"),[{type:"swap",from:"back-squat",to:"leg-press",count:2,total:3}]);
assert.equal(types(two(squat(1,3))).includes("swap"),false);
assert.equal(types(two(squat(2,5))).includes("swap"),false);

// Ejercicio omitido.
const skipped=weeks(2,(w,d)=>day(w,d,{exercises:[ex("back-squat"),ex("split-squat",{skipped:d!==5,complete:d===5})]}));
assert.deepEqual(analyze(skipped,plan),[{type:"skip",from:"split-squat",count:4,total:6}]);
assert.deepEqual(analyze(skipped,{...plan,skip:["skip:split-squat"]}),[]);

// 3 de 5 días dos semanas seguidas: rutina de 3 con los días que sí entrena.
const five=(rows)=>rows.flatMap((trained,week)=>[1,2,3,4,5].map(d=>trained.includes(d)?day(week,d):missed(week,d)));
assert.deepEqual(analyze(five([[1,3,5],[1,3,5]]),plan),[{type:"days",days:5,to:3,keep:[1,3,5],trained:3}]);
assert.deepEqual(types(five([[1,3,5],[1,2,3,5]]),plan),[]);            // una sola semana baja
assert.deepEqual(analyze(five([[1],[1,3]]),plan)[0].to,3);                // nunca menos del mínimo
assert.equal(types(weeks(2,(w,d)=>d===1?day(w,d):missed(w,d))).includes("days"),false); // ya está en el mínimo

// Parciales o 20 % más largas en la mitad de las sesiones.
assert.deepEqual(types(weeks(2,(w,d,i)=>day(w,d,i<2?{outcome:"partial"}:{}))),["shorten"]);
assert.deepEqual(types(weeks(2,(w,d,i)=>day(w,d,i<2?{seconds:3700}:{}))),["shorten"]);
assert.deepEqual(types(weeks(2,(w,d,i)=>day(w,d,i<2?{seconds:3500}:{}))),[]);
assert.deepEqual(types(weeks(2,(w,d,i)=>day(w,d,i<1?{outcome:"partial"}:{}))),[]);

// Tres semanas completas: sumar; nunca en modo suave, con series pendientes o junto a un recorte.
const full=weeks(3,day);
assert.deepEqual(types(full),["add"]);
assert.deepEqual(types(full,{...plan,gentle:true}),[]);
assert.deepEqual(types(weeks(2,day)),[]);
assert.deepEqual(types(full.map((d,i)=>i?d:{...d,exercises:[ex("back-squat",{complete:false})]})),[]);
const mixed=types(weeks(3,(w,d,i)=>day(w,d,i<2?{seconds:4000}:{})));
assert.equal(mixed.includes("shorten")&&!mixed.includes("add"),true);
assert.equal(improvementKey({type:"swap",from:"back-squat"}),"swap:back-squat");
assert.equal(improvementKey({type:"days"}),"days");
console.log("REQ-414 historial de entreno: OK");
