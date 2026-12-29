// REQ-431: conversación inicial sobre qué suele comer la persona. Reglas puras y
// portables: sin DOM, sin red y sin persistencia. La app pone la ventana y guarda.
(function(root){
  "use strict";
  const VERSION=1,MAX_MEALS=5,MAX_NAME=80;
  const clean=value=>String(value==null?"":value).replace(/\s+/g," ").trim();
  const plain=value=>clean(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const cap=value=>value?value[0].toUpperCase()+value.slice(1):"";
  const list=items=>items.length<2?items.join(""):items.slice(0,-1).join(", ")+" y "+items[items.length-1];
  const lower=value=>value?value[0].toLowerCase()+value.slice(1):"";

  const TOPICS={
    desayuno:{label:"Desayuno",ask:"¿Qué sueles desayunar? Escríbelo como se lo dirías a un amigo.",again:"¿Qué desayunaste ayer, por ejemplo?",
      none:"No desayuno",chips:["Avena con plátano","Pan con huevo","Yogur con fruta","Pan con palta"]},
    almuerzo:{label:"Almuerzo",ask:"¿Y en el almuerzo, qué platos se repiten en tu semana?",again:"¿Qué almorzaste ayer?",
      none:"No almuerzo",chips:["Arroz con pollo","Lentejas con arroz","Pasta con atún","Pescado con ensalada","Tofu con arroz"]},
    cena:{label:"Cena",ask:"¿Qué cenas en un día normal?",again:"¿Qué cenaste anoche?",
      none:"No ceno",chips:["Lo mismo que en el almuerzo","Pollo con ensalada","Tortilla de verduras","Pan con queso","Garbanzos con verduras"]},
    snack:{label:"Snacks",ask:"¿Comes algo entre comidas?",again:"¿Una fruta, un yogur, frutos secos?",
      none:"Nada entre comidas",chips:["Fruta","Yogur con fruta","Frutos secos"]},
    avoid:{label:"No me sugieras",ask:"Última: ¿qué no te gusta o prefieres que no te sugiera?",again:"",
      none:"Como de todo",chips:["Pescado","Brócoli","Hígado"]},
  };

  function start(types){
    const topics=["desayuno","almuerzo","cena","snack"].filter(type=>(types||[]).includes(type));
    return {version:VERSION,topics:[...topics,"avoid"],at:0,asked:false,meals:{},avoid:[]};
  }
  const topicOf=state=>state.topics[state.at]||null;
  // Pregunta vigente: {topic, text, chips, none} o null al terminar. `allow(nombre, tipo)`
  // quita de los ejemplos lo que el perfil no permite.
  function question(state,allow){
    const topic=topicOf(state);if(!topic)return null;
    const info=TOPICS[topic],same=/^Lo mismo/;
    const chips=info.chips.filter(name=>same.test(name)?(state.meals.almuerzo||[]).length>0:topic==="avoid"||!allow||allow(name,topic));
    return {topic,text:state.asked?info.again:info.ask,chips:chips.slice(0,4),none:info.none};
  }

  const NONE=/^(no|nada|ninguna?|nunca|casi nunca|ninguno|no (lo )?(desayuno|almuerzo|ceno|como|pico|suelo)\b.*|nada entre comidas|como de todo|de todo|me gusta todo|todo me gusta|no hay nada)$/;
  const VAGUE=/^(no se|ni idea|depende|varia|variado|de todo( un poco)?|lo que (haya|sea|encuentre|toque)|cualquier cosa|un poco de todo|no me acuerdo|nada fijo|siempre distinto)\b/;
  const LEAD=/^((pues|bueno|normalmente|generalmente|usualmente|casi siempre|siempre|a veces|otras veces|otros dias|tambien|suelo|sueles?|comer|desayunar|almorzar|cenar|tomar|desayuno|almuerzo|ceno|como|tomo|me gustan?|me encantan?|preparo|hago|unos|unas|una|un|el|la|los|las|y|o)\s+)+/;
  const AVOID_LEAD=/^((no|me|gustan?|como|comer|soporto|puedo|quiero|odio|ni|tampoco|nada|de|con|el|la|los|las|y|o|prefiero|evito|que)\s+)+/;

  // Quita la introducción («normalmente desayuno…») conservando tildes y mayúsculas.
  function strip(text,lead){
    const raw=clean(text).replace(/[.!¡¿?]+$/g,""),match=plain(raw).match(lead);
    const same=plain(raw).length===raw.length;
    return clean(match&&same?raw.slice(match[0].length):raw).replace(/[\s,]+(y|o|e|con)$/i,"");
  }
  // «avena con plátano, pan con huevo o yogur» → tres comidas. Una enumeración sin «con»
  // ni «o» («arroz, pollo y ensalada») es un solo plato.
  function splitMeals(text){
    const raw=clean(String(text==null?"":text).replace(/\n+/g,"; "));
    const alternatives=/\s(o|u)\s|;|\s(a veces|otras veces|otros d[ií]as)\s|\.\s/i;
    const commas=raw.includes(",")&&(alternatives.test(raw)||raw.split(",").filter(part=>/\scon\s/i.test(part)).length>0&&!/,[^,]*\sy\s[^,]*$/i.test(raw.split(/\scon\s/i).slice(-1)[0]));
    let parts=raw.split(/\s(?:o|u)\s|;|\.\s|\s(?=(?:a veces|otras veces|otros d[ií]as)\s)/i);
    if(commas)parts=parts.flatMap(part=>part.split(","));
    const seen=new Set();
    return parts.map(part=>strip(part,LEAD)).filter(part=>{
      const key=plain(part);
      if(key.length<3||VAGUE.test(key)||seen.has(key))return false;
      seen.add(key);return true;
    }).map(part=>cap(part.slice(0,MAX_NAME))).slice(0,MAX_MEALS);
  }
  function splitAvoid(text){
    const seen=new Set();
    return String(text==null?"":text).split(/[,;.\n]|\s(?:y|o|ni)\s/i).map(part=>strip(part,AVOID_LEAD)).filter(part=>{
      const key=plain(part);if(key.length<3||NONE.test(key)||seen.has(key))return false;seen.add(key);return true;
    }).map(part=>lower(part.slice(0,40))).slice(0,10);
  }

  // Avanza la conversación. Devuelve {state, reply}. `blocked(nombre)` avisa de lo que una
  // restricción del perfil mantendrá fuera del menú.
  function answer(state,text,blocked){
    const topic=topicOf(state),said=plain(text).replace(/[.!¡¿?]+$/g,"");
    if(!topic||!said)return {state,reply:""};
    const next={...state,meals:{...state.meals},avoid:[...state.avoid]};
    const advance=reply=>({state:{...next,at:state.at+1,asked:false},reply});
    if(topic==="avoid"){
      const items=NONE.test(said)||VAGUE.test(said)?[]:splitAvoid(text);
      next.avoid=items;
      return advance(items.length?`Hecho, no te sugeriré ${list(items)}.`:"Perfecto, más opciones para ti.");
    }
    if(topic==="cena"&&/^(lo mismo|igual)\b/.test(said)&&(state.meals.almuerzo||[]).length){
      next.meals.cena=[...state.meals.almuerzo];
      return advance("Genial, tus almuerzos también valen para la cena.");
    }
    if(NONE.test(said)&&!/de todo|gusta/.test(said))return advance(topic==="snack"?"Entendido, sin nada entre comidas.":"Entendido, lo tendré en cuenta.");
    const meals=VAGUE.test(said)||NONE.test(said)?[]:splitMeals(text);
    if(!meals.length){
      if(!state.asked)return {state:{...next,asked:true},reply:"Te entiendo, cambia según el día."};
      return advance("No pasa nada, lo iré viendo con lo que registres.");
    }
    next.meals[topic]=meals;
    const out=blocked?meals.filter(name=>blocked(name)):[];
    return advance(`Anotado: ${list(meals.map(lower))}.${out.length?` ${cap(list(out.map(lower)))} no saldrá en tu menú por lo que indicaste en tu perfil.`:""}`);
  }

  // ── De palabras a alimentos con gramos ─────────────────────────────────────
  // [expresión, ingrediente del catálogo, gramos de una ración]. Va primero lo más
  // específico. El motor ajusta los gramos a la meta de cada comida.
  const FOODS=[
    ["mantequilla de mani|crema de mani","Mantequilla de maní",20],["leche de (?:almendras?|soya|avena|coco)|leche vegetal|bebida vegetal","Leche vegetal",200],
    ["frutos secos","Almendras",25],["frutos rojos|berries","Frutos rojos",100],["queso cottage|cottage","Queso cottage",120],
    ["pan integral|tostadas? integral(?:es)?","Pan integral",70],["pan pita|pita","Pan pita integral",60],["pan|panes|tostadas?|sandwich(?:es)?|sanguches?|sanduches?|bocadillos?","Pan de molde",70],
    ["huevos? de codorniz","Huevo de codorniz",60],["tortillas? de (?:maiz|trigo)","Tortilla de maíz",60],["huevos?|tortilla|omelette?|tortilla francesa","Huevo entero",110],
    ["jamon","Jamon de pavo",50],["pavo|pavita","Pechuga de pavo",130],["pollo|pechuga","Pechuga de pollo",140],["carne|res|bistec|bistek|ternera|filete","Carne de res magra",130],
    ["cerdo|chancho","Lomo de cerdo magro",130],["atun","Atún en agua",120],["salmon","Salmón",140],["trucha","Trucha",150],["pescado|merluza","Merluza",160],["camarones|langostinos|gambas","Camarones",130],
    ["tofu","Tofu firme",150],["lentejas?|lentejitas","Lentejas cocidas",200],["garbanzos","Garbanzos cocidos",180],["frijoles|frejoles|menestras?","Frijoles canarios cocidos",180],["hummus","Hummus",50],
    ["arroz integral","Arroz integral cocido",170],["arroz","Arroz cocido",170],["quinua|quinoa","Quinua cocida",170],["pasta|fideos|tallarines|espaguetis?|spaghetti|macarrones","Pasta integral seca",80],
    ["papas?|patatas?|pure","Papa",220],["camotes?|batata","Camote cocido",200],["yuca","Yuca cocida",180],["choclo|maiz","Maiz choclo",100],
    ["avena","Avena",55],["cereal(?:es)?","Cereal integral sin azucar",45],["granola","Granola sin azúcar",40],["galletas de arroz","Galletas de arroz",30],
    ["yogur griego|yogurt griego|yogur|yogurt|yogures","Yogur griego natural 0%",200],["leche","Leche descremada",200],["queso fresco|quesillo|queso","Queso fresco",50],
    ["ensaladas?|verduras?|vegetales|verduritas","Verduras mixtas",180],["brocoli","Brócoli",150],["espinacas?","Espinaca",80],["tomates?","Tomate",100],["lechuga","Lechuga",60],["zanahorias?","Zanahoria",80],["pepinos?","Pepino",100],["cebollas?","Cebolla",40],["champinones|hongos|setas","Champiñones",100],
    ["palta|aguacate|guacamole","Palta",60],["platanos?|bananas?","Plátano",110],["manzanas?","Fruta pequeña (manzana)",160],["fresas?","Fresa",150],["mango","Mango",150],["papaya","Papaya",200],["naranjas?|mandarinas?","Naranja",180],["peras?","Pera",170],["pina","Pina",150],["sandia","Sandía",250],["melon","Melón",250],["frutas?","Fruta pequeña (manzana)",160],
    ["almendras?","Almendras",25],["nueces","Nueces",25],["mani|cacahuetes?","Maní",25],["miel","Miel",12],["mermelada","Mermelada",20],["chia","Chía",10],
    ["batido de proteinas?|shake de proteinas?|proteina en polvo|proteinas?|whey","Proteína en polvo",30],["aceite(?: de oliva)?","Aceite de oliva",8],
  ];
  // Platos conocidos que se dicen por su nombre y no por sus alimentos.
  const DISHES=[
    ["arroz con leche|leche de tigre",null],
    ["lomo saltado","carne papa cebolla tomate arroz"],["pollo saltado","pollo papa cebolla tomate arroz"],["arroz chaufa|chaufa","arroz pollo huevo verduras"],
    ["pollo a la brasa","pollo papa ensalada"],["tallarines rojos|fideos rojos","pasta pollo tomate"],["(?:pasta|tallarines|espaguetis?|fideos) (?:a la |con )?bolonesa","pasta carne tomate"],
    ["ceviche|cebiche","pescado camote choclo cebolla"],["sopa de pollo|caldo de pollo|dieta de pollo","pollo papa zanahoria"],["sopa de verduras|crema de verduras","verduras papa"],
    ["ensalada cesar","pollo lechuga queso pan"],["tortilla de (?:patatas?|papas?)|tortilla espanola","huevo papa cebolla"],["hamburguesas?","pan carne lechuga tomate"],
    ["ensalada de frutas?|macedonia","fruta platano"],["panqueques?|tortitas","avena huevo platano"],
  ];
  const FILLER=/\b(a la plancha|al horno|al vapor|a la parrilla|a la sarten|en agua|sin azucar|de casa|casero|casera|caseros|caseras|integral|integrales|fresco|fresca|light|descremada|desnatada|natural|cocido|cocida|cocidos|cocidas|hervido|hervidos|sancochado|sancochados|sancochada|revueltos?|fritos?|duros?|guisadas?|guisados?|salteadas?|salteados?|verde|verdes|blanco|picada|picado|un poco|poco|taza|tazas|plato|platos|vaso|porcion|cafe|te|infusion|agua|limonada|mate|con|y|e|de|del|la|las|el|los|al|a|en|mas|algo|un|una|unos|unas|sin|dos|tres|\d+)\b/g;

  // Líneas {nombre, gramos, base} de una comida descrita con palabras, o null si algo de lo
  // que dijo no se reconoce: es mejor no inventar sus valores.
  function linesForMeal(name,catalog){
    const byName=new Map((catalog&&catalog.ingredients||[]).map(item=>[plain(item.name),item]));
    let rest=" "+plain(name).replace(/[^a-z0-9ñ ]+/g," ")+" ";
    for(const [pattern,replacement] of DISHES){
      const re=new RegExp(`\\s(?:${pattern})(?=\\s)`);
      if(!re.test(rest))continue;
      if(!replacement)return null;
      rest=rest.replace(re," "+replacement+" ");
    }
    const lines=[];
    for(const [pattern,ingredient,grams] of FOODS){
      const re=new RegExp(`\\s(?:${pattern})(?=\\s)`);
      if(!re.test(rest))continue;
      while(re.test(rest))rest=rest.replace(re," ");
      const item=byName.get(plain(ingredient));
      if(!item)return null;
      if(!lines.some(line=>line.nombre===item.name))lines.push({nombre:item.name,gramos:grams,base:{kcal:+item.kcal||0,p:+item.protein_g||0,c:+item.carbs_g||0,f:+item.fat_g||0}});
    }
    rest=clean(rest.replace(FILLER," "));
    return lines.length&&!rest?lines:null;
  }

  // Comidas declaradas como un día de historial: el dominio las trata igual que lo
  // registrado. Las que no se reconocen quedan fuera hasta que se registren.
  function historyRow(usual,catalog,date,logged){
    const known=logged||new Set(),meals=[];
    Object.entries(usual||{}).forEach(([type,names])=>(Array.isArray(names)?names:[]).forEach(name=>{
      const nombre=clean(name);
      if(!nombre||known.has(plain(nombre)))return;
      const lines=linesForMeal(nombre,catalog);if(!lines)return;
      const sum=key=>lines.reduce((total,line)=>total+line.base[key]*line.gramos/100,0);
      meals.push({slot_id:type,nombre,dishSlug:null,kcal:sum("kcal"),p:sum("p"),c:sum("c"),f:sum("f"),ingredientes:lines});
    }));
    return meals.length?{date,meals}:null;
  }

  root.FITBUD_FOOD_CHAT={VERSION,TOPICS,start,question,answer,splitMeals,splitAvoid,linesForMeal,historyRow,plain};
})(typeof window!=="undefined"?window:globalThis);
