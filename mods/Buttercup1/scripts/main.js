const H='hollyknight',G='gumnut'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===1 && l.PlantToIntroduce==="buttercup" && l.Name==='[EPIC_PLANT_LEVEL_NAME]' &&
    l.StageModule==="RTID(FallsStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 try{const db=ctx.services?.resolve('local.garden.modarchive')?.service?.api
 if(db?.put)Promise.resolve(db.put('local.buttercuppilot.level1','status','BC1READY|1.2.0|'+Date.now()+'|OK')).catch(()=>{})}catch{}
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[Buttercup1]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 try{
  watch('Buttercup',(q,event)=>{
   if(event?.name!=='Lob'||!s||s.done||s.flower!==q)return
   s.rec?.log(s.a.gamedTime,'lob',s.row)
  },'animationListener')
  watch('DarkJesterZombie',z=>{
   if(!s||s.done||!s.jesters?.has(z))return
   const r=s.jesters.get(z)
   s.rec?.log(s.a.gamedTime,'reflect',r,true)
  },'rotateStart')
 }catch{}
 watch('Square',a=>board=a.inLawnLnCs)
 watch('SunCount',a=>sun=+a.CurrentValue)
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
  if(!n){s=null;return}
  const now=Date.now()
  if(!s||s.done&&a.gameStarted&&!a.gameWon&&!a.gameLost&&!a.gameOver||s.a!==a||s.board!==board||s.n!==n)s={a,n,board,at:0,dialog:0,speed:0,boost:0,until:{}}
  if(now<s.at)return
  s.at=now+20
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
    try{if(open(p,k)){cell(p).PlaceUIPlant();s.rec?.log(a.gamedTime||0,'place',[k,p])}}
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
    if(s.until[p]>now||!open(p,k))continue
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
   if(q.leapTween||!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false,false,false).filter(q=>q.foodable).length!==1)return false
   cell(p).plantfood();s.rec?.log(a.gamedTime||0,'food',[v.k,p])
   s.boost=now+650
   return true
  }
  const state={s,now,ui,beltCards:belt?.getCards?.()||[],time:a.gamedTime??now/1000,cell,plants,zombies,carts,ice,use,feed,sun,pf,ready,wave:a.currentWave}
  try{s.rec?.scan(state)}catch{s.rec=null}
  play(state)
 })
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
function move({s,cell,time},v,target){
 if(!v||v.r===target||time<(s.moveAt||0))return false
 const tile=cell(v.p),cart=tile.cart,dir=Math.sign(target-v.r),dest=cell(v.p+dir*10)
 if(!cart||!dest?.rail||dest.occupied||dest.cart||!cart.canMoveToLnC?.(dest))return false
 if(tile.rail?.group&&!tile.rail.group.includes(dest.rail))return false
 if(dir<0)cart.moveUp()
 else cart.moveDown()
 if(dest.cart!==cart)return false
 s.moveAt=time+.16
 return true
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
  try{Promise.resolve(db.put('local.buttercuppilot.level1','trial.'+i%64,'BC1B|'+id+'|'+i+'|'+raw+'|BC1E')).catch(()=>{})}catch{}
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
   const prev=objs.get(v.q)
   if(!prev)log(t,'+', [v.k,v.p])
   else if(prev.p!==v.p&&v.k!=='pumpkin')log(t,'move',[v.k,prev.p,v.p])
  }
  for(const [q,v] of objs)if(!now.has(q))log(t,'-', [v.k,v.p])
  objs=now
  const cards=(a.ui.cards?.CFs||[]).map(cf=>type(cf.Type||cf.PF?.CODENAME)).join(',')
  if(cards!==deck){log(t,'belt',cards);deck=cards}
  if(w!==wave)start=t
  if(w!==wave||t>=nextBoard){
   const z=zombies.filter(v=>v.x<11).slice(0,32).map(v=>[v.r,Math.round(v.x*10),v.k.replace('beach_','').replace('eighties_',''),Math.round(v.hp),Math.round((v.z.butterStun||0)*10),+!!v.z.isEating,+!!v.z.rotating,v.z.caughtPrjs?.length||0])
   const c=carts.map(v=>v.p),b=[]
   for(let r=1;r<=5;r++)for(let x=1;x<=9;x++){
    const o=cell(10*r+x),m=o.tombstone
    if(m)b.push([10*r+x,m.ID,Math.round(m.health)])
   }
   const p=plants.filter(v=>v.k!=="spikeweed").map(v=>[v.p,v.k,Math.ceil(v.q.health),v.q.leftPrj??-1])
   log(t,'board',[w,pf,a.sun,p,b,z,c],w!==wave);actions={};wave=w;nextBoard=t+(zombies.length?2:5)
  }
 }
 return {log,scan,count,finish(t,result){if(!closed){log(t,'end',result,true);closed=true}}}
}

