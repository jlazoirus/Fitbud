// shared-module
// NAT-06 — cola offline (REQ-28) y sync de day_log/weight_log, compartida por
// la web y la app nativa. No conoce localStorage ni supabase-js: recibe dos
// puertos y los efectos (identidad, red, reloj, ciclo, plan) como funciones.
//   storage: {get(key), set(key,value), remove(key)} — síncrono (localStorage)
//            o asíncrono (AsyncStorage). Con un storage síncrono las
//            operaciones de cola responden en el acto, como antes en la web.
//   remote:  {select(table,query), upsert(table,row,{onConflict}), delete(table,query)}
//            query = {columns, eq:{col:val}, gte:{}, lte:{}, single:boolean};
//            cada uno resuelve {data, error} como supabase-js.
(function(root){
  "use strict";
  const QUEUE_KEY="fitbud_syncq_v1";
  const META_KEY="fitbud_sync_meta_v1";
  const CLIENT_KEY="fitbud_sync_client_v1";
  const OPEN_STATUSES=["pending","failed","conflict"];
  const MAX_RETRIES=3;

  function isThenable(value){return !!value&&typeof value.then==="function";}
  // Ejecuta un generador que cede valores o promesas: síncrono mientras todo
  // lo cedido sea síncrono; si algo es una promesa, devuelve una promesa.
  function run(generatorFn){
    const it=generatorFn();
    const advance=(method,arg)=>{
      let state=it[method](arg);
      while(!state.done){
        const value=state.value;
        if(isThenable(value))return value.then(v=>advance("next",v),e=>advance("throw",e));
        state=it.next(value);
      }
      return state.value;
    };
    return advance("next");
  }
  const defaultNow=()=>new Date().toISOString();
  const defaultRandomId=()=>Math.random().toString(36).slice(2);

  /* ---------- funciones puras ---------- */
  function weightKey(week){return "w"+week;}
  function weekFromKey(entityKey){return Number(String(entityKey).replace(/^w/,""));}
  function metaKey(userId,entity,entityKey){return[String(userId||""),entity,entityKey].join("|");}
  function isOpen(entry){return !!entry&&OPEN_STATUSES.includes(entry.status);}
  function hasOpen(queue,userId,entity,entityKey){
    return (queue||[]).some(x=>x.uid===userId&&x.entity===entity&&x.entityKey===entityKey&&isOpen(x));
  }
  function countStatuses(queue,userId){
    const own=(queue||[]).filter(x=>x.uid===userId);
    return{
      pending:own.filter(x=>x.status==="pending").length,
      failed:own.filter(x=>x.status==="failed").length,
      conflict:own.filter(x=>x.status==="conflict").length,
    };
  }
  // Id estable de un extra del día: mismo contenido y posición, mismo id.
  function syncExtraId(index,item){
    const raw=JSON.stringify({i:index,name:item&&item.name,kcal:item&&item.kcal,p:item&&item.p,c:item&&item.c,f:item&&item.f,done:item&&item.done});
    let h=0;for(let i=0;i<raw.length;i++)h=((h<<5)-h+raw.charCodeAt(i))|0;
    return "x_"+index+"_"+Math.abs(h).toString(36);
  }
  function prepareDayState(conflicts,state){
    if(!conflicts||!conflicts.normalizeDayStateForSync)return state;
    return conflicts.normalizeDayStateForSync(state||{},(index,item)=>syncExtraId(index,item));
  }
  function appendResolutionLog(payload,kind,details,context){
    if(!payload||payload.entity==="weight_log")return payload;
    const p={...payload,state:{...((payload&&payload.state)||{})}};
    const log=Array.isArray(p.state.syncResolutionLog)?p.state.syncResolutionLog.slice(-20):[];
    log.push(Object.assign({type:kind,at:context.at,clientId:context.clientId},details||{}));
    p.state.syncResolutionLog=log;
    return p;
  }
  function payloadSameEnough(conflicts,entity,a,b){
    if(!a||!b||!conflicts||!conflicts.same)return false;
    if(entity==="day_log")return conflicts.same((a.state||{}),(b.state||{}));
    if(entity==="weight_log"){
      const pick=x=>({kg:x.kg==null?null:Number(x.kg),bf_pct:x.bf_pct==null?null:Number(x.bf_pct)});
      return conflicts.same(pick(a),pick(b));
    }
    return false;
  }
  // Decide qué subir para una mutación encolada frente a lo que hay en el servidor.
  function resolveQueuedPayload(conflicts,item,remotePayload,context){
    const engine=conflicts||{};
    if(!remotePayload||!engine.remoteChangedSince||!engine.remoteChangedSince(item.baseRemoteUpdatedAt,remotePayload.updated_at))return{ok:true,payload:item.payload,remotePayload};
    if(payloadSameEnough(engine,item.entity,item.payload,remotePayload))return{ok:true,payload:item.payload,remotePayload,dequeueOnly:true};
    if(item.entity==="day_log"&&engine.mergeDayLogStates){
      const merged=engine.mergeDayLogStates(item.basePayload&&item.basePayload.state,item.payload&&item.payload.state,remotePayload.state);
      if(merged.ok){
        const payload={...item.payload,state:merged.merged,updated_at:context.now};
        return{ok:true,payload:appendResolutionLog(payload,"auto_merge",{remoteUpdatedAt:remotePayload.updated_at},{at:context.now,clientId:context.clientId}),remotePayload};
      }
      // REQ-280: el resultado parcial (campo en disputa con el valor remoto y
      // el resto combinado) es lo que ofrece "Combinar seguro".
      const safeMergePayload={...item.payload,state:merged.merged,updated_at:context.now};
      return{
        ok:false,
        remotePayload,
        conflicts:merged.conflicts,
        autoMergedPayload:appendResolutionLog(safeMergePayload,"safe_merge",{remoteUpdatedAt:remotePayload.updated_at,conflicts:merged.conflicts},{at:context.now,clientId:context.clientId}),
      };
    }
    if(item.entity==="weight_log"&&engine.mergeWeightPayload){
      const merged=engine.mergeWeightPayload(item.basePayload,item.payload,remotePayload);
      if(merged.ok)return{ok:true,payload:{...item.payload,...merged.merged,updated_at:context.now},remotePayload};
      return{ok:false,remotePayload,conflicts:merged.conflicts};
    }
    return{ok:false,remotePayload,conflicts:["cambio remoto"]};
  }
  // Una columna nueva (plan_version_id) aún sin migrar en el servidor.
  function isColumnError(error){return !!error&&/plan_version_id|column/i.test(String((error&&error.message)||error));}

  /* ---------- motor con puertos ---------- */
  function createSyncQueue(options){
    const opts=options||{};
    const storage=opts.storage;
    const remote=opts.remote;
    if(!storage||typeof storage.get!=="function"||typeof storage.set!=="function")throw new Error("Inject a sync storage");
    if(!remote||typeof remote.select!=="function"||typeof remote.upsert!=="function")throw new Error("Inject a sync remote");
    const conflicts=opts.conflicts||{};
    const userId=()=>(opts.userId&&opts.userId())||"";
    const isOnline=()=>opts.isOnline?!!opts.isOnline():true;
    const now=opts.now||defaultNow;
    const randomId=opts.randomId||defaultRandomId;
    const cycleStart=()=>opts.cycleStart?opts.cycleStart():null;
    const isFirstCycle=()=>!!(opts.isFirstCycle&&opts.isFirstCycle());
    const resolvePlanVersionId=ds=>(opts.resolvePlanVersionId&&opts.resolvePlanVersionId(ds))||null;
    const notify=()=>{if(opts.onQueueChange)opts.onQueueChange();};

    function readJson(key,fallback,valid){
      return run(function*(){
        try{const value=JSON.parse((yield storage.get(key))||"");return valid(value)?value:fallback;}
        catch(e){return fallback;}
      });
    }
    function writeJson(key,value){
      return run(function*(){try{yield storage.set(key,JSON.stringify(value));}catch(e){}});
    }
    const isMap=v=>!!v&&typeof v==="object"&&!Array.isArray(v);
    const readQueue=()=>readJson(QUEUE_KEY,[],Array.isArray);
    const writeQueue=queue=>writeJson(QUEUE_KEY,queue);
    const readMeta=()=>readJson(META_KEY,{},isMap);
    const writeMeta=meta=>writeJson(META_KEY,meta);

    function clientId(){
      return run(function*(){
        try{
          let id=yield storage.get(CLIENT_KEY);
          if(!id){id="c_"+randomId()+Date.parse(now()).toString(36);yield storage.set(CLIENT_KEY,id);}
          return id;
        }catch(e){return "c_session";}
      });
    }
    function baseFor(entity,entityKey){
      return run(function*(){
        const meta=(yield readMeta())[metaKey(userId(),entity,entityKey)];
        return meta&&typeof meta==="object"?meta:{updatedAt:null,payload:null};
      });
    }
    // Recuerda la última versión del servidor vista (base del merge de tres vías).
    function rememberRemoteVersions(list){
      return run(function*(){
        const owner=userId();
        if(!owner||!list.length)return;
        const meta=yield readMeta();
        list.forEach(v=>{meta[metaKey(owner,v.entity,v.entityKey)]={updatedAt:v.updatedAt||null,payload:v.payload||null,seenAt:now()};});
        yield writeMeta(meta);
      });
    }
    function rememberRemoteVersion(entity,entityKey,updatedAt,payload){
      return rememberRemoteVersions([{entity,entityKey,updatedAt,payload}]);
    }
    // Agrega o actualiza la mutación pendiente (deduplica por entidad+clave).
    function enqueue(entity,entityKey,payload){
      return run(function*(){
        const owner=userId();
        if(!owner)return;
        const queue=yield readQueue();
        const i=queue.findIndex(x=>x.uid===owner&&x.entity===entity&&x.entityKey===entityKey&&x.status==="pending");
        const base=yield baseFor(entity,entityKey);
        const entry={
          id:randomId(),
          uid:owner,
          entity,
          entityKey,
          payload,
          ts:now(),
          retries:0,
          status:"pending",
          clientId:yield clientId(),
          baseRemoteUpdatedAt:base.updatedAt||null,
          basePayload:base.payload||null,
        };
        if(opts.validateEntry)opts.validateEntry(entry);
        if(i!==-1){queue[i].payload=payload;queue[i].ts=entry.ts;queue[i].clientId=queue[i].clientId||entry.clientId;}
        else queue.push(entry);
        yield writeQueue(queue);
        notify();
      });
    }
    // Quita la mutación al confirmar que el servidor la recibió.
    function dequeue(entity,entityKey){
      return run(function*(){
        const owner=userId();
        yield writeQueue((yield readQueue()).filter(x=>!(x.uid===owner&&x.entity===entity&&x.entityKey===entityKey)));
        notify();
        if(opts.onDequeue)opts.onDequeue(entity,entityKey);
      });
    }
    // REQ-156: al cerrar sesión, nada del usuario saliente queda en el dispositivo.
    function clearForUser(owner){
      return run(function*(){
        yield writeQueue((yield readQueue()).filter(x=>x.uid!==owner));
        notify();
      });
    }
    function hasPending(entity,entityKey){
      return run(function*(){return hasOpen(yield readQueue(),userId(),entity,entityKey);});
    }
    const hasPendingDay=ds=>hasPending("day_log",ds);
    const hasPendingWeight=week=>hasPending("weight_log",weightKey(week));
    // REQ-242: lo que aún no subió solo vive en la cola; el cliente lo repone en su caché.
    function openEntries(){
      return run(function*(){
        const owner=userId();
        return (yield readQueue()).filter(x=>x.uid===owner&&x.payload&&isOpen(x));
      });
    }
    function markConflict(item,remotePayload,conflictList,autoMergedPayload){
      return run(function*(){
        const queue=yield readQueue();const i=queue.findIndex(x=>x.id===item.id);
        if(i===-1)return;
        queue[i].status="conflict";
        queue[i].retries=0;
        queue[i].conflict={
          detectedAt:now(),
          remoteUpdatedAt:remotePayload&&remotePayload.updated_at||null,
          remotePayload,
          conflicts:Array.isArray(conflictList)?conflictList.map(String):["cambio remoto"],
          autoMergedPayload:autoMergedPayload||null,
        };
        yield writeQueue(queue);
        notify();
      });
    }
    function resetConflictAsPending(id,payload,basePayload,baseRemoteUpdatedAt){
      return run(function*(){
        const queue=yield readQueue();const i=queue.findIndex(x=>x.id===id&&x.uid===userId());
        if(i===-1)return false;
        queue[i].status="pending";queue[i].retries=0;queue[i].payload=payload||queue[i].payload;
        queue[i].basePayload=basePayload||queue[i].basePayload||null;
        queue[i].baseRemoteUpdatedAt=baseRemoteUpdatedAt||queue[i].baseRemoteUpdatedAt||null;
        queue[i].ts=now();
        yield writeQueue(queue);
        notify();
        return true;
      });
    }
    function bumpRetry(id){
      return run(function*(){
        const queue=yield readQueue();const i=queue.findIndex(x=>x.id===id);
        if(i===-1)return;
        queue[i].retries=(queue[i].retries||0)+1;
        if(queue[i].retries>=MAX_RETRIES)queue[i].status="failed";
        yield writeQueue(queue);
      });
    }

    const dayColumns="state,plan_version_id,updated_at";
    const dayColumnsLegacy="state,updated_at";
    // Normaliza una fila de day_log y fija su versión de plan.
    function dayFromRow(ds,row){
      const state=prepareDayState(conflicts,{...row.state});
      const planVersionId=row.plan_version_id||state.planVersionId||resolvePlanVersionId(ds)||null;
      if(planVersionId&&!state.planVersionId)state.planVersionId=planVersionId;
      return{state,planVersionId};
    }
    async function upsertDay(payload,strict){
      let r=await remote.upsert("day_log",payload,{onConflict:"user_id,log_date"});
      if(isColumnError(r.error)){
        const{plan_version_id:_,...compat}=payload;
        const retry=await remote.upsert("day_log",compat,{onConflict:"user_id,log_date"});
        if(strict)r=retry;else return;
      }
      if(r.error)throw r.error;
    }
    async function upsertWeight(payload){
      const r=await remote.upsert("weight_log",payload,{onConflict:"user_id,cycle_start,week"});
      if(r.error&&isFirstCycle()){
        // Primer ciclo: tablas sin cycle_start todavía (migración pendiente).
        await remote.upsert("weight_log",{user_id:payload.user_id,week:payload.week,kg:payload.kg,bf_pct:payload.bf_pct,updated_at:payload.updated_at},{onConflict:"user_id,week"});
      }else if(r.error)throw r.error;
    }
    async function fetchRemote(item){
      const owner=userId();
      if(item.entity==="day_log"){
        const eq={user_id:owner,log_date:item.entityKey};
        let r=await remote.select("day_log",{columns:dayColumns,eq,single:true});
        if(isColumnError(r.error))r=await remote.select("day_log",{columns:dayColumnsLegacy,eq,single:true});
        if(r.error)throw r.error;
        if(!r.data)return null;
        return{user_id:owner,log_date:item.entityKey,state:r.data.state||{},plan_version_id:r.data.plan_version_id||null,updated_at:r.data.updated_at||null};
      }
      if(item.entity==="weight_log"){
        const week=weekFromKey(item.entityKey);
        let r=await remote.select("weight_log",{columns:"week,kg,bf_pct,updated_at,cycle_start",eq:{user_id:owner,cycle_start:cycleStart(),week},single:true});
        if(r.error&&isFirstCycle())r=await remote.select("weight_log",{columns:"week,kg,bf_pct,updated_at",eq:{user_id:owner,week},single:true});
        if(r.error)throw r.error;
        if(!r.data)return null;
        return{user_id:owner,cycle_start:r.data.cycle_start||cycleStart(),week:r.data.week,kg:r.data.kg,bf_pct:r.data.bf_pct,updated_at:r.data.updated_at||null};
      }
      return null;
    }

    // Procesa la cola en orden. Máximo MAX_RETRIES intentos seguidos por ítem;
    // REQ-242: lo que los agotó también se reintenta en la próxima vuelta.
    let draining=false;
    async function drain(){
      if(draining||!userId()||!isOnline())return;
      draining=true;
      try{
        const owner=userId();
        const pending=(await readQueue()).filter(x=>x.uid===owner&&(x.status==="pending"||x.status==="failed"));
        for(const item of pending){
          try{
            if(opts.ensureSession&&!(await opts.ensureSession()))break;
            const remotePayload=await fetchRemote(item);
            const resolved=resolveQueuedPayload(conflicts,item,remotePayload,{now:now(),clientId:await clientId()});
            if(!resolved.ok){await markConflict(item,remotePayload,resolved.conflicts,resolved.autoMergedPayload);continue;}
            if(resolved.dequeueOnly){
              await rememberRemoteVersion(item.entity,item.entityKey,remotePayload&&remotePayload.updated_at,item.payload);
              await dequeue(item.entity,item.entityKey);
              continue;
            }
            const payload=resolved.payload||item.payload;
            if(item.entity==="day_log")await upsertDay(payload,true);
            else if(item.entity==="weight_log")await upsertWeight(payload);
            await rememberRemoteVersion(item.entity,item.entityKey,payload.updated_at||now(),payload);
            if(opts.applyLocal)await opts.applyLocal(item.entity,item.entityKey,payload);
            await dequeue(item.entity,item.entityKey);
          }catch(e){
            await bumpRetry(item.id);
          }
        }
      }finally{draining=false;notify();}
    }

    // Sube el estado del día; sin red o con error, queda en la cola.
    async function pushDay(ds,rawState){
      const owner=userId();
      if(!ds||!owner)return{status:"skipped"};
      const state=prepareDayState(conflicts,{...(rawState||{})});
      const planVersionId=state.planVersionId||resolvePlanVersionId(ds);
      if(planVersionId)state.planVersionId=planVersionId;
      const payload={user_id:owner,log_date:ds,state,plan_version_id:planVersionId||null,updated_at:now()};
      if(!isOnline()){await enqueue("day_log",ds,payload);return{status:"queued",payload};}
      try{
        await upsertDay(payload,false);
        if(opts.afterDayPush)opts.afterDayPush(ds,planVersionId||null);
        await rememberRemoteVersion("day_log",ds,payload.updated_at,payload);
        await dequeue("day_log",ds);
        return{status:"synced",payload};
      }catch(e){
        await enqueue("day_log",ds,payload);
        return{status:"queued",payload};
      }
    }
    // Baja un día. Si tiene mutaciones abiertas, manda lo local ({ok:true} sin state).
    // isStale(): el día cambió en este dispositivo mientras se leía (REQ-186).
    async function pullDay(ds,context){
      const owner=userId();
      if(!ds||!owner)return{ok:false};
      const isStale=(context&&context.isStale)||(()=>false);
      try{
        if(await hasPendingDay(ds))return{ok:true,pending:true};
        const eq={user_id:owner,log_date:ds};
        let r=await remote.select("day_log",{columns:dayColumns,eq,single:true});
        if(isStale())return{ok:true,stale:true};
        if(isColumnError(r.error))r=await remote.select("day_log",{columns:dayColumnsLegacy,eq,single:true});
        if(!r.error&&r.data&&r.data.state&&typeof r.data.state==="object"){
          const{state,planVersionId}=dayFromRow(ds,r.data);
          await rememberRemoteVersion("day_log",ds,r.data.updated_at,{user_id:owner,log_date:ds,state,plan_version_id:planVersionId,updated_at:r.data.updated_at});
          return{ok:true,state,planVersionId,needsBackfill:!r.data.plan_version_id&&!!planVersionId};
        }
      }catch(e){}
      return{ok:false};
    }
    // Baja todos los días del rango. Omite los que tienen mutaciones abiertas y
    // los que cambiaron localmente durante la lectura (isStale(ds)).
    async function pullAllDays(range,context){
      const owner=userId();
      if(!owner)return{ok:false};
      const isStale=(context&&context.isStale)||(()=>false);
      try{
        const query=columns=>({columns,eq:{user_id:owner},gte:{log_date:range.from},lte:{log_date:range.to}});
        let r=await remote.select("day_log",query("log_date,"+dayColumns));
        if(isColumnError(r.error))r=await remote.select("day_log",query("log_date,"+dayColumnsLegacy));
        if(owner!==userId())return{ok:false};
        if(!r.error&&Array.isArray(r.data)){
          const queue=await readQueue();
          const days={},seen=[];
          r.data.forEach(row=>{
            if(hasOpen(queue,owner,"day_log",row.log_date))return;
            if(isStale(row.log_date))return;
            if(row.state&&typeof row.state==="object"){
              const{state,planVersionId}=dayFromRow(row.log_date,row);
              days[row.log_date]=state;
              seen.push({entity:"day_log",entityKey:row.log_date,updatedAt:row.updated_at,payload:{user_id:owner,log_date:row.log_date,state,plan_version_id:planVersionId,updated_at:row.updated_at}});
            }
          });
          await rememberRemoteVersions(seen);
          return{ok:true,days};
        }
      }catch(e){}
      return{ok:false};
    }
    // REQ-433: semanas que este dispositivo está guardando y cuántas veces cambiaron.
    // Una descarga que empezó antes no las pisa ni las borra (como los días en REQ-186).
    const weightChanges=new Map(),weightsSaving=new Map();
    const touchWeight=(week,delta)=>{
      const key=weightKey(week);
      weightChanges.set(key,(weightChanges.get(key)||0)+1);
      weightsSaving.set(key,(weightsSaving.get(key)||0)+delta);
    };
    async function pushWeight(week,kg,bf){
      touchWeight(week,1);
      try{return await saveWeight(week,kg,bf);}finally{touchWeight(week,-1);}
    }
    // kg es NOT NULL: sin peso se borra la fila (last-write-wins, no se encola).
    async function saveWeight(week,kg,bf){
      const owner=userId();
      if(!owner)return{status:"skipped"};
      const key=weightKey(week);
      const payload={user_id:owner,cycle_start:cycleStart(),week,kg:(kg==null?null:kg),bf_pct:(bf==null?null:bf),updated_at:now()};
      if(!isOnline()){if(kg!=null){await enqueue("weight_log",key,payload);return{status:"queued",payload};}return{status:"skipped"};}
      try{
        if(kg==null){
          const result=await remote.delete("weight_log",{eq:{user_id:owner,cycle_start:payload.cycle_start,week}});
          if(result.error&&isFirstCycle())await remote.delete("weight_log",{eq:{user_id:owner,week}});
          else if(result.error)throw result.error;
        }else{
          await upsertWeight(payload);
          await rememberRemoteVersion("weight_log",key,payload.updated_at,payload);
        }
        await dequeue("weight_log",key);
        return{status:"synced",payload};
      }catch(e){
        if(kg!=null){await enqueue("weight_log",key,payload);return{status:"queued",payload};}
        return{status:"failed"};
      }
    }
    // Baja los pesos del ciclo sobre la copia local (objeto o función que la
    // lee al llegar la respuesta); conserva lo pendiente y lo que cambió durante
    // la lectura, y quita las semanas que el servidor ya no tiene.
    async function pullWeights(current){
      const owner=userId();
      if(!owner)return{ok:false};
      const before=new Map(weightChanges);
      try{
        let r=await remote.select("weight_log",{columns:"week,kg,bf_pct,updated_at,cycle_start",eq:{user_id:owner,cycle_start:cycleStart()}});
        if(r.error&&isFirstCycle())r=await remote.select("weight_log",{columns:"week,kg,bf_pct,updated_at",eq:{user_id:owner}});
        if(!r.error&&Array.isArray(r.data)){
          const queue=await readQueue();
          const pending=week=>{
            const key=weightKey(week);
            return hasOpen(queue,owner,"weight_log",key)||weightsSaving.get(key)>0||weightChanges.get(key)!==before.get(key);
          };
          const weights={...((typeof current==="function"?current():current)||{})};
          const remoteWeeks=new Set(),seen=[];
          r.data.forEach(x=>{
            remoteWeeks.add(String(x.week));
            if(pending(x.week))return;
            weights[x.week]={kg:Number(x.kg),bf:(x.bf_pct==null?null:Number(x.bf_pct))};
            seen.push({entity:"weight_log",entityKey:weightKey(x.week),updatedAt:x.updated_at,payload:{user_id:owner,cycle_start:x.cycle_start||cycleStart(),week:x.week,kg:x.kg,bf_pct:x.bf_pct,updated_at:x.updated_at}});
          });
          Object.keys(weights).forEach(week=>{if(!remoteWeeks.has(String(week))&&!pending(week))delete weights[week];});
          await rememberRemoteVersions(seen);
          return{ok:true,weights};
        }
      }catch(e){}
      return{ok:false};
    }

    return{
      readQueue,clientId,baseFor,rememberRemoteVersion,
      enqueue,dequeue,clearForUser,hasPendingDay,hasPendingWeight,openEntries,
      markConflict,resetConflictAsPending,
      fetchRemote,drain,pushDay,pullDay,pullAllDays,pushWeight,pullWeights,
    };
  }

  root.FITBUD_SYNC_QUEUE={
    QUEUE_KEY,META_KEY,CLIENT_KEY,OPEN_STATUSES,MAX_RETRIES,
    weightKey,weekFromKey,metaKey,isOpen,hasOpen,countStatuses,
    syncExtraId,prepareDayState,appendResolutionLog,payloadSameEnough,resolveQueuedPayload,
    createSyncQueue,
  };
})(typeof window!=="undefined"?window:globalThis);
