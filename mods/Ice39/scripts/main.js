const key=x=>String(x||'').toLowerCase().replace(/^rtid\(([^@]+)@planttypes\)$/,'$1')
const match=a=>a?.levelDefinition?.Name==='[ICEAGE_LEVEL_NAME]'&&+a.levelDefinition.LevelNumber===39&&a.levelDefinition.StageModule==='RTID(IceageStage@LevelModules)'
const active=a=>match(a)&&a.gameStarted&&!a.gameWon&&!a.gameLost&&!a.gameOver&&!a.paused
export function setup(ctx){
 let live=true,g,board,food,s,errors=0,db,run,sunMeter,task,variant=0
 ctx.events.onDispose(()=>{finish('dispose');live=false;s=board=g=food=null})
 function watch(className,fn,methodName='update'){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const ret=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(errors++<6){record('error',{className,message:String(e)},true);console.error('[Ice39]',e)}}
   return ret
  }})
 }
 // TRIAL
 const prefix="IcePilot39.v1."
 const round=n=>Number.isFinite(n)?Math.round(n*100)/100:null
 function begin(a){
  if(run)return
  try{
   db=globalThis.localStorage
   if(!db?.setItem)return
   const id=Date.now()+"-"+Math.floor(1e6*Math.random())
   const keys=[]
   for(let i=0;i<db.length;i++){
    const k=db.key(i)
    if(k?.startsWith(prefix)&&/^\d{13}-\d+\.\d+$/.test(k.slice(prefix.length)))keys.push(k)
   }
   const groups=[...new Set(keys.map(k=>k.split('.')[2]))].sort().reverse()
   let bytes=0
   for(const group of groups){
    const parts=keys.filter(k=>k.split('.')[2]===group)
    bytes+=parts.reduce((sum,k)=>sum+(db.getItem(k)?.length||0),0)
    if(groups.indexOf(group)>=4||bytes>1350000)for(const k of parts)db.removeItem(k)
   }
   run={id,a,seq:0,time:0,saved:0,buf:[],last:-2,ids:new WeakMap(),n:0,old:groups.reverse(),keys}
   record("start",{version:"2.0.1",variant,difficulty:a.difficulty??null,refresh:a.constructor?.PlantfoodRefresh??null},true)
  }catch{db=null;run=null}
 }
 function record(type,data={},save=false){
  if(!run)return
  try{
   run.buf.push([round(run.time),run.a.currentWave??0,type,data])
   if(save||run.time-run.saved>=2||run.buf.length>18)flush()
  }catch{}
 }
 function flush(){
  if(!run?.buf.length)return
  try{
   const json=JSON.stringify(run.buf).replace(/[^\x20-\x7e]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"))
   const entry="IC39BEGIN|"+run.id+"|"+run.seq+"|"+json.length+"|"+json+"|IC39END"
   while(true){
    try{db.setItem(prefix+run.id+"."+run.seq,entry);break}
    catch(err){
     if(err.name!=="QuotaExceededError"||!run.old.length)throw err
     const old=run.old.shift()
     for(const k of run.keys)if(k.split('.')[2]===old)db.removeItem(k)
    }
   }
   run.seq++;run.buf=[];run.saved=run.time
  }catch{
   run.failed=true
   if(run.buf.length>80)run.buf.splice(0,40)
  }
 }
 function produced(){return task?.objdata?.SunProduced??null}
 function finish(reason){
  if(run)record('end',{reason,produced:produced(),sun:sunMeter?.CurrentValue},true)
  run=s=null
 }
 watch('Square',a=>board=a.inLawnLnCs)
 watch('SunCount',a=>sunMeter=a)
 watch('PlantFoodCount',a=>food=a)
 watch('LevelTaskCount',a=>{if(a.startingObjdata?.TargetSun===2750)task=a})
 for(const name of ['sun','plantFood'])watch(name,d=>{
  if(active(g)&&!board?.[0]?.[0]?.UIInGame?.paused&&d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&
    (name==='sun'?d.mode==='Normal':!food?.full?.())&&d.collectable())d.collect()
 },'specialDroppingUpdate')
 watch('levelController',tick)
 watch('levelController',a=>{if(g===a)finish(a.gameWon?'won':a.gameLost?'lost':'exit')},'onDisable')
 function tick(a,dt){
  if(!match(a))return
  g=a
  if(a.gameWon||a.gameLost){finish(a.gameWon?'won':'lost');return}
  if(!active(a)||!board?.[4]?.[8])return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||!ui.cards?.CFs)return
  if(!s||s.a!==a||s.board!==board){
   if(run)finish('reset')
   begin(a);s={a,board,t:0,next:0,log:0,stuns:{},wait:{}}
  }
  s.t+=Math.min(.2,dt||.016)
  if(run)run.time=s.t
  if(s.t<s.next||ui.indexLocked||ui.index!==-1)return
  s.next=s.t+.095
  const cards=ui.cards.CFs,cardName=k=>key(k?.Type||k?.PF?.CODENAME)
  const t=s.t,w=a.currentWave,stuns=s.stuns,opts={},R=p=>Math.floor(p/10),C=p=>p%10
  const cell=p=>board[R(p)-1][C(p)-1],ice=new Set(),plants=[],spikes=[],enemies=[]
  const x0=cell(11).node.worldPosition.x,dx=cell(12).node.worldPosition.x-x0
  if(!(dx>0))return
  for(let row=1;row<=5;row++){
   for(let c=1;c<=9;c++){
    const p=row*10+c,o=cell(p)
    if(o.tombstone)ice.add(p)
    for(const q of o.getAllPlants())if(q&&!q.dead){
     const name=key(q.Plant_Type)
     plants.push([p,name])
     if(name==='spikerock')spikes.push({p})
    }
   }
   for(const z of cell(row*10+1).inLane.zombiePool()||[]){
    if(!z||z.dead||z.hypnotized||z.displayed||z.iceblocked)continue
    const x=1+(z.worldPositionX-x0)/dx,origin=z.spawnedWave,name=key(z.Zombie_Type).split('@')[0].replace(/^rtid\(/,'')
    if(!Number.isFinite(x))continue
    const armor=(z.totalHealth?.()??z.health)-z.health
    const k=armor>0||name.endsWith('iceage_armor4')?'a':(name.endsWith('weaselhoarder')||z.objdataOwn?.WeaselTypeName)?'h':(name.endsWith('flag_veteran')||z.toughness===350)?'v':'other'
    enemies.push({row,x,k,origin,id:String(origin)+row,v:z.randomSpeed||.185,hp:z.health,raw:String(z.Zombie_Type),ar:armor,stop:z.chiliStun>0?t+z.chiliStun:0})
   }
  }
  const sun=sunMeter?.CurrentValue
  if(t>=s.log){
   s.log=t+1
   record('board',{sun,produced:produced(),plants,ice:[...ice],en:enemies.map(z=>[z.k,z.id,round(z.x),z.hp,z.ar,round(z.stop),z.raw]),cards:cards.map(c=>[cardName(c),!!c?.ca?.getSelectable()])})
  }
  const idx=name=>cards.findIndex(c=>cardName(c)===name)
  const ready=name=>!!cards[idx(name)]?.ca?.getSelectable()&&!(s.wait[name]>t)
  const cdP=ready('hotpotato')?0:Infinity,cdS=ready('spikerock')?0:Infinity,cdF=ready('sunflower')?0:Infinity
  let action=-1
  function free(p){return !ice.has(p)&&!plants.some(q=>q[0]===p)&&!cell(p).plantSpawning&&!cell(p).occupied}
  function dig(p){
   if(action===t||ice.has(p))return false
   const o=cell(p),list=o.getAllPlants().filter(q=>q&&!q.dead)
   if(list.length!==1||key(list[0].Plant_Type)!=='sunflower'||!list[0].shovelable()||o.plantSpawning)return false
   o.removePlant();action=t;record('dig',{p,sun},true);return true
  }
  function put(name,p){
   if(action===t||!ready(name))return false
   const i=idx(name),c=cards[i],o=cell(p)
   if(name==='hotpotato'?!o.hotpotatoable():!free(p))return false
   if(!o.putPlantTypeAvailable(true,c.Type||name,true,false))return false
   ui.tryChangingIndex(i)
   if(ui.index!==i)return false
   try{
    if(cardName(ui.currentCF)!==name)return false
    o.PlaceUIPlant()
    if(ui.index!==-1&&!o.plantSpawning)return false
    action=t;s.wait[name]=t+.5;record('plant',{name,p,sun,produced:produced()},true);return true
   }finally{if(ui.index===i)ui.tryChangingIndex(-1)}
  }
  function onion(p,z){
   if(action===t||!ready('stunion')||z.x>C(p)+1.85||z.x<C(p)-.5||dig(p))return
   if(put('stunion',p)){stuns[z.id]=(stuns[z.id]||0)+1;record('stunTarget',{p,id:z.id,x:round(z.x)},true)}
  }
  function spike(p){if((sun==null||sun>=275)&&!dig(p))put('spikerock',p)}
  function grow(p){if(sun==null||sun>=(t<14?50:75))put('sunflower',p)}

const plans=[[23,['13','21']],[16,['41']],[43,['35','43','45']],[36,['52','53','54']],[56,['84','85']]]

 for(let z of enemies)if(z.k==='a'&&z.hp>0&&z.stop<=t){
 let n=stuns[z.id]||0
 if((z.id==='13'||z.id==='35')&&n<2&&z.x<=9.72)onion(z.row*10+9-n,z)
 if(z.id==='74'&&n<2&&z.x<=(n?3.82:4.82))onion(43-n,z)
 if(z.id==='65'&&n<2&&z.x<=(n?7.78:8.82))onion(57,z)
 }
 if(action===t)return
 if(t>=107&&t<116&&(dig(48)||dig(49)))return
 if(t>=cdP){
 for(let p of [12,22,32,57])if(ice.has(p)&&spikes.some(s=>s.p===10*R(p)+1)&&((t<63&&p!==57)||(p===57&&t>96&&t<114))){if(put("hotpotato",p))return}}
 if(t>=cdP)for(let [p,ids] of plans){
 if(!ice.has(p))continue
 let zs=enemies.filter(z=>z.k==='a'&&ids.includes(z.id)&&z.hp>0)
 if(!zs.length)continue
 let xs=zs.map(z=>z.x-z.v*4.17),hi=Math.max(...xs)-C(p),lo=Math.min(...xs)-C(p)
 if((zs.length===ids.length&&hi<=1.62&&lo+hi<=(p===16?opts.C??-1:p===36?opts.D??-2.3:p===43?opts.B??-1.4:0))||lo< -1.46){
 if(put("hotpotato",p))return}
 }
 if(action===t)return
 // 先铺后排，再做第 4 列拦截线，最后准备第 5、4 路双刺。
 const order=[11,21,31,41,51,...(opts.upper||[24,14,34]),59,58,44,57,45,43,42]
 if(enemies.some(z=>z.k==="a"&&z.id==="65"&&z.x<6.3&&z.hp+z.ar>300))order.unshift(54)
 if(!ice.has(43)&&enemies.some(z=>z.k==="h"&&z.row===4&&z.x<7.8&&z.x>3.9&&z.origin===4))order.unshift(44)
 if(w===8){let f=enemies.find(z=>z.k==="v"&&z.row<4);if(f)order.splice(order.indexOf(opts.priority||43),0,f.row*10+2)}if(t>=cdS)for(let p of order)if((p!==41||t>=(opts.hold4??86))&&(p!==51||t>=(opts.hold5??89))&&(p!==59&&p!==58||(stuns["35"]===2||w>=4))&&!spikes.some(s=>s.p===p)&&!ice.has(p)&&(p!==43||stuns["74"])&&(p!==57||(stuns["65"]===2||w===8))&&(!(p===52||p===42)||stuns[p===52?'65':'74']===2)){
 spike(p);break}
 if(action===t)return
 if(t>=cdF){
 const a=[...(t>178&&t<(opts.stop??199)?[45,46,47,48]:[]),...(opts.first||[41,51,28,29,48,49,58,59,12,22,32]),24,14,34,33,23,13,42,52,53,43,44,25,15,35,27,17,26,16]
 for(let p of a){
 if((R(p)===4&&C(p)>=8&&t>105&&t<165)||(t>(opts.fend??183)&&R(p)!==4)||(t>(opts.stop??199))||(t>(opts.front??165)&&C(p)>=4&&R(p)!==4)||(C(p)===1&&t>55)||(C(p)>=8&&t>=82&&R(p)!==4)||(p===18||p===19)&&t>32||!free(p)||([18,19].includes(p)&&t>=43)||([58,59].includes(p)&&t>=65)||enemies.some(z=>z.row===R(p)&&z.x<C(p)+(opts.space??1.7)))continue
 grow(p);break}
 }

 }
}
