const H='hollyknight',G='gumnut'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===9 && l.Name==='[EPIC_PLANT_REINFORCE_LEVEL_NAME]' &&
    l.StageModule==="RTID(BeachStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 try{
  const archive=ctx.services?.resolve('local.garden.modarchive')?.service?.api
  if(archive?.put)Promise.resolve(archive.put('local.reinforcepilot.level9','status','RF9READY|1.5.0|'+Date.now()+'|OK')).catch(()=>{})
 }catch{}
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(s?.rec&&!s.warned)s.rec.log(s.a.gamedTime||0,'err',String(e).slice(0,160),true);if(!s?.warned){console.warn('[Reinforce9]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 try{
  ctx.unsafe.hooks.wrapMethod({className:'EightiesArcadeZombie',methodName:'specialAnimationListener',handler({thisArg:z,args,callNext}){
   try{
    if(live&&args?.[0]?.name==='push'&&s?.n===9&&s.board===board&&match(s.a.levelDefinition)===9){
     const at=p=>board[Math.floor(p/10)-1]?.[p%10-1]
     guardPush(z,at,at(11)?.UIInGame,food,s)
    }
   }catch(err){if(s&&!s.guardWarn){s.guardWarn=true;console.warn('[Reinforce9] guard',String(err))}}
   const result=callNext()
   if(s?.impact&&args?.[0]?.name==="push"){try{const {o,p}=s.impact;s.impact=null;s.rec?.log(s.a.gamedTime||0,"afterPush",[p,o?.getAllPlants().map(q=>type(q.Plant_Type)),!!o?.tombstone],true)}catch{}}
   return result
  }})
 }catch(err){console.warn('[Reinforce9] push guard unavailable',String(err))}
 try{
  watch('CeleryStalker',q=>{
   if(s?.rec&&!s.done)s.rec.count(q,q.c_hidden?'hide':q.target?'back':q.plantInLnC?.lefter?.tombstone?'tomb':'miss')
  },'hit')
  watch('BonkChoy',(q,t)=>{
   if(s?.rec&&!s.done&&['attackGoal','attackHeavy','foodAttack'].includes(t?.name))s.rec.count(q,t.name==='foodAttack'?'pf':'punch')
  },'animationListener')
 }catch{}
 try{
  watch('levelController',(a,q)=>{
   if(q&&s?.a===a&&!s.done&&type(q.Plant_Type)==='threepeater'){
    const pos=[24,44].find(p=>board[Math.floor(p/10)-1][3]===q.plantInLnC)
    s.rec?.log(a.gamedTime||0,'lostPea',[pos??(q.lIndexReal!=null?10*(q.lIndexReal+1)+4:null),Math.ceil(q.health)],true)
   }
  },'killEndangeredPlant')
 }catch{}
 watch('Square',a=>board=a.inLawnLnCs)
 watch('Conveyor',a=>belt=a)
 watch('PlantFoodCount',a=>food=a)
 watch('NPC_Controller',a=>npc=a,'onLoad')
 for(const name of ['plantFood','sun'])watch(name,d=>{
  if(s?.a.gameStarted&&!s.done&&!s.a.paused&&!d.ui?.paused&&d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&
     (name==='plantFood'?!food?.full?.():!d.redSun)&&d.collectable())d.collect()
 },'specialDroppingUpdate')
 // Follow the normal reward animation and let the map apply the unlock.
 watch('levelPrize',d=>{
  if(!s?.a.gameWon||!s.done||s.a.paused||d.collected||!d.node?.activeInHierarchy)return
  if(!s.prizeAt)s.prizeAt=Date.now()+1700
  if(Date.now()<s.prizeAt)return
  d.collected=true
  d.collect()
  d.playCollectSounds()
  d.stopLeap()
 },'characterUpdate')
 watch('levelController',a=>{
  const n=match(a.levelDefinition)
  if(!n){s?.rec?.finish(s.a.gamedTime||0,'exit');s=null;return}
  const now=Date.now()
  if(!s||s.done&&a.gameStarted&&!a.gameWon&&!a.gameLost&&!a.gameOver||s.a!==a||s.board!==board||s.n!==n)s={a,n,board,at:0,dialog:0,speed:0,boost:0,until:{}}
  if(now<s.at)return
  s.at=now+38
  const ui=board?.[0]?.[0]?.UIInGame
  if(a.gameLost||a.gameWon||a.gameOver){
   s.rec?.finish(a.gamedTime||0,a.gameWon?'win':a.gameLost?'loss':'over');s.done=true
   if(a.gameWon&&a.isOutroNarrating&&!a.paused&&npc?.CurrentFlow?.length&&now>s.dialog){
    s.dialog=now+1000
    npc.RunFlow()
   }
   return
  }
  if(a.paused||ui?.paused)return
  if(a.isIntroNarrating&&npc?.CurrentFlow?.length&&now>s.dialog){
   s.dialog=now+1000
   npc.RunFlow()
  }
  if(!a.gameStarted){
   const tips=a.levelObjectiveShower
   if(tips?.node?.active&&!tips.faded&&!tips.playingTween)tips.continue?.()

   return
  }
  if(!ui||!board?.[4]?.[8]||ui.indexLocked||ui.exitNextTick||ui.restartNextTick)return
  if(now>s.speed&&ui.gameStarted&&ui.s2xButton?.node?.activeInHierarchy&&ui.normal2x&&ui.s2xButton.normalSprite===ui.normal2x){
   s.speed=now+1600
   ui.speedUp(false)
  }
  const cell=p=>board[Math.floor(p/10)-1]?.[p%10-1]
  function open(p,k){
   const o=cell(p)
   if(!o||o.occupied||o.plantSpawning||o.sheep||o.slider||o.rail&&!o.cart)return false
   if(o.tombstone)return false
   const all=o.getAllPlants(),base=all.filter(q=>!['lilypad','pumpkin'].includes(type(q.Plant_Type)))
   if(k==='lilypad')return !o.hasLilyPad&&!all.some(q=>type(q.Plant_Type)===k)&&o.putPlantTypeAvailable(true,k,true,false)
   const old=all.find(q=>type(q.Plant_Type)===k)
   if(old&&(k===H||k==='pumpkin'))return !old.fooding&&!old.shooting&&!old.dead&&old.ID!=null&&o.replantable?.(old.ID)===old
   if(k!=='pumpkin'&&base.length)return false
   return o.putPlantTypeAvailable(true,k,true,false)
  }
  const selected=i=>i===8?ui.currentFreeCF:ui.currentCF
  if(!s.triedLog){s.triedLog=true;s.rec=recorder(ctx)}
  if(s.pending){
   const {p,cf,i,k}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{survey(cell,[],s);if(safeCard(cell,p,k,s)&&open(p,k)){cell(p).PlaceUIPlant();s.rec?.log(a.gamedTime||0,'place',[k,p])}}
    finally{if(ui.index===i&&selected(i)===cf)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
  const plants=[], zombies=[], ready={}, carts=[], ice=[]
  for(const cf of belt?.getCards?.()||[]){
   const k=type(cf.Type||cf.ca?.Type||cf.PF?.CODENAME)
   if(!ready[k]&&!cf.ca?.locked&&!cf.ca?.cooling&&cf.ca?.getSelectable?.()!==false)ready[k]={cf,i:8}
  }
  if(!belt)for(const [i,cf] of (ui.cards?.CFs||[]).entries()){
   if(cf?.ca?.getSelectable?.()&&!ready[type(cf.Type)])ready[type(cf.Type)]={cf,i}
  }
  const x0=cell(11).node.worldPosition.x, dx=cell(12).node.worldPosition.x-x0
  if(!(dx>0))return
  for(let r=1;r<=5;r++){
   for(let c=1;c<=9;c++){
    const p=10*r+c,o=cell(p)
    if(o.cart)carts.push({r,c,p,cart:o.cart})
    if(o.tombstone?.hotpotato)ice.push(p)
    for(const q of o.getAllPlants(false))plants.push({r,c,p,k:type(q.Plant_Type),q})
   }
   for(const z of cell(10*r+1).inLane.zombiePool()){
    if(z.dead||z.hypnotized||z.displayed)continue
    const x=1+(z.worldPositionX-x0)/dx,k=type(z.Zombie_Type)
    if(!Number.isFinite(x)||x<-.5||x>20)continue
    const hp=z.totalHealth?.()??z.health??300
    zombies.push({z,r,x,k,hp,giant:k.includes('gargantuar')})
   }
  }
  zombies.sort((a,b)=>a.x-b.x)
  const pf=food?.plantFoodNum||0
  function use(k,ps){
   if(!ready[k])return false
   for(const p of ps){
    if(s.until[p]>now||!safeCard(cell,p,k,s)||!open(p,k))continue
    const {cf,i}=ready[k]
    s.until[p]=now+390
    if(i===8&&ui.currentFreeCF!==cf)belt.chooseCard(cf,cf.ca)
    else ui.tryChangingIndex(i)
    if(ui.index!==i||selected(i)!==cf)return false
    s.pending={p,k,i,cf}
    return true
   }
   return false
  }
  function feed(v){
   if(!v||!pf||now<s.boost)return false
   const {q,p}=v
   if(!q.foodable||q.dead||q.leapTween||q.fooding||q.sheepend||!cell(p).foodable?.())return false
   cell(p).plantfood();s.rec?.log(a.gamedTime||0,'food',[v.k,p])
   s.boost=now+650
   return true
  }
  const state={s,now,ui,beltCards:belt?.getCards?.()||[],time:a.gamedTime??now/1000,cell,plants,zombies,carts,ice,use,feed,sun,pf,ready,wave:a.currentWave}
  try{s.rec?.scan(state)}catch{ s.rec=null }
  play(state)
 })
}
function recorder(ctx){
 let db
 try{db=ctx.services?.resolve('local.garden.modarchive')?.service?.api}catch{}
 if(!db?.put)return
 const id=Date.now()
 let rows=[],part=0,saveAt=-1,closed=false,objs=new Map(),deck='',wave=-1,nextBoard=0,start=0,low={},actions={}
 function commit(seal=false){
  if(!rows.length)return
  const i=part,raw=JSON.stringify(rows)
  if(seal){part++;rows=[]}
  try{Promise.resolve(db.put('local.reinforcepilot.level9','trial.'+i%64,'RF9B|'+id+'|'+i+'|'+raw+'|RF9E')).catch(()=>{})}catch{}
 }
 function log(t,k,d,force=false){
  if(closed)return
  const x=[Math.round(t*10),k,d]
  if(JSON.stringify([...rows,x]).length>2300)commit(true)
  rows.push(x)
  if(force||t>=saveAt){commit();saveAt=t+2.8}
 }
 function count(q,k){
  const o=q?.plantInLnC
  if(!o||closed)return
  const p=(o.lIndex+1)*10+o.cIndex+1
  const id=p+':'+k
  actions[id]=(actions[id]||0)+1
 }
 function scan(a){
  const {time:t,plants,cell,carts,zombies,pf,wave:w,ready}=a
  const now=new Map()
  for(const v of plants){
   now.set(v.q,v)
   if(v.k==='threepeater'&&v.q.health<(low[v.p]??300)){
    const hp=Math.ceil(v.q.health)
    if(hp<=0||hp<=(low[v.p]??300)-20||low[v.p]==null){
     low[v.p]=hp
     log(t,'bite',[v.p,hp,zombies.filter(z=>z.r===v.r&&Math.abs(z.x-v.c)<1.5).map(z=>[z.k,Math.round(z.x*100),Math.ceil(z.hp),!!z.z.dirtSpawning])],true)
    }
   }
   const prev=objs.get(v.q)
   if(!prev)log(t,'+', [v.k,v.p])
   else if(prev.p!==v.p&&v.k!=='pumpkin')log(t,'move',[v.k,prev.p,v.p])
  }
  for(const [q,v] of objs)if(!now.has(q))log(t,'-', [v.k,v.p])
  objs=now
  const cards=a.beltCards.map(cf=>type(cf.Type||cf.PF?.CODENAME)).join(',')
  if(cards!==deck){log(t,'belt',cards);deck=cards}
  if(w!==wave)start=t
  if(w!==wave||t>=nextBoard){
   const z=zombies.filter(v=>v.x<11).slice(0,32).map(v=>[v.r,Math.round(v.x*10),v.k.replace('beach_','').replace('eighties_',''),Math.round(v.hp),+!!v.z.dirtSpawning])
   const c=carts.map(v=>v.p),b=[]
   for(let r=1;r<=5;r++)for(let x=1;x<=9;x++){
    const o=cell(10*r+x),m=o.tombstone
    if(m)b.push([10*r+x,m.ID,Math.round(m.health)])
   }
   const p=plants.filter(v=>[bonk,celery,'pumpkin',H,'threepeater','repeater','endurian','hollybarrierleaf'].includes(v.k)).map(v=>[v.p,v.k==='hollybarrierleaf'?'hl':v.k.slice(0,2),Math.ceil(v.q.health),v.q.leftPrj??-1])
   log(t,'board',[w,pf,c,p,b,z,actions],w!==wave);actions={};wave=w;nextBoard=t+(w===15?(t-start<9?.32:1.5):5)
  }
 }
 return {log,scan,count,finish(t,result){if(!closed){log(t,'end',result,true);closed=true}}}
}

const rows=[3,2,4,1,5]
const cols=(cs,rs=rows)=>cs.flatMap(c=>rs.map(r=>10*r+c))
function readBoard({plants,zombies}){
 const live=zombies.filter(t=>t.x>0&&t.x<10.5&&!t.z.gummed)
 const by=k=>plants.filter(v=>v.k===k)
 const danger=r=>live.filter(t=>t.r===r).reduce((sum,t)=>sum+(t.giant?6:1+Math.min(3,t.hp/600))*(t.x<5.6?6:t.x<7?3:1),0)
 const order=rows.slice().sort((a,b)=>danger(b)-danger(a))
 return {live,by,danger,order}
}

const celery='celerystalker',bonk='bonkchoy'
function cabinet(t){
 return !!t&&!t.dead&&(t.objdataOwn?.JamStyle==='jam_8bit'||t.Tomb_Type_Data?.TombstoneBasedOn==='eightiesarcadecabinet'||t.ID===29)
}
function frontCell(cell,r,c){
 while(c>1&&cabinet(cell(r*10+c-1)?.tombstone))c--
 return r*10+c-1
}
function cargo(o){
 const want=o?.rail&&o.cart
 return want&&o.getAllPlants(false).find(q=>[bonk,celery].includes(type(q.Plant_Type))&&!q.dead)
}
function slide(cell,p,row){
 const o=cell(p),dir=Math.sign(row-Math.floor(p/10)),next=cell(p+dir*10),cart=o?.cart
 if(!dir||!cart||!next?.rail||next.cart||next.occupied||next.haveTomb||next.tombstone||!cart.canMoveToLnC?.(next))return false
 if(o.rail?.group&&!o.rail.group.includes(next.rail))return false
 if(dir<0)cart.moveUp()
 else cart.moveDown()
 return next.cart===cart
}
// Recheck the actual leading cabinet at the push animation event. Never
// cancel the animation or change damage. Only normal cart and food actions.
function guardPush(z,cell,ui,food,s){
 if(!z||z.dead||z.hypnotized||z.reversed||!s||s.done||!s.a?.gameStarted||s.a.paused||ui?.paused)return
 const b=z.icecubeToPush?.()
 if(!b||!cabinet(b))return
 const r=b.lIndexReal+1,c=b.cIndexReal+1
 if(!(r>=1&&r<=5&&c>=2&&c<=11))return
 const p=frontCell(cell,r,c),o=cell(p)
 s.impact={p,o}
 s.rec?.log(s.a.gamedTime||0,'push',[r,c,p,o?.getAllPlants().map(q=>type(q.Plant_Type))]);
 if(!o||p%10===0||!o.getAllPlants().length||o.getAllPlants().some(q=>q.invincible||q.fooding))return
 const canStep=rr=>rr>=1&&rr<=5&&(p%10===5||(p%10===8&&(r<=2?rr<=2:rr>=4)))&&!s.blocked?.has(rr*10+p%10)
 if(cargo(o)){
  for(const rr of [r-1,r+1])if(canStep(rr)&&slide(cell,p,rr)){s.hold??={};s.hold[p%10===5?5:r<3?1:4]=(s.a.gamedTime||0)+.65;return}
 }
 // With both lanes threatened, prefer the invulnerable animation.
 // Otherwise take the other track even if a later push is possible.
 if(s.pending&&ui?.index===8&&ui.currentFreeCF===s.pending.cf){
  ui.tryChangingIndex(-1);s.pending=null
 }
 if(ui?.index===-1&&food?.plantFoodNum>0&&o.foodable?.()&&o.getAllPlants().some(q=>q.foodable&&!q.fooding&&!q.leapTween&&!q.sheepend&&type(q.Plant_Type)!=='pumpkin')){
  o.plantfood();s.rec?.log(s.a.gamedTime||0,'guardFood',p)
  if(o.getAllPlants().some(q=>q.invincible||q.fooding))return
 }
 if(cargo(o)){
  const possible=[r-1,r+1].filter(rr=>rr>=1&&rr<=5&&(p%10===5||(p%10===8&&(r<=2?rr<=2:rr>=4))))
  possible.sort((x,y)=>Number(s.due?.has(x*10+p%10))-Number(s.due?.has(y*10+p%10)))
  for(const rr of possible)if(slide(cell,p,rr)){s.hold??={};s.hold[p%10===5?5:r<3?1:4]=(s.a.gamedTime||0)+.35;return}
 }
}
function safeCard(cell,p,k,s){
 const o=cell(p)
 if(!o||s.blocked?.has(p))return false
 if(k==='pumpkin'){
  const q=cargo(o)
  return !!q&&type(q.Plant_Type)===(p%10===5?bonk:celery)
 }
 if(k===celery||k===bonk)return !!o.cart&&p%10===(k===celery?8:5)&&!cargo(o)
 return true
}
function survey(cell,zombies,s){
 const blocks=[],blocked=new Set(),pushers=[],hot=[]
 for(const r of rows){
  const lane=cell(10*r+1).inLane
  const seen=new Set()
  function record(b,c){
   if(!b||b.dead||seen.has(b)||c<1||c>11)return
   seen.add(b)
   const cab=cabinet(b)
   blocks.push({r,x:c,hp:b.health||600,block:true,cab,b})
   if(!cab)return
   const p=frontCell(cell,r,c)
   if(p%10>0&&p%10<=9&&Math.floor(p/10)===r)blocked.add(p)
  }
  for(let c=1;c<=9;c++)record(cell(r*10+c).tombstone,c)
  for(const b of lane.tombPool?.(2)||[])if(!b.hypnotized)record(b,b.cIndexReal+1)
 }
 for(const t of zombies){
  if(!t.k.includes('eighties_arcade')||t.z.reversed)continue
  const b=t.z.icecubeToPush?.()
  const group=blocks.filter(u=>u.r===t.r&&u.cab&&u.x<=t.x+.65&&u.x>=t.x-3)
  const lead=group.find(u=>u.b===b)||group[0]
  if(!lead)continue
  const p=frontCell(cell,t.r,lead.x)
  if(p%10===0||Math.floor(p/10)!==t.r)continue
  const danger={...t,p,imminent:!!b||!!t.z.switching,plant:!!cell(p)?.getAllPlants().length}
  pushers.push(danger)
  if(danger.plant)hot.push(danger)
 }
 hot.sort((a,b)=>Number(b.imminent)-Number(a.imminent)||a.p%10-b.p%10)
 if(zombies.length)s.due=new Set(pushers.filter(t=>t.imminent).map(t=>t.p))
 s.blocked=blocked
 return {blocks,blocked,pushers,hot}
}
function shootAt(a,holly,p,delay=.6){
 const {ui,cell,s,time}=a
 if(time<(s.shotAt||0)||s.until['aim'+p]>time||!cell(p)||ui.index!==-1)return false
 const v=holly.filter(v=>!v.q.fooding&&v.q.baseLocatable?.()&&v.q.sniperPlantLocatable?.()).sort((x,y)=>x.q.leftPrj-y.q.leftPrj)[0]
 const q=v?.q
 if(!q?.specialPlantOnMouseDown?.()||ui.index!==-4||ui.currentSniperPlant!==q)return false
 try{q.trigger(cell(p));s.rec?.log(time,'shot',[v.p,p]);s.shotAt=time+delay;s.until['aim'+p]=time+1.12}
 finally{if(ui.index===-4&&ui.currentSniperPlant===q)ui.tryChangingIndex(-1)}
 return true
}
function play(a){
 const {use,feed,pf,cell,plants,carts,time,s,wave,ready}=a
 const {by,live,order,danger}=readBoard(a)
 const holly=by(H),boxer=by(bonk).find(v=>v.c===5),sticks=by(celery).filter(v=>v.c===8)
 const shell=p=>by('pumpkin').find(v=>v.p===p)
 const {blocks,blocked,pushers,hot}=survey(cell,a.zombies,s)
 if(s.wave!==wave){s.wave=wave;s.started=time;s.burst=new Set()}
 s.hold??={}
 const dt=time-s.started
 const final=wave===15
 const rearThreat=t=>t.x>=2.3&&t.x<=4.65
 const ambush=live.filter(rearThreat)
 const imp=t=>t.k==='beach_imp'&&t.x>=3.35&&t.x<=4.65
 const onPea=t=>imp(t)&&(t.r===2||t.r===4)
 const dangerImp=ambush.filter(onPea)
 const center=wave===14&&s.a.NextWaveCountdown===Infinity||final&&(dt<5.6||dangerImp.length>0||boxer?.q.fooding)
 const key=v=>v.c===5?5:v.r<3?1:4
 const moved=new Set(),roads=new Map()
 const safe=(r,c)=>r>=1&&r<=5&&!blocked.has(10*r+c)&&!cell(10*r+c).tombstone
 const edgeDanger=r=>!safe(r,8)||a.zombies.some(t=>t.r===r&&t.k.includes('eighties_arcade')&&t.x>9.3&&!blocks.some(b=>b.cab&&b.r===r&&b.x<=8))
 const step=(v,r,urgent=false,reason='lane')=>{
  if(!v||v.r===r||moved.has(v.p)||(!urgent&&time<(s.hold[key(v)]||0)))return false
  const id=key(v),dir=Math.sign(r-v.r),last=s.travel?.[id]
  if(!urgent&&last&&last.dir!==dir&&time-last.time<(id===5?1.18:1.65))return false
  const to=v.r+Math.sign(r-v.r)
  if(!safe(to,v.c)||!slide(cell,v.p,to))return false
  s.rec?.log(time,'route',[v.p,to*10+v.c,r,reason])
  s.travel??={};s.travel[id]={time,dir}
  moved.add(v.p);roads.set(v.p,to);s.hold[key(v)]=time+(urgent?.55:v.c===5?.14:1.25)
  return true
 }
 const boost=(v,rescue=false)=>{
  if(!rescue&&wave>=10&&!final&&pf<=1)return false
  if(!pf||time<(s.nextPF||0)||!v||moved.has(v.p)||v.q.fooding||!feed(v))return false
  s.nextPF=time+2.4
  return true
 }
 const lane=r=>live.filter(t=>t.r===r)
 const anchor=r=>cell(r*10+6).getAllPlants().find(q=>type(q.Plant_Type).startsWith('hollybarrierleaf'))
 // The rails change Y only. Project the same plant and attack rectangles
 // onto either lane; never use a different attack range just after a move.
 const cross=(a,b,fallback)=>{
  const x=a?.prjX?.(),y=b?.prjX?.()
  return x&&y?x.x<=y.y&&x.y>=y.x:fallback
 }
 const contact=(t,v,body=v.q.bodyRec)=>!t.z.surfing&&!t.z.dirtSpawning&&
  cross(body,t.z.plantDetectorRec,t.x>=v.c-.46&&t.x<=v.c+.72)
 const prey=(t,v)=>!t.z.invincible&&!t.z.surfing&&!contact(t,v)&&
  cross(v.q.detector,t.z.bodyRecForShooter,t.k==='mech_cone'?t.x>=5.99&&t.x<7.55:t.x>=6.16&&t.x<=7.41)
 const edge=carts.filter(v=>v.c===8)
 const other=r=>({1:2,2:1,4:5,5:4})[r]
 const work=(r,v,cover)=>{
  const ts=lane(r),victims=ts.filter(t=>prey(t,v)),tomb=cell(10*r+7).tombstone
  const cab=cabinet(tomb),back=!!victims.length
  const hit=ts.filter(t=>contact(t,v,cover?.q.bodyRec||v.q.bodyRec)).length
  const soon=ts.some(t=>!t.z.surfing&&t.x>=8.5&&t.x<9.12)
  const task=back||!!tomb&&!tomb.hidden
  return {hit,soon,task,cab,held:back&&!!anchor(r)}
 }
 for(const car of edge){
  const r=car.r,alt=other(r),v=sticks.find(v=>v.r===r)
  if(v?.q.fooding)continue
  if(!v){
   if(cell(car.p).tombstone)continue
   if((edgeDanger(r)||wave===4&&(r===2||r===5))&&!edgeDanger(alt))step(car,alt,true,'park')
   continue
  }
  if(edgeDanger(r)){
   if(!edgeDanger(alt))step(car,alt,true,'cabinet')
   continue
  }
  const cover=shell(v.p),here=work(r,v,cover),there=work(alt,v,cover)
  const weak=!cover||cover.q.health<Math.max(650,here.hit*320)
  const trapped=edgeDanger(alt)
  const exposed=here.hit&&(cover||!v.q.c_hidden)
  if(exposed&&weak){
   if(!trapped&&!there.hit&&!there.soon)step(v,alt,true,'save')
   else if(!cover&&v.q.health<300&&boost(v,true))return
   continue
  }
  if(trapped)continue
  // Let approaching enemies pass C8. Hold the backstab until the target
  // leaves the detector, unless the alternate lane is about to be crushed.
  if(here.task)continue
  if(there.hit||there.soon&&!there.task)continue
  if(there.task){
   step(v,alt,false,there.cab?'break':there.held?'pinned':'backstab')
  }else if((exposed||here.soon&&cover)&&!there.soon){
   step(v,alt,false,'let-pass')
  }
 }
 const targets=live.concat(blocks)
 const zone=r=>targets.filter(t=>Math.abs(t.r-r)<=1&&cross(boxer?.q.foodDetecter,t.z?.bodyRecForShooter||t.b?.bodyRec,t.x>=3.4&&t.x<=6.64))
 const active=boxer&&(boxer.q.fooding||time<(s.comboUntil||0))
 let wantPF=false
 if(boxer){
  const reachable=r=>{
   if(r===boxer.r)return true
   const d=Math.sign(r-boxer.r)
   for(let x=boxer.r+d;x!==r+d;x+=d)if(!safe(x,5))return false
   return true
  }
  const avail=rows.filter(reachable)
  const shield=shell(boxer.p)
  const canStop=shield&&(shield.q.health??4000)>240
  const surf=t=>t.k.includes('surfer')&&t.z.bdHealth!==0
  const dx=cell(12).node.worldPosition.x-cell(11).node.worldPosition.x
  const stab=t=>{
   const x=t.z.stabPoint?.worldPosition?.x
   return Number.isFinite(x)?1+(x-cell(11).node.worldPosition.x)/dx:t.x-.65
  }
  const held=t=>{
   if(surf(t)||t.x<6.28||t.x>7.55)return false
   const hp=anchor(t.r)?.health||0
   if(hp<300)return false
   const guard=sticks.find(v=>(roads.get(v.p)||v.r)===t.r)
   return hp>800||guard&&prey(t,guard)&&hp>Math.min(750,t.hp*.35)
  }
  const urgent=t=>[2,4].includes(t.r)&&t.x<5.65&&t.x>3.2&&!t.block
  const assignment=r=>{
   const ts=lane(r),hit=ts.some(t=>contact(t,boxer,shield?.q.bodyRec||boxer.q.bodyRec))
   const board=canStop&&ts.some(t=>surf(t)&&t.x<=6.75&&t.x>=4.6&&
     (Math.abs(stab(t)-5)<.68||t.z.switching||t.x<6.3))
   const exposed=ts.some(urgent)
   const approaching=ts.filter(t=>t.x>=4.35&&t.x<=6.95&&!held(t))
   const behind=ts.some(t=>t.x<4.35&&t.x>=2.95)
   const collision=hit&&canStop
   const pressure=approaching.reduce((n,t)=>n+Math.min(1600,t.hp),0)
   const inRange=ts.some(t=>!held(t)&&cross(boxer.q.detector,t.z.bodyRecForShooter,Math.abs(t.x-5)<2.08))
   const obstacle=blocks.some(t=>t.r===r&&Math.abs(t.x-5)<1.55)
   const rank=exposed?7:board?6:collision?5:behind?4:pressure?3:obstacle?2:inRange?1:0
   return {r,rank,pressure,hit,board,exposed,reason:['idle','punch','clear','intercept','rear','block','surf','pea'][rank]}
  }
  const jobs=avail.map(assignment),here=jobs.find(j=>j.r===boxer.r)
  const compare=(x,y)=>y.rank-x.rank||Number(y.r===boxer.r)-Number(x.r===boxer.r)||Number(y.r===3)-Number(x.r===3)||y.pressure-x.pressure||Math.abs(x.r-boxer.r)-Math.abs(y.r-boxer.r)
  let dest=jobs.sort(compare)[0]
  const old=jobs.find(j=>j.r===s.job?.r)
  if(old&&old.rank>=dest.rank&&old.rank&&time<s.job.until)dest=old
  // Estimate damage that can actually land, capped by the HP of each victim.
  // A lone drifting cabinet is not a reason to spend a bean.
  const combo=r=>{
   const victims=zone(r).filter(t=>!t.z?.invincible&&(!t.block||t.cab||t.x===5))
   const mass=victims.reduce((n,t)=>n+Math.min(t.hp,1500),0)
   const risk=victims.some(t=>urgent(t)&&t.hp>=500&&t.x<=5.15)
   const jam=victims.some(t=>t.cab&&t.x===6)&&victims.some(t=>!t.block&&t.hp>=500)
   return {r,mass,risk,jam,count:victims.length,value:mass+(risk?2200:0)+(jam?600:0)}
  }
  const best=avail.map(combo).sort((x,y)=>y.value-x.value||Math.abs(x.r-boxer.r)-Math.abs(y.r-boxer.r))[0]
  const spare=pf>1||wave<10||final
  const rich=best.count>=3&&best.mass>=2000&&(wave>=9||pf>1)
  const spend=pf&&spare&&time>=(s.nextPF||0)&&(best.risk||rich||best.jam&&pf>1)
  if(center&&reachable(3)&&safe(3,5)){
   if(boxer.r!==3)step(boxer,3,true,'final')
   else wantPF=final&&!active&&ambush.some(t=>imp(t)&&Math.abs(t.r-3)<=1)
  }else if(blocked.has(boxer.p)&&!active){
   const escape=jobs.filter(j=>Math.abs(j.r-boxer.r)===1).sort(compare)
   if(escape.length)step(boxer,escape[0].r,true,'cabinet')
   else wantPF=true
  }else if(!active){
   if(spend&&(best.r===boxer.r||!here.board&&!here.exposed&&(!here.hit||!canStop||best.risk))){
    if(best.r===boxer.r)wantPF=true
    else step(boxer,best.r,false,'combo')
   }else if(dest.r!==boxer.r&&dest.rank>0&&(dest.rank>1||Math.abs(dest.r-boxer.r)===1)){
    const locked=s.job?.r===boxer.r&&time<s.job.until&&here.rank>=2
    const urgentSwitch=dest.rank>=6&&dest.rank>here.rank
    const keep=here.board||here.hit&&canStop||here.rank>=3&&dest.rank<=here.rank+1||
      (locked||boxer.q.bonking&&here.rank)&&dest.rank<6
    if(urgentSwitch||!keep){
     if(step(boxer,dest.r,urgentSwitch,dest.reason))s.job={r:dest.r,until:time+2.75}
    }
   }
  }

 }
 const guards=[boxer,...sticks].filter(v=>v&&!moved.has(v.p))
 const ammo=holly.reduce((n,v)=>n+(v.q.leftPrj||0),0)
 const empty=holly.filter(v=>v.q.leftPrj===0&&!v.q.shooting&&!v.q.fooding)
 const reserve=final?0:wave>=13?3:wave>=9?2:wave>=7?1:0
 const enough=ammo>reserve
 const aim=(p,delay=.52,rescue=false)=>{
  if(!ammo||(!enough&&!rescue)||blocked.has(p)||cell(p)?.tombstone)return false
  const row=Math.floor(p/10)
  const o=cell(p)
  if(o.rail&&!o.cart||o.getAllPlants().some(q=>!type(q.Plant_Type).startsWith('hollybarrierleaf')))return false
  if(!rescue&&p%10>=6&&blocks.some(b=>b.cab&&b.r===row&&b.x>p%10))return false
  if(cell(p).getAllPlants().some(q=>type(q.Plant_Type).startsWith('hollybarrierleaf')&&q.health>350))return false
  return shootAt(a,holly,p,delay)
 }
 if(wantPF&&boost(boxer)){s.comboUntil=time+2.85;return}
 if(final&&dangerImp.length&&!active&&(!boxer||blocked.has(35)||boxer.r!==3&&dt>1.8)){
  const victim=by('threepeater').filter(v=>dangerImp.some(t=>t.r===v.r)).sort((x,y)=>x.q.health-y.q.health)[0]
  if(boost(victim))return
 }
 // Launch onto the two rear squares before a new endurian occupies either.
 if(final&&ambush.length){
  const arrivals=ambush.filter(t=>t.x<3.55||!imp(t)||!active||Math.abs(t.r-3)>1)
  const groups=[2,4].map(r=>({r,ts:arrivals.filter(t=>Math.abs(t.r-r)<=1)})).sort((x,y)=>y.ts.length-x.ts.length)
  for(const {r,ts} of groups){
   if(!ts.length||s.burst.has(r))continue
   if(ts.every(t=>t.r===3)&&s.burst.size)continue
   if(aim(10*r+3,.18,true)){s.burst.add(r);return}
  }
  if(!ammo&&!active&&(!boxer||!pf||dt>=1.65||!by('threepeater').length)&&boost(empty[0]||holly[0]))return
 }
 const pendingRear=final&&dt<3.4
 // Intercept on an open square in splash range, never on an empty rail.
 // A driver approaching a planted square has a full push animation before
 // impact. Waiting until the cabinet has already moved cannot save the plant.
 const threat=hot.find(t=>!moved.has(t.p)&&t.x<10.1&&
   (t.imminent||t.x<8.95||t.p%10<=5))||(!pendingRear&&pushers.find(t=>t.imminent&&t.p%10<=5))
 if(threat&&!(s.until['push'+threat.r]>time)){
  const c=Math.min(9,Math.max(1,Math.round(threat.x)))
  const rescue=threat.plant&&threat.p%10<=5
  const candidates=[c,c+1,c-1].filter(x=>x>=1&&x<=9&&Math.abs(x-threat.x)<1.42)
  for(const r of [threat.r,...rows.filter(r=>Math.abs(r-threat.r)===1)]){
   for(const x of candidates)if(aim(10*r+x,.55,rescue)){
    s.until['push'+threat.r]=time+2.15;return
   }
  }
 }
 if(use('lilypad',[24,44]))return
 if(!boxer&&use(bonk,carts.filter(v=>v.c===5).map(v=>v.p)))return
 if(use(celery,edge.filter(v=>!moved.has(v.p)&&!(wave===4&&(v.r===2||v.r===5)&&!edgeDanger(other(v.r)))&&!edgeDanger(v.r)&&!cargo(cell(v.p))).map(v=>v.p)))return
 if(use('pumpkin',guards.filter(v=>!shell(v.p)).map(v=>v.p)))return
 const repair=guards.filter(v=>shell(v.p)).sort((x,y)=>shell(x.p).q.health-shell(y.p).q.health)
 if((guards.length===3||wave>=13)&&use('pumpkin',repair.map(v=>v.p)))return
 if(use(H,empty.map(v=>v.p)))return
 const lanes=[2,4,1,5,3].sort((x,y)=>danger(y)-danger(x))
 if(!holly.length&&use(H,cols([2],lanes)))return
 if(wave===9&&dt>=.62&&dt<4){
  const arrivals=live.filter(t=>Math.abs(t.x-7)<=1.52)
  for(const r of [2,4]){
   if(s.burst.has(r)||arrivals.filter(t=>Math.abs(t.r-r)<=1).length<2)continue
   if(aim(10*r+7,.18)){s.burst.add(r);return}
  }
 }
 const exposed=live.filter(t=>[2,4].includes(t.r)&&t.x>=3.6&&t.x<=5.8)
 for(const t of exposed){
  if(final&&imp(t)&&active)continue
  if(pendingRear&&t.x<=4.65)continue
  if(t.k.includes('surfer')||t.hp>=300||t.x<=4.9){
   const r=t.r
   if(aim(r*10+(t.x>4.8?6:3),.55,t.x<=4.8))return
   if(!ammo&&!active&&(t.x<=4.95||t.z.switching)&&boost(by('threepeater').find(v=>v.r===r)))return
  }
 }
 if(use('repeater',cols([1,2],lanes.filter(r=>!by('repeater').some(v=>v.r===r))).concat(cols([1,2],lanes))))return
 if(use(H,cols([2],lanes)))return
 if(use('endurian',cols([3,4],order).filter(p=>!(s.until['aim'+p]>time)&&!(pendingRear&&[23,43].includes(p)))))return
 if(ready[H]&&holly.length>=2&&ammo<=reserve&&use(H,holly.filter(v=>v.q.leftPrj<3&&!v.q.shooting).sort((x,y)=>x.q.leftPrj-y.q.leftPrj).map(v=>v.p)))return
 if(pendingRear)return
 if(wave===9&&dt<1.65)return
 if(enough)for(const v of sticks){
  const r=roads.get(v.p)||v.r,p=r*10+6
  if(cell(p).tombstone||cell(p).getAllPlants().length||lane(r).some(t=>t.k.includes('eighties_arcade')&&t.x>6.7&&blocks.some(b=>b.cab&&b.r===r&&b.x>=7)))continue
  if(lane(r).some(t=>t.x>=6.65&&t.x<8.65&&!t.z.surfing&&t.hp>=350&&(!contact(t,v)||moved.has(v.p)))&&aim(p,.35))return
 }
 for(const t of live){
  if(t.x>8.3||final&&imp(t)&&active)continue
  const r=t.r,guard=sticks.find(v=>(roads.get(v.p)||v.r)===r)
  const leaf=anchor(r),mouths=lane(r).filter(v=>v.x>=6&&v.x<=7.35)
  if(leaf&&guard&&prey(t,guard)&&mouths.length===1&&(leaf.health||0)>120+t.hp*.42)continue
  if(t.k.includes('surfer')&&t.z.surfing&&t.x>5.8)continue
  if(t.x<4.5||enough&&(t.x<5.55||t.x<7.35&&(t.k==='mech_cone'||mouths.length>=2||t.k.includes('surfer')))){
   const p=r*10+(t.x<4.5?3:6)
   if(!cell(p).tombstone&&aim(p,.75))return
  }
 }
 // New cards should refill a partly spent knight only when normal reloads
 // are unavailable and the belt is backing up.
 if(ready[H]&&a.beltCards.length>=2)use(H,holly.filter(v=>v.q.leftPrj===1&&!v.q.shooting).map(v=>v.p))
}
