const pea = 'vamporcini'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===1 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===pea &&
    l.StageModule==="RTID(FallsStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[Vamporcini1]',className,String(e));if(s)s.warned=true}}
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
 const farm=n===1?'sunshroom':'sunflower',count=plants.filter(v=>v.k===farm).length
 const caps=plants.filter(v=>v.k===pea)
 const clock=s.a.gamedTime??now/1000
 const tracks=s.tracks??=new WeakMap()
 const bird=t=>t.k.includes('chicken')&&!t.k.includes('farmer')
 const busy=v=>v.q.absorbing||v.q.absorbStartable||v.q.fooding||v.q.damagable===false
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
   paid+=40*seconds(v,t,left,q.absorbing?0:.45)
  }
  t.need=t.hp-paid
  if(t.need<=0)continue
  t.weight=(bird(t)?10:t.k.includes('farmer')?2.6:1)*(t.x<3.8?8:t.x<5.4?3:1)
  threats.push(t)
 }
 const danger=threats.some(t=>bird(t)||t.x<5.2)
 const live=threats.filter(t=>t.x<=(n===1?7.65:8.55)||bird(t))
 function value(v,life){
  let score=0,trigger=false
  for(const t of threats){
   const sec=seconds(v,t,life,.45)
   if(sec<=0)continue
   if(near(v,t))trigger=true
   const ratio=Math.min(1,40*sec/t.need)
   score+=t.weight*((ratio>=1?2:0)+ratio+0.15*Math.min(1,sec/6)+
    (v.r===t.r?.13:0)-.12*Math.abs(t.x-v.c-(bird(t)?1.25:.83)))
  }
  return trigger?score:0
 }
 const ranked=caps.filter(v=>!busy(v)).map(v=>({v,score:value(v,10)})).sort((a,b)=>b.score-a.score)
 const best=ranked[0]
 if(best?.score>0&&(danger||best.score>=8||pf>=3||!ready[pea]&&n===3)&&feed(best.v))return
 if(n===1&&pf&&(danger||threats.length>=7)&&feed(plants.filter(v=>v.k==='threepeater').sort((a,b)=>Math.abs(a.r-3)-Math.abs(b.r-3))[0]))return
 const reserve=n===3&&threats.length&&threats[0].x<9.2&&count>0?100:0
 if(!danger&&count<5&&(!reserve||sun>=reserve+50)&&use(farm,cols([4])))return
 if(live.length&&ready[pea]){
  const choices=[]
  for(const r of [2,4,3,1,5])for(let c=8;c>=1;c--){
   const score=value({r,c},6)
   if(score>0)choices.push({p:r*10+c,score})
  }
  choices.sort((a,b)=>b.score-a.score)
  if(use(pea,choices.map(v=>v.p)))return
 }
 if(n===1){
  const lines=[...new Set([...threats.map(t=>t.r),...rows])]
  const empty=lines.filter(r=>!plants.some(v=>v.r===r&&v.k==='kernelpult'))
  if(count>=4&&use('threepeater',[22,42,32,23,43,33,12,52]))return
  if(empty.length&&use('kernelpult',empty.map(r=>r*10+1)))return
  if(sun>=350&&use('kernelpult',cols([1,3,2])))return
 }else if(live.length){
  const t=live.find(bird)||live[0],c=Math.max(1,Math.min(9,Math.floor(t.x)))
  const ps=[c,c-1,c+1].filter(v=>v>=1&&v<=9).map(v=>10*t.r+v)
  if((danger||live.length>=2)&&!t.z.freeze&&use('stallia',ps))return
  if(!t.z.freeze&&use('iceburg',ps))return
 }
 if(count<10&&(!reserve||sun>=reserve+50))use(farm,cols(n===1?[4,5]:[4,3]))
}
