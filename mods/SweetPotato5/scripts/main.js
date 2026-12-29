const potato = 'sweetpotato'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===5 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===potato &&
    l.StageModule==="RTID(PirateStage@LevelModules)" ? n : 0
}
function windTarget(zombies,r,reason){
 return zombies.some(({r:lane,k,x,z})=>{
  if(lane!==r||z.dead||z.hypnotized||z.displayed||z.swinging)return false
  if(reason==='burst')return k.includes('cannon')&&z.maxShootCount>0&&z.shotCount>=z.maxShootCount&&
   !z.shooting&&Number.isFinite(z.shootCD)&&z.shootCD<=.85
  if(z.iceblocked||z.gummed||z.changeLaneTween||x<=0)return false
  if(reason==='gull')return /pelican|seagull/.test(k)&&z.flying!==false
  return reason==='sea'&&r===3&&x<=5.5&&!z.flying&&!/cannon|pelican|seagull/.test(k)
 })
}
export function setup(ctx) {
 let live=true, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[SweetPotato5]',className,String(e));if(s)s.warned=true}}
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
   if(k===potato&&![34,21,41].includes(p))return false
   if(k==='sunbean'&&![2,4].includes(Math.floor(p/10)))return false
   const o=cell(p)
   if(!o)return false
   if(o.occupied||o.plantSpawning||o.sheep||o.slider||o.rail&&!o.cart)return false
   if(o.tombstone)return false
   if([22,24,42,44].includes(p))return false
   if(k==='spikerock'&&![35,26,46].includes(p))return false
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
    const hp=z.totalHealth?.()??z.health??190
    zombies.push({r,x,k,hp,z})
   }
  }
  zombies.sort((a,b)=>a.x-b.x)
  function reclaim(p,q){
   const tile=cell(p)
   if(!tile||tile.tombstone||tile.iceblock||tile.sheep||q.dead||q.endangered||q.invincible||q.fooding||
      q.shovelDropSun===false||!q.shovelable?.()||ui.indexLocked||ui.paused||ui.exitNextTick||ui.restartNextTick)return false
   const all=tile.getAllPlants()
   if(all.length!==1||all[0]!==q)return false
   if(s.pending&&ui.index===s.pending.i&&selected()===s.pending.cf){
    ui.tryChangingIndex(-1)
    s.pending=null
   }
   if(ui.index!==-1)return false
   ui.tryChangingIndex(-2)
   if(ui.index!==-2)return false
   try{tile.removePlant()}finally{if(ui.index===-2)ui.tryChangingIndex(-1)}
   if(tile.getAllPlants().includes(q))return false
   s.until[p]=Date.now()+550
   return true
  }
  const health=s.history??=new WeakMap()
  const clock=a.gamedTime??now/1000
  for(const v of plants){
   if(v.k!==potato)continue
   const q=v.q,prev=health.get(q)
   if(!prev||clock<prev.at||q.health>prev.hp)health.set(q,{at:clock,hp:q.health,dps:0})
   else if(clock-prev.at>=.25)health.set(q,{at:clock,hp:q.health,dps:Math.max(0,(prev.hp-q.health)/(clock-prev.at))})
   v.dps=health.get(q).dps
  }
  if(s.pending){
   const {p,cf,i,k,reason}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{
    if(k==='hurrikale'&&!windTarget(zombies,Math.floor(p/10),reason)){
     s.until['wind'+Math.floor(p/10)]=0
     return
    }
    if(open(p,k))cell(p).PlaceUIPlant()}
    finally{if(ui.index===i&&selected(i)===cf)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
  const pf=food?.plantFoodNum||0
  function use(k,ps,reason){
   if(!ready[k])return false
   for(const p of ps){
    if(s.until[p]>now||!open(p,k))continue
    const {cf,i}=ready[k]
    s.until[p]=now+390
    ui.tryChangingIndex(i)
    if(ui.index!==i||selected(i)!==cf)return false
    s.pending={p,k,i,cf,reason}
    return true
   }
   return false
  }
  function replace(v){
   const {p,q,k}=v,o=cell(p),card=ready[k]
   const rock=k==='spikerock'
   if(rock&&q.spikeLeft!==1)return false
   if(!card||!(rock?[35,26,46]:[34,21,41]).includes(p)||s.until[p]>now||s.replace||ui.index!==-1)return false
   if(sun<(card.cf.SUNCOST??(rock?250:150))||!card.cf.ca.getSelectable()||q.fooding||q.invincible||q.endangered)return false
   if(o.occupied||o.plantSpawning||o.plantCooling||o.slider||o.rail||o.cart||o.sheep||o.tombstone||
      !o.putPlantTypeAvailable(false,k,true,false))return false
   if(!reclaim(p,q))return false
   delete s.until[p]
   s.replace={p,k}
   refill()
   return true
  }
  function refill(){
   const {p,k}=s.replace,o=cell(p),card=ready[k]
   if(o.getAllPlants().length||o.tombstone||o.sheep){s.replace=0;return false}
   if(!card||!open(p,k)||!card.cf.ca.getSelectable())return false
   ui.tryChangingIndex(card.i)
   if(ui.index!==card.i||selected()!==card.cf)return false
   try{
    if(open(p,k))o.PlaceUIPlant()
   }finally{if(ui.index===card.i&&selected()===card.cf)ui.tryChangingIndex(-1)}
   if(o.getAllPlants().length||o.plantSpawning)s.replace=0
   return true
  }
  if(s.replace&&refill())return
  function feed(v){
   if(!v||!pf||now<s.boost)return false
   const {q,p}=v
   if(!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false).length!==1)return false
   cell(p).plantfood()
   s.boost=now+670
   return true
  }
  const windCard=ui.cards?.CFs?.find(cf=>type(cf?.Type)==='hurrikale')
  play({n,s,now,cell,plants,zombies,carts,ice,use,replace,reclaim,windCard,feed,sun,pf,ready,wave:a.currentWave})
 })
}
function play({s,cell,plants,zombies,use,replace,reclaim,windCard,feed,sun,pf,ready,wave}){
 const spot=p=>plants.find(v=>v.p===p)
 const lanes=[4,2],time=s.a.gamedTime??Date.now()/1000
 const live=zombies.filter(t=>t.x>0&&t.x<=10.4&&!t.z.swinging)
 const gull=t=>/pelican|seagull/.test(t.k)
 const barrel=t=>t.k.includes('barrel')
 const ground=live.filter(t=>!gull(t)&&!t.z.flying)
 const row=r=>live.filter(t=>t.r===r)
 const risk=r=>live.reduce((a,t)=>a+(t.r===r?1:Math.abs(t.r-r)===1&&t.x<6?.35:0)*
  (gull(t)?7:barrel(t)?5:1+Math.min(4,t.hp/400))*(t.x<=6.3?4:1),0)
 const order=lanes.sort((a,b)=>risk(b)-risk(a))
 const wind=(r,reason)=>{
  if(!windTarget(zombies,r,reason))return false
  if(s.until['wind'+r]>time||cell(r*10+1).inLane.hurrikaleBlowing?.())return false
  const price=windCard?.SUNCOST??100
  const ca=windCard?.ca
  if(!ready.hurrikale&&ca&&!ca.cooling&&!ca.disallowed&&sun<price){
   if(s.windWait>time)return true
   const spent=plants.filter(v=>v.k===potato&&v.q.health>0&&
    (v.q.health<=(v.q.toughness||4000)*.25||v.q.health<=(v.q.toughness||4000)*.30&&v.dps>0&&v.q.health/v.dps<=2))
    .sort((a,b)=>a.q.health-b.q.health)
   for(const v of spent)if(reclaim(v.p,v.q)){
    s.windWait=time+1.5
    s.windRow=r
    s.windReason=reason
    return true
   }
  }
  if(!use('hurrikale',[3,2,1,5,4,8,7,9].map(c=>10*r+c),reason))return false
  s.windWait=0
  s.until['wind'+r]=time+3
  return true
 }
 const guns=zombies.filter(t=>t.k.includes('cannon')&&t.z.maxShootCount>0&&Number.isFinite(t.z.shootCD))
 const clockFor=t=>Math.max(0,t.z.shootCD)+Math.max(0,t.z.maxShootCount-t.z.shotCount)*(t.z.objdataOwn?.ShootInterval??7.5)
 guns.sort((a,b)=>clockFor(a)-clockFor(b))
 const gun=guns[0],etaGun=gun?clockFor(gun):Infinity
 if(gun&&gun.z.shotCount>=gun.z.maxShootCount&&!gun.z.shooting&&etaGun<=.85&&wind(gun.r,'burst'))return
 const holdWind=etaGun<=15.8
 if(s.windWait>time){
  if((s.windReason!=='sea'||!holdWind)&&windTarget(zombies,s.windRow,s.windReason)){
   wind(s.windRow,s.windReason)
   return
  }
  s.windWait=0
 }
 const front=[34,...order.map(r=>10*r+1)]
 const gaps=front.filter(p=>!spot(p))
 const birds=live.filter(t=>gull(t)&&t.z.flying!==false)
 const seen=s.speeds??=new WeakMap()
 for(const t of live){
  const last=seen.get(t.z)
  if(!last||time-last.at>=.25){
   const measured=last?(last.x-t.x)/(time-last.at):0
   seen.set(t.z,{x:t.x,at:time,speed:measured>.03&&measured<3?measured:gull(t) ? .6 : .185})
  }
  t.speed=seen.get(t.z).speed
 }
 const wounded=front.map(spot).filter(v=>v?.k===potato&&v.q.health>0).map(v=>{
  const ratio=v.q.health/(v.q.toughness||4000)
  const dps=Math.max(v.dps||0,100*row(v.r).filter(t=>t.x>=v.c-.1&&t.x<=v.c+1.1).length)
  return {...v,ratio,ttl:dps?v.q.health/dps:Infinity}
 }).filter(v=>v.ratio<=.15||v.ratio<=.30&&v.ttl<=2).sort((a,b)=>a.ttl-b.ttl||a.ratio-b.ratio)


 const core=spot(34)?.k===potato
 const air=[]
 for(const r of [1,2,3,4,5]){
  const here=birds.filter(t=>t.r===r&&!t.z.changeLaneTween)
  if(!here.length)continue
  const lead=here[0]
  const deck=lanes.includes(r)
  if(deck&&core&&lead.x>4.98&&spot(34).q.zombieAttractable?.(lead.z)!==false)continue
  const guarded=r===3&&core
  const eta=(lead.x-(deck?4.85:guarded?4.7:1.35))/lead.speed
  const wait=guarded&&birds.some(t=>lanes.includes(t.r)&&t.x>=4.9&&
   (t.x-5)/t.speed+.6<2.5)
  if(wait&&lead.x<5.9&&(spot(34).q.health??4000)>1200){
   if(!s.waitBird)s.waitBird=time+2.5
   if(time<s.waitBird)continue
  }else if(guarded)s.waitBird=0
  if(eta<1.1||here.length>=2&&lead.x<6.1)
   air.push({r,eta,critical:deck||!guarded&&eta<.9})
 }
 air.sort((a,b)=>Number(b.critical)-Number(a.critical)||a.eta-b.eta)
 if(air.length&&(!holdWind||air[0].critical&&etaGun>2)&&wind(air[0].r,'gull'))return
 // From column 5 the next square in lane 3 is open water.
 const middle=ground.filter(t=>t.r===3&&t.x<=5.5&&!t.k.includes('cannon')&&!t.z.changeLaneTween&&!t.z.iceblocked&&!t.z.gummed)
 const push=middle.some(t=>t.x<4.15||!core||!spot(35)||t.hp>=500)||middle.length>=2
 if(push&&!holdWind&&!birds.length&&!(s.until.pull3>time)&&wind(3,'sea'))return
 for(const v of wounded)if(replace(v))return
 if(!core&&live.some(t=>t.x<=6&&Math.abs(t.r-3)<=1)&&use(potato,[34]))return
 const stone=[35,...order.map(r=>10*r+6)]
 const worn=stone.map(spot).filter(v=>v?.k==='spikerock'&&v.q.spikeLeft===1)
 for(const v of worn)if((!holdWind||sun>=350)&&replace(v))return
 const reserve=holdWind||birds.length?100:0
 if(ready.sunbean&&(!holdWind||sun>=150)){
  const meals=[]
  for(const t of ground){
   if(!lanes.includes(t.r)||barrel(t)||t.k.includes('cannon')||t.z.changeLaneTween||t.z.sunbeanSunPerHitpoint>0)continue
   if(plants.some(v=>v.r===t.r&&v.k==='sunbean'&&v.c<=t.x))continue
   const sites=[]
   for(let c=9;c>=6;c--){
    const dx=t.x-c
    if(dx<.28||dx>3.25)continue
    if(ground.some(u=>u!==t&&u.r===t.r&&u.x>=c-.25&&u.x<t.x))continue
    sites.push(t.r*10+c)
   }
   if(sites.length)meals.push({sites,hp:t.hp,eta:(t.x-sites[0]%10)/t.speed})
  }
  meals.sort((a,b)=>b.hp-a.hp||a.eta-b.eta)
  for(const m of meals)if(use('sunbean',m.sites))return
 }

 if(!core&&use(potato,[34]))return
 const rolling=order.filter(r=>row(r).some(t=>barrel(t)&&t.x<9.9))
 const placeRock=ps=>use('spikerock',ps.filter(p=>!spot(p)))
 if(rolling.length&&placeRock(rolling.map(r=>10*r+6)))return
 for(const r of [3,...order]){
  const close=ground.filter(t=>t.r===r&&t.x<6.6&&!t.z.changeLaneTween)
  const breach=r!==3&&close.some(t=>t.x<=4.95||!core&&t.x<=5.75)
  const rock=spot(r===3?35:r*10+6)
  if(pf&&rock?.k==='spikerock'&&!(s.until['pull'+r]>time)&&
    (breach||close.length>=3||r===3&&close.reduce((v,t)=>v+t.hp,0)>=1200)&&feed(rock)){
   s.until['pull'+r]=time+5
   return
  }
 }
 if(!spot(35)&&sun>=250+reserve&&placeRock([35]))return
 if(wave>=3&&sun>=150+reserve&&use(potato,gaps.filter(p=>p!==34)))return
 if(wave>=6&&sun>=250+reserve&&placeRock(order.map(r=>10*r+6)))return
}
