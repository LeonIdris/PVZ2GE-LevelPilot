const pea = 'vamporcini'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===3 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===pea &&
    l.StageModule==="RTID(HalloweenStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[Vamporcini3]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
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
  s.at=now+16
  const ui=board?.[0]?.[0]?.UIInGame
  if(a.gameLost||a.gameWon||a.gameOver){
   s.done=true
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
   if(!o)return false
   if(o.occupied||o.plantSpawning||o.sheep||o.slider||o.rail&&!o.cart)return false
   if(o.tombstone)return false
   if(o.getAllPlants().length)return false
   return o.putPlantTypeAvailable(true,k,true,false)
  }
  const selected=()=>ui.currentCF
  const plants=[], zombies=[], ready={}, carts=[], ice=[]
  for(const [i,cf] of (ui.cards?.CFs||[]).entries()){
   if(cf?.ca?.getSelectable()&&!ready[type(cf.Type)])ready[type(cf.Type)]={cf,i}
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
    if(!Number.isFinite(x)||x<-.5||x>13)continue
    const hp=z.health??190
    zombies.push({r,x,k,hp,z})
   }
  }
  zombies.sort((a,b)=>a.x-b.x)
  if(s.pending){
   const {p,cf,i,k,target}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{if(target&&(target.dead||target.hypnotized||target.changeLaneTween||target.sandStormTween||target.chiliStun>0||!cell(p).inLane.zombiePool().includes(target)))return
    if(open(p,k))cell(p).PlaceUIPlant()}
    finally{if(ui.index===i&&selected(i)===cf)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
  const pf=food?.plantFoodNum||0
  function use(k,ps,target){
   if(!ready[k])return false
   for(const p of ps){
    if(s.until[p]>now||!open(p,k))continue
    const {cf,i}=ready[k]
    s.until[p]=now+390
    ui.tryChangingIndex(i)
    if(ui.index!==i||selected(i)!==cf)return false
    s.pending={p,k,i,cf,target}
    return true
   }
   return false
  }
  function feed(v){
   if(!v||!pf||now<s.boost)return false
   const {q,p}=v
   if(!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false).length!==1)return false
   cell(p).plantfood()
   s.boost=now+1550
   return true
  }
  play({n,s,now,cell,plants,zombies,carts,ice,use,feed,sun,pf,ready,wave:a.currentWave})
 })
}
function play({n,s,now,plants,zombies,use,feed,sun,pf,ready,wave}){
 const rows=[3,2,4,1,5],cols=cs=>cs.flatMap(c=>rows.map(r=>10*r+c))
 const farm='sunflower',count=plants.filter(v=>v.k===farm).length
 const copying=v=>v.k==='imitater'||type(v.q.willImitateType)===pea
 const caps=plants.filter(v=>v.k===pea||copying(v))
 const clock=s.a.gamedTime??now/1000
 const tracks=s.tracks??=new WeakMap()
 const bird=t=>t.k.includes('chicken')&&!t.k.includes('farmer')
 const busy=v=>copying(v)||v.q.absorbing||v.q.absorbStartable||v.q.fooding||v.q.damagable===false
 const near=(v,t)=>Math.abs(v.r-t.r)<=1&&Math.abs(v.c-t.x)<=1.48
 const seconds=(v,t,duration,delay)=>{
  if(Math.abs(v.r-t.r)>1)return 0
  const dx=t.x-v.c
  if(dx< -1.48||dx>1.48&&t.speed===0)return 0
  if(!t.speed)return duration
  const start=Math.max(delay,(dx-1.48)/t.speed)
  const end=(dx+1.48)/t.speed
  return Math.max(0,Math.min(end,duration+delay)-start)
 }
 const threats=[]
 for(const t of zombies){
  const last=tracks.get(t.z)
  let speed=last?.speed??(bird(t)?2:.185)
  if(!last||clock-last.time>=.35){
   if(last&&clock-last.time<2){
    const measured=(last.x-t.x)/(clock-last.time)
    if(measured>=0&&measured<3)speed=measured
   }
   tracks.set(t.z,{time:clock,x:t.x,speed})
  }
  t.speed=t.z.freeze>0||t.z.stun>0?0:speed
  if(t.x>10.4)continue
  let paid=0
  for(const v of caps){
   if(!busy(v))continue
   const q=v.q
   if(q.absorbStartable&&!q.absorbing&&!near(v,t))continue
   const left=q.absorbing&&Number.isFinite(q.attackCD)?Math.max(0,q.attackCD):q.fooding?10:6
   paid+=40*seconds(v,t,left,q.absorbing?0:copying(v)?1.8:.45)
  }
  t.need=t.hp-paid
  if(t.need<=0)continue
  t.weight=(bird(t)?10:t.k.includes('farmer')&&t.z.haveChicken!==false?2.6:1)*(t.x<3.8?8:t.x<5.4?3:1)
  threats.push(t)
 }
 const danger=threats.some(t=>bird(t)||t.x<5.2)
 const live=threats.filter(t=>t.x<=8.45||bird(t))
 function value(v,life,delay=.45){
  let score=0,trigger=false
  for(const t of threats){
   const sec=seconds(v,t,life,delay)
   if(sec<=0)continue
   if(near(v,t)&&t.x<=8.45||bird(t)&&near(v,t))trigger=true
   const ratio=Math.min(1,40*sec/t.need)
   score+=t.weight*((ratio>=1?2:0)+ratio+0.15*Math.min(1,sec/6)+
    (v.r===t.r?.13:0)-.12*Math.abs(t.x-v.c-(bird(t)?1.25:.83)))
  }
  return trigger?score:0
 }

 const held=s.held??=new WeakMap()
 const free=live.filter(t=>!(t.z.freeze>0||t.z.stun>0||held.get(t.z)>clock))
 const tile=t=>{
  const c=Math.max(1,Math.min(9,Math.floor(t.x)))
  return [c,c-1,c+1].filter(i=>i>=1&&i<=9).map(i=>10*t.r+i)
 }
 function stop(t){
  if(!t||!use('iceburg',tile(t)))return false
  held.set(t.z,clock+2)
  return true
 }
 // First wave: hold lane one while the pair in lanes three and four closes up.
 if(wave<=1&&!danger&&free.some(t=>t.r>=3)&&stop(free.find(t=>t.r===1)))return
 const readyCaps=ready[pea]
 const delay=readyCaps?.cf.isImitater?1.8:.45
 const ranked=caps.filter(v=>!busy(v)&&v.q.foodable&&!v.q.fooding)
  .map(v=>({v,score:value(v,10)})).sort((a,b)=>b.score-a.score)
 const best=ranked[0]
 if(best?.score>0&&(danger||wave>=12||pf>=3||best.score>=9||!readyCaps&&free.some(t=>t.x<6.4))&&feed(best.v))return
 // Reserve one planting while a group is closing. Do not starve the opening economy.
 const reserve=live.length&&count>=2?100:0
 if(!danger&&count<5&&(!reserve||sun>=reserve+50)&&use(farm,cols([3])))return
 const farmers=free.filter(t=>t.z.haveChicken!==false&&t.k.includes('farmer'))
 if(farmers.length&&delay>1&&!danger&&stop(farmers[0]))return
 if(free.length&&readyCaps){
  const choices=[]
  for(const r of [2,4,3,1,5])for(let c=8;c>=1;c--){
   const v={r,c}
   if(!free.some(t=>near(v,t)))continue
   let score=value(v,6,delay)
   if(score<=0)continue
   if(wave<=1&&!danger&&free.some(t=>t.r===3)&&free.some(t=>t.r===4)&&near(v,free.find(t=>t.r===3))&&near(v,free.find(t=>t.r===4)))score+=4
   // Prefer a first strike whose remaining targets fit in one more 3x3.
   const rest=free.filter(t=>!near(v,t))
   if(rest.length){
    const spread=key=>Math.max(...rest.map(t=>t[key]))-Math.min(...rest.map(t=>t[key]))
    if(spread('r')>2||spread('x')>2.9)score-=Math.min(score*.78,16)
   }
   if(r===2||r===4)score+=.18
   if(farmers.some(t=>near(v,t)&&t.x-c>=.45))score+=1
   choices.push({p:r*10+c,score})
  }
  choices.sort((a,b)=>b.score-a.score)
  const isolated=free.length===1&&!danger&&!farmers.length&&free[0].x>6.25
  if(isolated&&stop(free[0]))return
  if(choices.length&&(!isolated||free[0].x<7.15||wave>=12)&&use(pea,choices.map(v=>v.p)))return
 }
 if(free.length){
  const t=free.find(bird)||farmers[0]||free[0]
  if((danger||!readyCaps)&&stop(t))return
  if((danger||!readyCaps&&free.length>=2)&&clock>=(s.slowUntil??0)){
   const spots=cols([7,6,5,4,3,2,1,8]).map(p=>({p,hits:free.filter(z=>near({r:Math.floor(p/10),c:p%10},z))}))
    .filter(v=>v.hits.length).sort((a,b)=>b.hits.length-a.hits.length)
   if(use('stallia',spots.map(v=>v.p))){s.slowUntil=clock+2;return}
  }
 }
 if(count<10&&(!reserve||sun>=reserve+50))use(farm,cols([3,4]))
}
