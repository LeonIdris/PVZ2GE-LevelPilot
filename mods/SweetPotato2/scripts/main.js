const potato = 'sweetpotato'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===2 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===potato &&
    l.StageModule==="RTID(FarmStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[SweetPotato2]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 for(const className of ['BeachSurferZombie','BeachSurfboardSpawner']){
  try{ctx.unsafe.hooks.wrapMethod({className,methodName:'_stab',handler({thisArg:z,callNext}){
   try{
    if(live&&s?.a.gameStarted&&!s.done&&!s.a.paused&&s.board===board&&match(s.a.levelDefinition)&&z.bdHealth>0&&!z.hypnotized){
     const thrown=className==='BeachSurfboardSpawner'
     const source=thrown?z.character:z
     if(source&&!(z.ShrinkProps?.length>0))s.onBoard?.(source.inLane,thrown?source.worldPositionX:z.stabPoint?.worldPosition?.x)
    }
   }catch(e){if(s&&!s.boardWarn){s.boardWarn=true;console.warn('[SweetPotato2]',String(e))}}
   return callNext()
  }})}catch(e){console.warn('[SweetPotato2]',className,String(e))}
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
   if(k==='tallnut'){
    if(p!==26&&p!==46)return false
    const all=o.getAllPlants()
    if(all.length){
     const q=all[0]
     if(all.length!==1||type(q.Plant_Type)!==k||q.dead||q.fooding||q.invincible)return false
     return o.replantable?.(ready[k]?.cf?.ID??q.ID)===q
    }
   }
   if(k==='goldleaf'){if(!o.getAllPlants(false).length||o.tilesInSquare?.length)return false}else if(o.getAllPlants().length)return false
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
  s.onBoard=(lane,x)=>{
   if(!lane||!Number.isFinite(x))return
   const c=Math.ceil((x-x0)/dx+.5)
   if(c<1||c>9)return
   for(let r=1;r<=5;r++){
    const p=r*10+c,tile=cell(p)
    if(tile.inLane!==lane)continue
    const q=tile.getAllPlants()[0]
    if(q&&!q.cannotBeKilledBySurfboard?.())reclaim(p,q)
    return
   }
  }
  const samples=s.hp??=new WeakMap()
  for(const {q,p} of plants){
   if(!(q.health>0))continue
   const prev=samples.get(q)
   samples.set(q,{hp:q.health,at:now})
   if(!prev||prev.hp<=q.health||now-prev.at>220||q.damagable===false)continue
   const damage=prev.hp-q.health
   if(type(q.Plant_Type)==='tallnut'&&ready.tallnut&&open(p,'tallnut')&&
      (s.pending?.p===p||ui.index===-1&&!(s.until[p]>now)))continue
   if(q.health<=damage*Math.max(1.2,48/Math.max(16,now-prev.at))&&reclaim(p,q))return
  }
  if(s.pending){
   const {p,cf,i,k}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{
    if(open(p,k))cell(p).PlaceUIPlant()}
    finally{if(ui.index===i&&selected(i)===cf)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
  const pf=food?.plantFoodNum||0
  function use(k,ps){
   if(!ready[k])return false
   for(const p of ps){
    if(s.until[p]>now||!open(p,k))continue
    const {cf,i}=ready[k]
    s.until[p]=now+390
    ui.tryChangingIndex(i)
    if(ui.index!==i||selected(i)!==cf)return false
    s.pending={p,k,i,cf}
    return true
   }
   return false
  }
  function feed(v){
   if(!v||!pf||now<s.boost)return false
   const {q,p}=v
   if(!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false).length!==1)return false
   cell(p).plantfood()
   s.boost=now+670
   return true
  }
  play({n,s,now,cell,plants,zombies,carts,ice,use,feed,sun,pf,ready,wave:a.currentWave})
 })
}
function play({s,cell,plants,zombies,use,feed,sun,pf,ready,wave}){
 const lanes=[2,4],spot=p=>plants.find(v=>v.p===p)
 const armed=r=>plants.filter(v=>v.c<=4&&v.r===r&&v.k==='fumeshroom')
 const bird=t=>t.k.includes('chicken')&&!t.k.includes('farmer')
 const farmer=t=>t.k.includes('farmer')&&t.z.haveChicken!==false
 const board=t=>t.k.includes('surfer')&&(t.z.bdHealth??1)>0&&!t.z.switching
 const carried=zombies.filter(t=>farmer(t)&&t.x>=5&&t.x<=10.3)
 const surfers=zombies.filter(t=>board(t)&&t.x>=5.7&&t.x<=11)
 const enemies=zombies.filter(t=>t.x>=4.7&&t.x<=10.2)
 const many=enemies.filter(t=>t.x<8.7)
 const incoming=r=>enemies.filter(t=>t.r===r||Math.abs(t.r-r)===1)
 const corn=plants.find(v=>v.c<=4&&v.k==='kernelpult'&&v.q.foodable&&!v.q.fooding)
 const pressure=r=>incoming(r).reduce((v,t)=>v+(t.r===r?1:.6)*(bird(t)?7:farmer(t)?4:1+Math.min(t.hp/600,3))*(t.x<6.5?3:1),0)
 const rank=lanes.slice().sort((a,b)=>pressure(b)-pressure(a))
 const urgent=enemies.some(t=>t.x<6.8)
 const time=s.a.gamedTime??Date.now()/1000
 const repair=plants.filter(v=>v.k==='tallnut'&&(v.p===26||v.p===46)&&
   !surfers.some(t=>t.r===v.r&&t.x<7.6)&&
   cell(v.p).replantable?.(ready.tallnut?.cf?.ID??v.q.ID)===v.q)
   .sort((a,b)=>a.q.health-b.q.health)
 if(ready.tallnut&&repair.length&&use('tallnut',repair.map(v=>v.p)))return
 // Hold one charge per defended lane in the closing waves.
 const fronts=lanes.filter(r=>spot(r*10+6)?.k==='tallnut'&&armed(r).length)
 const piles=fronts.map(r=>{
  const group=enemies.filter(t=>t.r===r&&t.x>=5.75&&t.x<=7.45&&!bird(t))
  return {r,count:group.length,hp:group.reduce((h,t)=>h+t.hp,0)}
 }).sort((a,b)=>b.count-a.count||b.hp-a.hp)
 if(pf&&wave>=12){
  for(const {r,count} of piles){
   if(count<3||s.until['f'+r]>time)continue
   for(const gun of armed(r).sort((a,b)=>b.c-a.c)){
    if(feed(gun)){s.until['f'+r]=time+3.1;return}
   }
  }
 }
 const protectedRows=fronts.filter(r=>!(s.until['f'+r]>time))
 const stock=wave>=12?protectedRows.length:wave>=10?Math.min(1,fronts.length):0
 const emergency=enemies.some(t=>t.x<5.9||bird(t)&&t.x<7)
 const spare=pf>stock||emergency
 // Spend a separate front plant while the board is intact. Do not count the core wall.
 const padRows=new Set()
 for(const t of surfers){
  if(padRows.has(t.r))continue
  padRows.add(t.r)
  const front=t.r*10
  const sites=[8,7,6].filter(c=>c<=t.x-.45&&c>=(t.r===1||t.r===5?6:7))
  if(sites.some(c=>spot(front+c)&&spot(front+c).k!=='tallnut'))continue
  const pads=sites.filter(c=>c<=8).map(c=>front+c)
  if(use('kernelpult',pads)||use('fumeshroom',pads))return
 }
 // Hit farmers in their original lanes, before the sweet potatoes pull them in.
 for(const t of carried){
  const guns=plants.filter(v=>v.r===t.r&&v.k==='fumeshroom'&&v.c<t.x&&v.c+4.35>=t.x)
  if(guns.length)continue
  const front=t.r*10
  if(corn&&pf&&spare&&t.x<=9.65&&time>=(s.cornUntil??0))continue
  if(time<(s.cornUntil??0)||s.until['f'+t.r]>time)continue
  const positions=([2,3,4].includes(t.r)?[7]:[6,7]).filter(c=>c<t.x-.6).map(c=>front+c)
  if(use('fumeshroom',positions))return
 }
 if(pf&&spare){
  if(corn&&carried.some(t=>t.x<=9.65)&&time>=(s.cornUntil??0)&&feed(corn)){
   s.cornUntil=time+4
   return
  }
  for(const t of carried){
   if(time<(s.cornUntil??0)||t.x>9.65||s.until['f'+t.r]>time)continue
   const gun=plants.find(v=>v.r===t.r&&v.k==='fumeshroom'&&v.c<t.x)
   if(gun&&feed(gun)){s.until['f'+t.r]=time+3.1;return}
  }
  for(const r of rank){
   const f=armed(r).filter(v=>v.q.foodable&&!v.q.fooding).sort((a,b)=>b.c-a.c)[0]
   if(wave>=12&&fronts.includes(r)&&!emergency)continue
   if(!f||s.until['f'+r]>time)continue
   const line=many.filter(t=>t.r===r)
   if(time<(s.cornUntil??0)&&!line.some(bird))continue
   const burst=line.some(t=>bird(t)&&t.x<7.8||farmer(t)&&t.x<8.2||
    t.x<6.5&&(t.k.includes('surfer')||t.hp>900||!spot(r*10+5)))
   if((burst||line.length>=4||pf>=4&&line.length>=2)&&feed(f)){
    s.until['f'+r]=time+3.1
    return
   }
  }
  const off=many.filter(t=>t.r%2&&t.x<7.8&&(farmer(t)||bird(t)))
  if(corn&&time>=(s.cornUntil??0)&&(off.length||many.length>=7||pf>=4&&many.length>=3)&&feed(corn)){s.cornUntil=time+3;return}
  for(const r of rank){
   const lure=spot(r*10+5)
   if(time>=(s.cornUntil??0)&&lure?.k===potato&&incoming(r).some(t=>t.r!==r&&t.x<7.2&&(farmer(t)||bird(t)))&&feed(lure))return
  }
 }

 const gold=[25,45,24,44,21,41].filter(p=>spot(p))
 const tiles=gold.filter(p=>cell(p).tilesInSquare?.length).length
 const missing=rank.filter(r=>!armed(r).length)
 const first=missing.filter(r=>incoming(r).some(t=>t.x<8.2))
 const spendGold=()=>use('goldleaf',gold)
 // A single early cowboy can wait while both permanent sweet potatoes earn sun.
 if(tiles<2&&!urgent&&wave<=3&&spendGold())return
 if(first.length&&use('fumeshroom',first.map(r=>10*r+4)))return
 if(tiles<2&&wave<=3&&!first.length)return
 if(tiles<4&&wave<=5&&!urgent&&spendGold())return
 if(missing.length&&(wave>=2||first.length)&&use('fumeshroom',missing.map(r=>r*10+4)))return
 if(!corn&&wave>=2&&use('kernelpult',[21,41]))return
 // Hold funds while the fourth income tile cools down. No unattended wall building.
 if(wave<=3&&!urgent)return
 const reserve=wave>=10?250:wave>=8?200:100
 const wall=rank.filter(r=>{
  if(spot(r*10+6)||!armed(r).length||surfers.some(t=>t.r===r))return false
  const line=enemies.filter(t=>t.r===r&&!bird(t)&&!board(t)&&t.x<=7.35)
  return line.length>=2||line.some(t=>t.hp>=450||/mech|pharaoh|poncho_plate/.test(t.k))||
    line.length>0&&!spot(r*10+5)
 })
 if(wall.length&&use('tallnut',wall.map(r=>10*r+6)))return
 if(wave<=3||surfers.length||carried.length||sun<reserve+125)return
 if(tiles<4&&wave<=6&&spendGold())return
 if(tiles<4&&wave<=4)return
 const order=rank.sort((a,b)=>armed(a).length-armed(b).length)
 if(use('fumeshroom',[4,3,2].flatMap(c=>order.map(r=>r*10+c))))return
 if(wave>=6&&sun>=reserve+200)use('kernelpult',[21,41])
}