function play(a){
 const {s,use,cell,carts,zombies,plants,time,wave,pf,feed}=a
 const car=carts.find(v=>v.c===7)
 if(!car)return
 const flower=plants.find(v=>v.p===car.p&&v.k==='buttercup'),q=flower?.q
 const jest=zombies.filter(t=>t.k==='dark_juggler'&&!t.z.reversed&&t.x>6.23)
 const imps=zombies.filter(t=>t.k==='dark_imp'&&t.x>1.8&&t.x<6)
 s.jesters=new Map(jest.map(t=>[t.z,t.r]))
 s.flower=q;s.row=car.r
 const current=new Map()
 for(const t of jest){
  let job=s.jobs?.get(t.z)
  if(!job||job.r!==t.r||t.x>job.x+.6){
   job={r:t.r,id:(s.seq||0)+1}
   s.seq=job.id
   s.rec?.log(time,'spawn',[job.id,t.r,t.x])
  }
  job.x=t.x
  if(!job.done&&(t.z.rotating||t.z.caughtPrjs?.length)){
   job.done=true
   s.rec?.log(time,'caught',[job.id,t.r],true)
  }
  if(!job.done&&!job.missed&&t.x<6.5){
   job.missed=true
   s.rec?.log(time,'miss',[job.id,t.r],true)
  }
  current.set(t.z,job)
 }
 s.jobs=current
 const contact=t=>t.x>=6.5&&t.x<=7.75
 const waiting=jest.filter(t=>!current.get(t.z).done&&t.x>=6.5)
 const priority=t=>{
  const imp=imps.find(u=>u.r===t.r&&!(u.z.butterStun>0))
  return (t.x-7.63)/.3+(t.z.butterStun||0)+Math.abs(t.r-car.r)*.05-(imp?.x<4?.15:imp?.x<6?.08:0)
 }
 waiting.sort((x,y)=>priority(x)-priority(y))
 const here=waiting.find(t=>t.r===car.r&&contact(t))
 const next=here||waiting[0]
 if(!q&&use('buttercup',[car.p]))return
 const crisis=imps.find(t=>t.x<=3.08&&!t.z.butterStun&&t.hp>50)
 if(pf&&crisis&&feed(plants.find(v=>v.r===crisis.r&&v.k==='spikeweed')))return
 if(q?.fooding||q?.leapTween)return
 if(here)return
 const occupied=r=>jest.some(t=>t.r===r&&contact(t))
 let goal=next?.r
 if(!goal){
  if(!occupied(car.r))return
  const free=rows.filter(r=>!occupied(r)).sort((x,y)=>Math.abs(x-car.r)-Math.abs(y-car.r))
  goal=free[0]||otherRow(car.r)
 }
 if(goal===car.r)return
 if(occupied(car.r))s.moveAt=0
 if(move(a,car,goal))s.rec?.log(time,'route',[car.r,goal,next?'reflect':'clear'])
}
function otherRow(r){return r===1?2:r-1}
