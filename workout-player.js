(function(root){
  "use strict";

  const VERSION=1;
  const STRENGTH_KINDS=new Set(["Gimnasio","Peso corporal"]);
  const CARDIO_KINDS=new Set(["Caminata","Correr","Running","Bicicleta","Cycling","Indoor cycling","Natación"]);

  function number(value,fallback){
    const parsed=Number(value);
    return Number.isFinite(parsed)?parsed:fallback;
  }
  function clamp(value,min,max){
    return Math.min(max,Math.max(min,number(value,min)));
  }
  function iso(now){
    return new Date(now==null?Date.now():now).toISOString();
  }
  function phaseSettings(week,durationWeeks){
    const current=Math.max(1,Math.round(number(week,1)));
    const duration=number(durationWeeks,10)===4?4:10;
    if(duration===4){
      if(current===1)return {sets:3,rpe:6,rir:3,label:"Base"};
      if(current<=3)return {sets:4,rpe:7,rir:2,label:"Progresión"};
      return {sets:2,rpe:6,rir:3,label:"Consolidación"};
    }
    if(current<=2)return {sets:3,rpe:6,rir:3,label:"Base"};
    if(current<=5)return {sets:4,rpe:7,rir:2,label:"Progresión"};
    if(current===6)return {sets:2,rpe:5,rir:4,label:"Descarga"};
    if(current<=9)return {sets:4,rpe:8,rir:1,label:"Bloque fuerte"};
    return {sets:3,rpe:6,rir:3,label:"Consolidación"};
  }
  function strengthDose(exercise,phase){
    const pattern=String(exercise&&exercise.movement_pattern||"").toLowerCase();
    const slug=String(exercise&&exercise.slug||"");
    let reps="8-12",defaultReps=10,restSeconds=90,tempo="3-1-1",unit="reps";
    if(/back-squat|bench-press|romanian-deadlift|overhead-press/.test(slug)){
      reps="6-10";defaultReps=8;restSeconds=120;
    }else if(pattern==="lunge"){
      reps="8-12 por lado";defaultReps=10;restSeconds=90;
    }else if(pattern==="core"){
      reps="30-45 s";defaultReps=30;restSeconds=60;tempo="Controlado";unit="seg";
    }else if(pattern==="calf"||pattern==="isolation"){
      reps="12-15";defaultReps=12;restSeconds=60;tempo="2-1-2";
    }
    return {
      prescribedSets:phase.sets,
      reps,
      defaultReps,
      restSeconds,
      tempo,
      targetRpe:phase.rpe,
      targetRir:phase.rir,
      unit,
      suggestedLoad:exercise&&exercise.discipline==="bodyweight"
        ? `Peso corporal o asistencia que deje ${phase.rir} repeticiones de sobra`
        : `Carga controlable que deje ${phase.rir} repeticiones de sobra`,
    };
  }
  // REQ-212: calentamiento y vuelta a la calma con movimientos concretos y
  // dosis, elegidos por la zona que trabaja la sesión. Ninguno es de impacto ni
  // invertido, así que sirven también en modo suave (REQ-116).
  const mv=(name,dose,seconds)=>seconds?{name,dose,seconds}:{name,dose};
  const MOVES={
    march:mv("Marcha en el sitio subiendo rodillas","1 min",60),
    armCircles:mv("Círculos de brazos","10 hacia delante y 10 hacia atrás"),
    chestOpen:mv("Abrir y cerrar los brazos a la altura del pecho","12 repeticiones"),
    trunkRotation:mv("Rotación de tronco de pie","8 por lado"),
    wallPushUp:mv("Flexiones contra la pared","10 lentas"),
    catCamel:mv("Gato-camello en cuatro apoyos","8 lentas"),
    hipCircles:mv("Círculos de cadera","8 por lado"),
    legSwing:mv("Balanceo de pierna adelante y atrás, con apoyo","10 por pierna"),
    airSquat:mv("Sentadilla sin peso, lenta","10 repeticiones"),
    gluteBridge:mv("Puente de glúteo","12 repeticiones"),
    ankleCircles:mv("Círculos de tobillo","10 por lado"),
    kneeHug:mv("Rodilla al pecho caminando","8 por pierna"),
    rampSet:mv("Serie ligera del primer ejercicio","8-10 repeticiones, mucho más fácil que las de trabajo"),
    chestStretch:mv("Estiramiento de pecho en el marco de una puerta","30 s por lado",30),
    shoulderCross:mv("Hombro cruzado delante del pecho","30 s por lado",30),
    tricepsStretch:mv("Tríceps por encima de la cabeza","30 s por lado",30),
    childPose:mv("Postura del niño","45 s",45),
    quadStretch:mv("Cuádriceps de pie, con apoyo","30 s por lado",30),
    hamstringStretch:mv("Isquiotibiales sentado, pierna estirada","30 s por lado",30),
    figureFour:mv("Glúteo en figura 4, tumbado boca arriba","30 s por lado",30),
    calfStretch:mv("Gemelos contra la pared","30 s por lado",30),
    breathing:mv("Respiración lenta: inhala 4 s, exhala 6 s","1 min",60),
  };
  const LOWER_PATTERNS=new Set(["squat","hinge","lunge","bridge","calf"]);
  const UPPER_PATTERNS=new Set(["push","pull"]);
  const LOWER_MUSCLES=/cuádriceps|isquio|glúteo|pantorr|gemelo|aductor/i;
  function sessionFocus(exercises){
    let lower=0,upper=0;
    (exercises||[]).forEach(exercise=>{
      const pattern=exercise&&exercise.movement_pattern;
      if(LOWER_PATTERNS.has(pattern))lower++;
      else if(UPPER_PATTERNS.has(pattern))upper++;
      else if(pattern==="isolation")(LOWER_MUSCLES.test((exercise.muscles||[]).join(" "))?lower++:upper++);
    });
    if(lower&&!upper)return "lower";
    if(upper&&!lower)return "upper";
    return "full";
  }
  function strengthMovements(phase,focus){
    const m=MOVES;
    if(phase==="warmup"){
      const base={
        lower:[m.march,m.hipCircles,m.legSwing,m.airSquat,m.gluteBridge],
        upper:[m.armCircles,m.chestOpen,m.trunkRotation,m.wallPushUp,m.catCamel],
        full:[m.march,m.armCircles,m.hipCircles,m.trunkRotation,m.airSquat],
      }[focus];
      return base.concat([m.rampSet]);
    }
    return {
      lower:[m.quadStretch,m.hamstringStretch,m.figureFour,m.calfStretch,m.breathing],
      upper:[m.chestStretch,m.shoulderCross,m.tricepsStretch,m.childPose,m.breathing],
      full:[m.quadStretch,m.hamstringStretch,m.chestStretch,m.childPose,m.breathing],
    }[focus];
  }
  function cardioMovements(phase,sport,easyName,target){
    const m=MOVES,easy=mv(easyName,target);
    if(sport==="swimming")return phase==="warmup"?[m.armCircles,m.trunkRotation,easy]:[easy,m.shoulderCross,m.breathing];
    return phase==="warmup"?[m.ankleCircles,m.legSwing,m.kneeHug,easy]:[easy,m.calfStretch,m.quadStretch,m.breathing];
  }
  function timedStep(id,phase,label,target,intensity,durationSeconds,extra){
    return Object.assign({
      id,
      type:"timed",
      phase,
      label,
      target,
      intensity,
      durationSeconds:Math.max(15,Math.round(number(durationSeconds,60))),
    },extra||{});
  }
  function cardioLabels(sport){
    if(sport==="swimming")return {warmup:"Entrada en calor",cooldown:"Vuelta a la calma",easy:"Nado aeróbico"};
    if(sport==="cycling")return {warmup:"Pedaleo de calentamiento",cooldown:"Pedaleo suave",easy:"Fondo aeróbico"};
    if(sport==="walking")return {warmup:"Caminata suave",cooldown:"Caminata tranquila",easy:"Caminata aeróbica"};
    return {warmup:"Calentamiento",cooldown:"Enfriamiento",easy:"Carrera aeróbica"};
  }
  // REQ-387: bounded indoor blocks, with resistance chosen by perceived effort.
  function indoorCyclingSpecs(sessionId,phaseIndex,sessionMinutes){
    const available=clamp(sessionMinutes,30,60);
    const minutes=sessionId==="facil"?Math.min(45,available):sessionId==="tecnica"?Math.min(45,available):available;
    const steps=[timedStep("warmup","warmup","Pedaleo de calentamiento","5 min a 60-75 rpm","RPE 2-3",300)];
    const mainSeconds=minutes*60-600;
    if(sessionId==="calidad"){
      const rpe=phaseIndex===2?4:phaseIndex===4?6:7;
      for(let i=1;i<=5;i++){
        steps.push(timedStep(`work-${i}`,"main",`Intervalo ${i} de 5`,"2 min a 80-95 rpm",`RPE ${rpe}`,120));
        steps.push(timedStep(`recovery-${i}`,"recovery",`Recuperación ${i}`,"2 min a 60-75 rpm","RPE 2-3",120));
      }
      if(mainSeconds>1200)steps.push(timedStep("steady","main","Pedaleo estable","70-90 rpm, ajusta la resistencia","RPE 3-5",mainSeconds-1200));
    }else if(sessionId==="tecnica"){
      const block=Math.round(mainSeconds/3);
      ["Postura estable a 70-80 rpm","Pedaleo fluido a 80-90 rpm","Control sin balancear el tronco"].forEach((target,i)=>steps.push(timedStep(`technique-${i}`,"main",`Técnica ${i+1}`,target,"RPE 3-5",i===2?mainSeconds-block*2:block)));
    }else{
      steps.push(timedStep("endurance","main",minutes===45?"Clase de 45 min":"Pedaleo fácil","70-90 rpm, resistencia cómoda","RPE 3-5",mainSeconds));
    }
    steps.push(timedStep("cooldown","cooldown","Pedaleo suave","5 min a 60-70 rpm","RPE 1-2",300));
    return steps;
  }
  function cardioSpecs(sport,sessionId,phaseIndex,sessionMinutes){
    if(sport==="indoor_cycling")return indoorCyclingSpecs(sessionId,phaseIndex,sessionMinutes);
    const phase=clamp(phaseIndex,0,4);
    const minutes=clamp(sessionMinutes,30,120);
    const labels=cardioLabels(sport);
    const warmupSeconds=sport==="swimming"?300:(sport==="cycling"?720:600);
    const cooldownSeconds=sport==="swimming"?300:600;
    const warmupTarget=sport==="swimming"?"200-300 m suaves":`${Math.round(warmupSeconds/60)} min suaves`;
    const cooldownTarget=sport==="swimming"?"200 m suaves":`${Math.round(cooldownSeconds/60)} min suaves`;
    const easyVerb=sport==="swimming"?"Nado suave":["cycling","indoor_cycling"].includes(sport)?"Pedaleo suave":sport==="walking"?"Caminata suave":"Trote suave";
    const steps=[timedStep("warmup","warmup",labels.warmup,warmupTarget,"RPE 2-3",warmupSeconds,{movements:cardioMovements("warmup",sport,easyVerb,warmupTarget)})];

    if(sessionId==="calidad"){
      const quality={
        running:[
          {rounds:6,target:"400 m",seconds:150,recovery:90,rpe:7},
          {rounds:5,target:"800 m",seconds:240,recovery:120,rpe:8},
          {rounds:4,target:"15 s progresivos",seconds:15,recovery:45,rpe:6},
          {rounds:4,target:"1 km",seconds:300,recovery:120,rpe:8},
          {rounds:4,target:"200 m ágiles",seconds:45,recovery:60,rpe:6},
        ],
        cycling:[
          {rounds:6,target:"2 min fuertes",seconds:120,recovery:120,rpe:7},
          {rounds:5,target:"4 min fuertes",seconds:240,recovery:180,rpe:8},
          {rounds:4,target:"20 s de cadencia",seconds:20,recovery:60,rpe:5},
          {rounds:4,target:"6 min a umbral controlado",seconds:360,recovery:180,rpe:8},
          {rounds:4,target:"20 s de aceleración",seconds:20,recovery:70,rpe:6},
        ],
        walking:[
          {rounds:6,target:"2 min a paso rápido",seconds:120,recovery:120,rpe:5},
          {rounds:5,target:"3 min a paso vivo",seconds:180,recovery:120,rpe:6},
          {rounds:4,target:"30 s de paso ágil",seconds:30,recovery:90,rpe:5},
          {rounds:4,target:"4 min a paso sostenido",seconds:240,recovery:150,rpe:6},
          {rounds:4,target:"1 min de paso activo",seconds:60,recovery:90,rpe:5},
        ],
        swimming:[
          {rounds:8,target:"50 m",seconds:50,recovery:20,rpe:7},
          {rounds:6,target:"100 m",seconds:100,recovery:30,rpe:8},
          {rounds:6,target:"50 m técnica",seconds:60,recovery:30,rpe:5},
          {rounds:4,target:"200 m",seconds:210,recovery:40,rpe:8},
          {rounds:4,target:"25 m ágiles",seconds:25,recovery:35,rpe:6},
        ],
      };
      const spec=(quality[sport]||quality.running)[phase];
      for(let round=1;round<=spec.rounds;round++){
        steps.push(timedStep(
          `work-${round}`,"main",`Bloque ${round} de ${spec.rounds}`,
          spec.target,`RPE ${spec.rpe}`,spec.seconds,{round,totalRounds:spec.rounds}
        ));
        if(round<spec.rounds)steps.push(timedStep(
          `recovery-${round}`,"recovery",`Recuperación ${round}`,
          `${spec.recovery} s suaves`,"RPE 2-3",spec.recovery,{round,totalRounds:spec.rounds}
        ));
      }
    }else if(sessionId==="tecnica"){
      const targets={
        running:["Movilidad y técnica de carrera","6 progresivos de 15 s","Carrera suave con postura estable"],
        cycling:["Cadencia cómoda","6 bloques de cadencia alta","Pedaleo estable sin balanceo"],
        walking:["Postura alta y brazos relajados","Cambios suaves de ritmo","Paso cómodo y respiración estable"],
        swimming:["Agarre y alineación","Respiración y virajes","Nado suave integrando la técnica"],
      };
      const names=targets[sport]||targets.running;
      const blockSeconds=Math.max(300,Math.round((minutes*60-warmupSeconds-cooldownSeconds)/3));
      names.forEach((target,index)=>steps.push(timedStep(
        `technique-${index+1}`,"main",`Técnica ${index+1}`,target,index===1?"RPE 5-6":"RPE 3-5",blockSeconds
      )));
    }else{
      const mainSeconds=Math.max(1200,minutes*60-warmupSeconds-cooldownSeconds);
      const targets={
        running:["45-55 min a ritmo conversacional","55-70 min; últimos 10 min estables","40-45 min muy suaves","65-80 min sostenibles","40-50 min suaves"],
        cycling:["60-75 min en zona 2","75-105 min en zona 2","50-60 min muy fáciles","90-120 min con 3 bloques tempo","60-75 min fáciles"],
        walking:["30-45 min a paso cómodo","40-55 min a paso conversacional","30-40 min muy suave","45-60 min sostenibles","35-45 min cómodos"],
        swimming:["1200-1600 m suaves","1600-2200 m aeróbicos","1000-1400 m muy suaves","2000-2600 m aeróbicos","1200-1600 m cómodos"],
      };
      steps.push(timedStep("endurance","main",labels.easy,(targets[sport]||targets.running)[phase],"RPE 3-5",mainSeconds));
    }

    steps.push(timedStep("cooldown","cooldown",labels.cooldown,cooldownTarget,"RPE 1-2",cooldownSeconds,{movements:cardioMovements("cooldown",sport,easyVerb,cooldownTarget)}));
    return steps;
  }
  function generatedStrengthSteps(workout,exercises,context){
    const custom=workout.generatedPrescription||{};
    const bySlug=new Map(exercises.map(exercise=>[exercise.slug,exercise]));
    const warmupMinutes=clamp(Math.round(number(custom.durationMinutes||context.sessionMinutes,60)*.12),5,10);
    const cooldownMinutes=clamp(Math.round(number(custom.durationMinutes||context.sessionMinutes,60)*.08),4,8);
    // REQ-177: un plan del coach puede traer su propio calentamiento por día;
    // REQ-212: se muestra como indicación junto a los movimientos concretos.
    const focus=sessionFocus((custom.exercises||[]).map(dose=>bySlug.get(dose.exerciseId)).filter(Boolean));
    const coachWarmup=String(custom.warmup||"").trim();
    const steps=[timedStep(
      "warmup","warmup","Calentamiento",
      coachWarmup||"Movilidad y una serie ligera para preparar las articulaciones","RPE 2-3",warmupMinutes*60,
      {movements:strengthMovements("warmup",focus),coachNote:coachWarmup}
    )];
    (custom.exercises||[]).forEach((dose,index)=>{
      const exercise=bySlug.get(dose.exerciseId)||{};
      steps.push({
        id:`exercise-${index+1}`,
        type:"strength",
        phase:"main",
        label:exercise.name||dose.exerciseId,
        exerciseSlug:dose.exerciseId,
        originalExerciseSlug:dose.exerciseId,
        phaseLabel:"Plan personalizado",
        prescribedSets:clamp(dose.sets,1,5),
        reps:String(dose.reps||"8-12"),
        defaultReps:Math.max(1,Math.round(number(String(dose.reps||"").match(/\d+/)?.[0],10))),
        restSeconds:clamp(dose.restSeconds,20,300),
        // REQ-177: texto del descanso tal como lo escribió el coach ("90–120 s"); el temporizador usa restSeconds.
        restLabel:String(dose.restLabel||"").trim(),
        tempo:String(dose.tempo||"Controlado"),
        targetRpe:clamp(dose.targetRpe,3,9),
        targetRir:clamp(dose.targetRir,0,5),
        unit:/\bseg|segundo|s\b/i.test(String(dose.reps||""))?"seg":"reps",
        suggestedLoad:exercise.discipline==="bodyweight"
          ?`Peso corporal o asistencia que deje ${clamp(dose.targetRir,0,5)} repeticiones de sobra`
          :`Carga controlable para un esfuerzo de ${clamp(dose.targetRpe,3,9)}/10`,
      });
    });
    steps.push(timedStep(
      "cooldown","cooldown","Vuelta a la calma",
      "Estiramientos suaves de las zonas trabajadas y respiración lenta","RPE 1-2",cooldownMinutes*60,
      {movements:strengthMovements("cooldown",focus)}
    ));
    return steps;
  }
  function generatedCardioSteps(workout){
    const blocks=workout.generatedPrescription&&Array.isArray(workout.generatedPrescription.blocks)
      ?workout.generatedPrescription.blocks:[];
    const sport=String(workout.sport||workout.kind||"").toLowerCase();
    const easyVerb=sport==="swimming"?"Nado suave":["cycling","indoor_cycling"].includes(sport)?"Pedaleo suave":sport==="walking"?"Caminata suave":"Trote suave";
    return blocks.map((block,index)=>timedStep(
      `generated-${index+1}`,
      block.phase,
      block.label,
      block.target,
      block.intensity,
      block.durationSeconds,
      block.phase==="warmup"||block.phase==="cooldown"
        ?{movements:cardioMovements(block.phase,sport,easyVerb,String(block.target||"").trim()||"5 min")}
        :undefined
    ));
  }
  function buildPrescription(input){
    const workout=input&&input.workout||{};
    const exercises=Array.isArray(input&&input.exercises)?input.exercises:[];
    const context=input&&input.context||{};
    const kind=String(workout.kind||"");
    if(workout.id==="descanso"||kind==="Descanso"||workout.id==="safety_hold"){
      return {
        version:VERSION,
        workoutId:workout.id||"descanso",
        name:workout.name||"Descanso",
        kind,
        sessionType:"rest",
        objective:"Recuperar para la siguiente sesión",
        estimatedMinutes:0,
        steps:[],
      };
    }
    if(STRENGTH_KINDS.has(kind)){
      if(workout.generatedPrescription&&Array.isArray(workout.generatedPrescription.exercises)&&workout.generatedPrescription.exercises.length>0){
        return {
          version:VERSION,
          workoutId:workout.id,
          name:workout.name,
          kind,
          sessionType:"strength",
          objective:workout.generatedPrescription.objective||"Completar la sesión con técnica estable",
          estimatedMinutes:clamp(workout.generatedPrescription.durationMinutes||context.sessionMinutes,20,180),
          durationLabel:String(workout.generatedPrescription.durationLabel||"").trim(),
          phaseLabel:"Plan personalizado",
          steps:generatedStrengthSteps(workout,exercises,context),
        };
      }
      const phase=phaseSettings(context.week,context.durationWeeks);
      const warmupMinutes=clamp(Math.round(number(context.sessionMinutes,60)*.12),5,10);
      const cooldownMinutes=clamp(Math.round(number(context.sessionMinutes,60)*.08),4,8);
      const focus=sessionFocus(exercises);
      const steps=[timedStep(
        "warmup","warmup","Calentamiento",
        "Movilidad y una serie ligera para preparar las articulaciones","RPE 2-3",warmupMinutes*60,
        {movements:strengthMovements("warmup",focus)}
      )];
      exercises.forEach((exercise,index)=>{
        const dose=strengthDose(exercise,phase);
        steps.push(Object.assign({
          id:`exercise-${index+1}`,
          type:"strength",
          phase:"main",
          label:exercise.name,
          exerciseSlug:exercise.slug,
          originalExerciseSlug:exercise.slug,
          phaseLabel:phase.label,
        },dose));
      });
      steps.push(timedStep(
        "cooldown","cooldown","Vuelta a la calma",
        "Estiramientos suaves de las zonas trabajadas y respiración lenta","RPE 1-2",cooldownMinutes*60,
        {movements:strengthMovements("cooldown",focus)}
      ));
      return {
        version:VERSION,
        workoutId:workout.id,
        name:workout.name,
        kind,
        sessionType:"strength",
        objective:"Completar cada serie con técnica estable y esfuerzo controlado",
        estimatedMinutes:clamp(context.sessionMinutes,30,100),
        phaseLabel:phase.label,
        steps,
      };
    }
    if(CARDIO_KINDS.has(kind)){
      const steps=workout.generatedPrescription&&Array.isArray(workout.generatedPrescription.blocks)
        ?generatedCardioSteps(workout)
        :cardioSpecs(
          workout.sport||String(kind).toLowerCase(),
          workout.id,
          workout.phaseIndex,
          context.sessionMinutes
        );
      const seconds=steps.reduce((sum,step)=>sum+number(step.durationSeconds,0),0);
      return {
        version:VERSION,
        workoutId:workout.id,
        name:workout.name,
        kind,
        sessionType:"cardio",
        objective:workout.generatedPrescription&&workout.generatedPrescription.objective
          ?workout.generatedPrescription.objective
          :workout.id==="calidad"
          ?"Sostener la intensidad indicada sin perder técnica"
          :workout.id==="tecnica"
            ?"Mejorar eficiencia y control antes que velocidad"
            :"Acumular trabajo aeróbico a un ritmo sostenible",
        estimatedMinutes:Math.max(1,Math.round(seconds/60)),
        steps,
      };
    }
    return {
      version:VERSION,
      workoutId:workout.id||"unknown",
      name:workout.name||"Entrenamiento",
      kind,
      sessionType:"rest",
      objective:"Revisar la sesión antes de comenzar",
      estimatedMinutes:0,
      steps:[],
    };
  }
  // REQ-261: dosis del catálogo para un ejercicio elegido por el usuario,
  // según la fase de la semana del plan.
  function exerciseDose(exercise,context){
    return strengthDose(exercise,phaseSettings(context&&context.week,context&&context.durationWeeks));
  }
  // REQ-262: ejercicio que el usuario añade a la sesión en curso, con la
  // dosis de catálogo de la fase actual. No cambia el plan.
  function addedStrengthStep(exercise,context,id){
    return Object.assign({
      id:String(id),
      type:"strength",
      phase:"main",
      label:exercise.name,
      exerciseSlug:exercise.slug,
      originalExerciseSlug:exercise.slug,
      phaseLabel:"Añadido por ti",
      added:true,
      status:"pending",
      sets:[],
    },exerciseDose(exercise,context));
  }
  function emptySet(){
    return {done:false,reps:null,load:"",rpe:null,completedAt:null};
  }
  function normalizeStep(saved,prescribed){
    const step=Object.assign({},prescribed,saved||{});
    if(prescribed.type==="strength"){
      const prior=Array.isArray(saved&&saved.sets)?saved.sets:[];
      // Series añadidas por el usuario además de las prescritas (máx. 10).
      step.extraSets=Math.round(clamp(number(saved&&saved.extraSets,0),0,10));
      step.sets=Array.from({length:prescribed.prescribedSets+step.extraSets},(_,index)=>Object.assign(emptySet(),prior[index]||{}));
      step.exerciseSlug=String(step.exerciseSlug||prescribed.exerciseSlug);
      step.originalExerciseSlug=String(step.originalExerciseSlug||prescribed.originalExerciseSlug||prescribed.exerciseSlug);
      step.variation=step.variation||"standard";
    }
    // REQ-236: calentamiento y vuelta a la calma son opcionales: se ofrecen y
    // solo se hacen si el usuario los elige (optIn); "Ahora no" los deja
    // "declined", que no cuenta como bloque omitido ni impide completar.
    step.optional=prescribed.type==="timed"&&(prescribed.phase==="warmup"||prescribed.phase==="cooldown");
    step.optIn=step.optional&&step.optIn===true;
    // REQ-250: un opcional omitido después de elegirlo tampoco es un bloque
    // que falte: queda "declined" y no deja la sesión como parcial.
    if(step.optional&&step.status==="skipped")step.status="declined";
    step.status=step.status==="done"||step.status==="skipped"||(step.optional&&step.status==="declined")?step.status:"pending";
    return step;
  }
  function normalizeExecution(saved,prescription,now){
    if(!saved||typeof saved!=="object"||saved.workoutId!==prescription.workoutId)return null;
    const execution=Object.assign({},saved,{
      version:VERSION,
      workoutId:prescription.workoutId,
      prescriptionName:prescription.name,
      sessionType:prescription.sessionType,
      objective:prescription.objective,
      estimatedMinutes:prescription.estimatedMinutes,
    });
    const previous=Array.isArray(saved.steps)?saved.steps:[];
    const prescribedIds=new Set(prescription.steps.map(step=>step.id));
    const steps=prescription.steps.map((step,index)=>normalizeStep(previous.find(item=>item&&item.id===step.id)||(previous[index]&&!previous[index].added?previous[index]:null),step));
    // REQ-262: los ejercicios añadidos por el usuario se conservan, antes de
    // la vuelta a la calma.
    const added=previous.filter(item=>item&&item.added===true&&item.type==="strength"&&item.exerciseSlug&&!prescribedIds.has(item.id))
      .map(item=>Object.assign({},item,{prescribedSets:Math.round(clamp(item.prescribedSets,1,10))}))
      .map(item=>normalizeStep(item,item));
    const tail=steps.length&&steps[steps.length-1].phase==="cooldown"?steps.length-1:steps.length;
    execution.steps=steps.slice(0,tail).concat(added,steps.slice(tail));
    execution.status=["in_progress","paused","completed","partial"].includes(saved.status)?saved.status:"in_progress";
    execution.elapsedSeconds=Math.max(0,Math.round(number(saved.elapsedSeconds,0)));
    execution.resumedAt=execution.status==="in_progress"?(saved.resumedAt||iso(now)):null;
    execution.awayAt=execution.status==="in_progress"&&saved.awayAt?saved.awayAt:null;
    execution.currentStep=Math.round(clamp(saved.currentStep,0,Math.max(0,execution.steps.length-1)));
    // REQ-260: si el usuario pasó antes a un ejercicio posterior, se queda en
    // ese mientras siga pendiente; si no, va al primer pendiente.
    const current=execution.steps[execution.currentStep];
    if((execution.status==="in_progress"||execution.status==="paused")&&!(current&&current.status==="pending")){
      const next=execution.steps.findIndex(step=>step.status==="pending");
      execution.currentStep=next>=0?next:Math.max(0,execution.steps.length-1);
    }
    execution.timer=saved.timer&&typeof saved.timer==="object"?Object.assign({},saved.timer):null;
    execution.notes=String(saved.notes||"");
    execution.pain=saved.pain||"";
    execution.difficulty=saved.difficulty||"";
    return execution;
  }
  function createExecution(prescription,now){
    const timestamp=iso(now);
    return normalizeExecution({
      workoutId:prescription.workoutId,
      status:"in_progress",
      startedAt:timestamp,
      updatedAt:timestamp,
      resumedAt:timestamp,
      elapsedSeconds:0,
      currentStep:0,
      steps:[],
      timer:null,
      notes:"",
      pain:"",
      difficulty:"",
    },prescription,now);
  }
  function elapsedSeconds(execution,now){
    if(!execution)return 0;
    let elapsed=Math.max(0,number(execution.elapsedSeconds,0));
    if(execution.status==="in_progress"&&execution.resumedAt){
      elapsed+=Math.max(0,(new Date(now==null?Date.now():now)-new Date(execution.resumedAt))/1000);
    }
    return Math.round(elapsed);
  }
  // REQ-244: la duración corre de inicio a fin, también con la app en segundo
  // plano. Solo una ausencia más larga que AWAY_LIMIT_SECONDS (sesión olvidada)
  // deja la sesión en pausa en el momento en que se salió de la app.
  const AWAY_LIMIT_SECONDS=60*60;
  function returnFromAway(execution,now){
    if(!execution||!execution.awayAt)return "none";
    const awayAt=execution.awayAt;
    execution.awayAt=null;
    if(execution.status!=="in_progress")return "none";
    const gap=(new Date(now==null?Date.now():now)-new Date(awayAt))/1000;
    if(!(gap>AWAY_LIMIT_SECONDS))return "counted";
    execution.elapsedSeconds=elapsedSeconds(execution,awayAt);
    execution.resumedAt=null;
    execution.status="paused";
    if(execution.timer){
      execution.timer.remainingSeconds=timerRemaining(execution.timer,awayAt);
      execution.timer.running=false;
      execution.timer.endsAt=null;
    }
    return "paused";
  }
  function timerRemaining(timer,now){
    if(!timer)return 0;
    if(timer.running&&timer.endsAt){
      return Math.max(0,Math.ceil((new Date(timer.endsAt)-new Date(now==null?Date.now():now))/1000));
    }
    return Math.max(0,Math.round(number(timer.remainingSeconds,0)));
  }
  function progress(execution){
    const all=execution&&Array.isArray(execution.steps)?execution.steps:[];
    const steps=all.filter(step=>step.status!=="declined");
    const completed=steps.filter(step=>step.status==="done").length;
    const skipped=steps.filter(step=>step.status==="skipped").length;
    return {completed,skipped,declined:all.length-steps.length,total:steps.length,remaining:Math.max(0,steps.length-completed-skipped)};
  }
  function strengthTotals(execution){
    const steps=execution&&Array.isArray(execution.steps)?execution.steps:[];
    let completedSets=0,totalSets=0;
    steps.filter(step=>step.type==="strength").forEach(step=>{
      const sets=Array.isArray(step.sets)?step.sets:[];
      // REQ-185: una serie extra sin hacer no es una serie que falte.
      const prescribed=Math.round(number(step.prescribedSets,sets.length));
      sets.forEach((set,index)=>{
        if(set.done)completedSets++;
        if(set.done||index<prescribed)totalSets++;
      });
    });
    return {completedSets,totalSets};
  }
  // REQ-232: lo que el usuario registró la última vez en este ejercicio
  // (series hechas de la sesión más reciente antes de `beforeDs`), para saber
  // con qué carga empezar hoy.
  function lastPerformance(days,exerciseSlug,beforeDs){
    if(!days||!exerciseSlug)return null;
    const dates=Object.keys(days).filter(ds=>!beforeDs||ds<beforeDs).sort().reverse();
    for(const ds of dates){
      const execution=days[ds]&&days[ds].workoutExecution;
      const steps=execution&&Array.isArray(execution.steps)?execution.steps:[];
      const step=steps.find(item=>item&&item.type==="strength"&&item.exerciseSlug===exerciseSlug&&
        Array.isArray(item.sets)&&item.sets.some(set=>set&&set.done));
      if(!step)continue;
      const sets=step.sets.filter(set=>set&&set.done).map(set=>({
        reps:set.reps==null?null:number(set.reps,null),
        load:String(set.load==null?"":set.load).trim(),
        rpe:set.rpe==null?null:number(set.rpe,null),
      }));
      return {date:ds,variation:step.variation||"",unit:step.unit||"reps",sets};
    }
    return null;
  }
  // REQ-409: lo registrado en las últimas sesiones de un ejercicio (la más
  // reciente primero), para sugerir la carga y las repeticiones de hoy.
  function recentPerformances(days,exerciseSlug,beforeDs,limit){
    const out=[];
    if(!days||!exerciseSlug)return out;
    const dates=Object.keys(days).filter(ds=>!beforeDs||ds<beforeDs).sort().reverse();
    for(const ds of dates){
      if(out.length>=(limit||2))break;
      const execution=days[ds]&&days[ds].workoutExecution;
      const steps=execution&&Array.isArray(execution.steps)?execution.steps:[];
      const step=steps.find(item=>item&&item.type==="strength"&&item.exerciseSlug===exerciseSlug&&
        Array.isArray(item.sets)&&item.sets.some(set=>set&&set.done));
      if(!step)continue;
      out.push({date:ds,variation:step.variation||"",unit:step.unit||"reps",sets:step.sets.filter(set=>set&&set.done).map(set=>({
        reps:set.reps==null?null:number(set.reps,null),
        load:String(set.load==null?"":set.load).trim(),
        rpe:set.rpe==null?null:number(set.rpe,null),
      }))});
    }
    return out;
  }
  // Rango de repeticiones de la dosis: "8-12", "8-12 por lado", "30-45 s", "12".
  function repRange(reps){
    const m=String(reps||"").match(/(\d+)\s*(?:[-–]\s*(\d+))?/);
    if(!m)return null;
    const min=Number(m[1]),max=Number(m[2]||m[1]);
    return min>0&&max>=min?{min,max}:null;
  }
  function numericLoad(load){
    const m=String(load||"").trim().match(/^(\d+(?:[.,]\d+)?)\s*(?:kg)?$/i);
    return m?Number(m[1].replace(",",".")):null;
  }
  function formatLoad(kg){
    const r=Math.round(kg*2)/2;
    return String(Number.isInteger(r)?r:r.toFixed(1)).replace(".",",");
  }
  const HEAVY_LOWER=/squat|sentadilla|deadlift|peso-muerto|leg-press|prensa|hip-thrust/;
  // Cuánto subir: 5 kg en sentadilla, peso muerto, prensa y hip thrust; 2 kg en
  // mancuernas; 2,5 kg el resto. Nunca más del 10 % ni, en modo suave, más de 2,5.
  function loadIncrement(kg,exercise,gentle){
    const slug=String(exercise&&exercise.slug||"");
    const equipment=(Array.isArray(exercise&&exercise.equipment)?exercise.equipment:[]).join(" ").toLowerCase();
    let inc=HEAVY_LOWER.test(slug)?5:/mancuern|dumbbell/.test(equipment+" "+slug)?2:2.5;
    if(gentle)inc=Math.min(inc,2.5);
    return Math.max(0.5,Math.min(inc,Math.floor(kg*0.1*2)/2||0.5));
  }
  // REQ-409: primero repeticiones, luego carga. Devuelve null sin historial o
  // cuando la última vez fue otro ejercicio o variante: no se inventa una carga.
  // ctx: {exercise, deload, gentle, daysSince, targetRpe}.
  function progressionSuggestion(history,step,ctx){
    const c=ctx||{};
    const last=Array.isArray(history)?history[0]:null;
    if(!last||!last.sets||!last.sets.length||!step)return null;
    // Otra variante (más fácil o progresión) no sirve de referencia; sin variante = estándar.
    const kindOf=v=>!v||v==="standard"||v==="substitution"?"standard":v;
    if(kindOf(last.variation)!==kindOf(step.variation))return null;
    if((last.unit||"reps")!==(step.unit||"reps"))return null;
    const range=repRange(step.reps);
    if(!range)return null;
    const count=Array.isArray(step.sets)&&step.sets.length?step.sets.length:Math.max(1,number(step.prescribedSets,last.sets.length));
    const lastSet=i=>last.sets[i]||last.sets[last.sets.length-1];
    const reps=last.sets.map(set=>set.reps).filter(v=>v!=null);
    const loads=last.sets.map(set=>numericLoad(set.load));
    const numeric=loads.length&&loads.every(v=>v!=null&&v>0);
    const bodyweight=c.exercise&&c.exercise.discipline==="bodyweight";
    const rpes=last.sets.map(set=>set.rpe).filter(v=>v!=null);
    const maxRpe=rpes.length?Math.max(...rpes):null;
    const target=number(c.targetRpe!=null?c.targetRpe:step.targetRpe,null);
    const below=set=>set.reps!=null&&set.reps<range.min;
    const atTop=reps.length===last.sets.length&&reps.every(v=>v>=range.max);
    const anyBelow=last.sets.some(below)||maxRpe!=null&&maxRpe>=10;
    const sets=(fn)=>Array.from({length:count},(_,i)=>fn(lastSet(i),i));
    const keepLoad=set=>String(set.load||"");
    const days=number(c.daysSince,0);
    if(days>42&&numeric){
      return {kind:"comeback",message:"Volviste tras una pausa: baja un poco y vuelve a completar el rango",
        sets:sets(set=>({reps:range.min,load:formatLoad(numericLoad(set.load)*0.9)}))};
    }
    if(days>21){
      return {kind:"repeat",message:"Repite la carga de la última vez y completa el rango",
        sets:sets(set=>({reps:Math.max(range.min,set.reps==null?range.min:Math.min(set.reps,range.max)),load:keepLoad(set)}))};
    }
    if(c.deload){
      return {kind:"deload",message:"Semana de descarga: misma carga, sin subir",
        sets:sets(set=>({reps:set.reps==null?range.min:Math.min(Math.max(set.reps,range.min),range.max),load:keepLoad(set)}))};
    }
    if(atTop&&!(target!=null&&maxRpe!=null&&maxRpe>target+1)){
      if(c.gentle&&target!=null&&maxRpe!=null&&maxRpe>target){
        return {kind:"repeat",message:"Repite la carga de la última vez y completa el rango",sets:sets(set=>({reps:range.max,load:keepLoad(set)}))};
      }
      if(!numeric||bodyweight){
        return {kind:"reps",message:bodyweight?"Completaste el rango: prueba la progresión del ejercicio":"Completaste el rango: sube un poco la dificultad",
          sets:sets(set=>({reps:range.max,load:keepLoad(set)})),offerProgression:!!bodyweight};
      }
      const base=Math.max(...loads);
      const next=formatLoad(base+loadIncrement(base,c.exercise,c.gentle));
      return {kind:"load",message:`Completaste todas las series: sube a ${next} kg`,sets:sets(()=>({reps:range.min,load:next}))};
    }
    if(anyBelow){
      const previous=Array.isArray(history)?history[1]:null;
      const twice=previous&&previous.sets&&previous.sets.some(below);
      if(twice&&numeric){
        return {kind:"down",message:"Baja un poco y vuelve a completar el rango",
          sets:sets(set=>({reps:range.min,load:formatLoad(numericLoad(set.load)*0.95)}))};
      }
      return {kind:"repeat",message:"Repite la carga de la última vez y completa el rango",
        sets:sets(set=>({reps:range.min,load:keepLoad(set)}))};
    }
    return {kind:"reps",message:"Misma carga, busca una repetición más",
      sets:sets(set=>({reps:Math.min(range.max,(set.reps==null?range.min:set.reps)+1),load:keepLoad(set)}))};
  }
  // REQ-417: el reproductor muestra una serie a la vez: la primera sin hacer.
  function focusSetIndex(step){
    if(!step||step.type!=="strength"||!Array.isArray(step.sets))return -1;
    return step.sets.findIndex(set=>!(set&&set.done));
  }
  // Con qué valores llega la serie: lo que ya tiene (escrito o precargado de la
  // última vez); si no, lo de la serie anterior hecha hoy; si no, las
  // repeticiones objetivo. Así registrar una serie correcta es un toque.
  function setEntryDefaults(step,setIndex){
    const sets=step&&Array.isArray(step.sets)?step.sets:[];
    const set=sets[setIndex]||{};
    let prev=null;
    for(let index=Math.min(setIndex,sets.length)-1;index>=0;index--){
      if(sets[index]&&sets[index].done){prev=sets[index];break;}
    }
    // Una serie hecha con otro ejercicio (antes de sustituirlo) no se arrastra.
    if(prev&&prev.prefillFor&&step.exerciseSlug&&prev.prefillFor!==step.exerciseSlug)prev=null;
    const own=set.reps==null||set.reps===""?null:number(set.reps,null);
    const prevReps=prev&&prev.reps!=null&&prev.reps!==""?number(prev.reps,null):null;
    const reps=own!=null?own:prevReps!=null?prevReps:number(step&&step.defaultReps,null);
    const load=String(set.load==null?"":set.load).trim()||(prev?String(prev.load==null?"":prev.load).trim():"");
    return {reps,load};
  }
  // La serie registrada más reciente de la sesión, para «Editar la serie anterior».
  function lastLoggedSet(execution){
    let best=null;
    (execution&&Array.isArray(execution.steps)?execution.steps:[]).forEach((step,stepIndex)=>{
      if(!step||step.type!=="strength"||!Array.isArray(step.sets))return;
      step.sets.forEach((set,setIndex)=>{
        if(!set||!set.done)return;
        const at=Date.parse(set.completedAt||"")||0;
        if(!best||at>=best.at)best={stepIndex,setIndex,at};
      });
    });
    return best?{stepIndex:best.stepIndex,setIndex:best.setIndex}:null;
  }
  function outcome(execution){
    if(!execution)return "pending";
    if(execution.status==="completed")return "completed";
    if(execution.status==="partial")return "partial";
    if(execution.status==="paused")return "paused";
    return "in_progress";
  }

  root.FITBUD_WORKOUT_PLAYER={
    VERSION,
    buildPrescription,
    sessionFocus,
    exerciseDose,
    addedStrengthStep,
    createExecution,
    normalizeExecution,
    elapsedSeconds,
    AWAY_LIMIT_SECONDS,
    returnFromAway,
    timerRemaining,
    progress,
    strengthTotals,
    lastPerformance,
    recentPerformances,
    progressionSuggestion,
    focusSetIndex,
    setEntryDefaults,
    lastLoggedSet,
    outcome,
  };
})(typeof window!=="undefined"?window:globalThis);
