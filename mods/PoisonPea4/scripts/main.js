const pea = 'poisonpeashooter'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===4 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===pea &&
    l.StageModule==="RTID(IceageStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[PoisonPea4]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 // Inspect attack timing only. All attacks still run through the game.
 for(const [className,methodName] of [['GargantuarZombie','_smash'],['ModernAllstarZombie','_punch'],['SuperFanZombie','specialImpAnimationListener'],['EgyptExplorerZombie','detectPlantWithTorch']]){
  try{ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:z,args,callNext}){
   if(live&&s?.a.gameStarted&&!s.done&&!s.a.paused&&s.board===board&&match(s.a.levelDefinition)&&!z.hypnotized){
    try{s.beforeHit?.(z,methodName,args?.[0])}catch(e){if(!s.warned){s.warned=true;console.warn('[PoisonPea4]',methodName,String(e))}}
   }
   return callNext()
  }})}catch(e){console.warn('[PoisonPea4]',methodName,String(e))}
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
   if(k==="hotpotato")return !!o.tombstone?.hotpotato&&!o.tombstone.hotpotatoTween&&!o._hotpotato&&o.putPlantTypeAvailable(true,k,true,false)
   if(o.occupied||o.plantSpawning||o.sheep||o.slider||o.rail&&!o.cart)return false
   if(o.tombstone)return false
   const existing=o.getAllPlants()
   if(existing.length)return k==='chardguard'&&existing.some(q=>
    type(q.Plant_Type)===k&&q.leftBounceTime===0&&o.replantable?.(q.ID)===q)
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
    const hp=z.totalHealth?.()??z.health??300
    const giant=k.includes('gargantuar'), sprint=k.includes('allstar')&&z.isRunning!==false
    const urgent=sprint||/explorer|punk|hunter|jane|dodo|pelican|superfan/.test(k)
    const poison=(z._poison_stacked||[]).reduce((t,v)=>t+Math.max(0,v.duration)*v.DPS,0)
    const doomed=Number.isFinite(z.health)&&poison>=z.health+1
    const score=(10-x)*6+(giant?17:0)+(urgent?14:0)+(sprint?34:0)+Math.min(12,hp/220)-(doomed?45:0)
    zombies.push({z,r,x,k,hp,giant,sprint,urgent,poison,doomed,score})
   }
  }
  zombies.sort((a,b)=>b.score-a.score)
  const rescue=(p,q)=>{
   const tile=cell(p),all=tile.getAllPlants()
   if(tile.tombstone||tile.iceblock||tile.sheep||q.dead||q.shovelDropSun===false||ui.paused||ui.indexLocked||all.length!==1||all[0]!==q||q.endangered||q.invincible||q.fooding||!q.shovelable?.())return false
   if(s.pending&&ui.index===s.pending.i&&selected()===s.pending.cf){
    ui.tryChangingIndex(-1)
    s.pending=null
   }
   if(ui.index!==-1)return false
   ui.tryChangingIndex(-2)
   if(ui.index!==-2)return false
   try{tile.removePlant()}finally{if(ui.index===-2)ui.tryChangingIndex(-1)}
   if(tile.getAllPlants().includes(q))return false
   s.until[p]=now+550
   return true
  }
  s.beforeHit=(z,attack,event)=>{
   if(ui.exitNextTick||ui.restartNextTick||ui.paused||z.dead)return
   if(attack==='specialImpAnimationListener'){
    if(event?.name!=='explode'||!z.ignited||!z.inLnC)return
    const q=z.inLnC.getAllPlants(true)[0]
    if(!q||!(q.health<=z.objdataOwn.ExplosionDamage*(q.damageScale?.(z.objdataOwn.ExplosionDamage,3)??1)))return
    const v=plants.find(v=>v.q===q&&cell(v.p)===z.inLnC)
    if(v)rescue(v.p,q)
    return
   }
   if(!z.inLane)return
   const same=plants.filter(v=>cell(v.p).inLane===z.inLane&&cell(v.p).getAllPlants().includes(v.q))
   if(attack==='detectPlantWithTorch'){
    if(!(event>0)||!z.ignited||z.ignorePlants?.()||(!z.burnsThoughSwitching?.()&&z.detectPlantOn?.()===false))return
    for(const {p,q} of same)if(z.judgePlantCanBeBurnt(q)&&z.plantDetectorRec.judgeCrossRec(q.bodyRec))rescue(p,q)
    return
   }
   const punch=attack==='_punch',rect=z.AttackRect
   if(!rect||!z.shadeSocket)return
   const scale=punch?z.scale:(z.reversed?-1:1)
   const x=z.shadeSocket.worldPosition.x+rect.x*scale
   const half=rect.w*(punch?1.25*Math.abs(scale):.75)
   const hits=[]
   for(const {q,p} of same){
    if(!(punch?q.eaterDetectable:q.smasherDetectable))continue
    const b=q.bodyRec?.prjX?.()
    if(b&&b.y>=x-half&&b.x<=x+half)hits.push({q,p,edge:scale<0?-b.x:b.y})
   }
   const hit=hits.sort((a,b)=>b.edge-a.edge)[0]
   if(hit)rescue(hit.p,hit.q)
  }
  s.hp??=new WeakMap()
  for(const {q,p} of plants){
   if(!(q.health>0))continue
   const prev=s.hp.get(q)
   s.hp.set(q,{hp:q.health,time:now})
   if(!prev||prev.hp<=q.health||now-prev.time>250)continue
   if(q.health<=(prev.hp-q.health)*Math.max(1.25,52/Math.max(16,now-prev.time)))rescue(p,q)
  }
  for(let i=plants.length-1;i>=0;i--)if(!cell(plants[i].p).getAllPlants().includes(plants[i].q))plants.splice(i,1)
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
  function convert(p){
   const o=cell(p),card=ready[pea]
   if(!card||sun<150||s.replace||s.until[p]>now||p%10!==3)return false
   if(!o||o.rail||o.cart||o.occupied||o.plantSpawning||o.plantCooling||o.sheep||o.tombstone||o.slider)return false
   const all=o.getAllPlants()
   if(all.length!==1||type(all[0].Plant_Type)!=='primalsunflower'||all[0].endangered||!all[0].shovelable?.())return false
   // Check terrain legality ignoring the existing occupant only.
   if(!o.putPlantTypeAvailable(false,pea,true,false)||!card.cf.ca.getSelectable())return false
   ui.tryChangingIndex(-2)
   if(ui.index!==-2)return false
   try{o.removePlant()}finally{if(ui.index===-2)ui.tryChangingIndex(-1)}
   if(o.getAllPlants().length)return false
   s.replace=p
   use(pea,[p])
   return true
  }
  if(s.replace){
   const o=cell(s.replace)
   if(o.getAllPlants().length||o.tombstone||o.sheep)s.replace=0
   else if(o.plantSpawning||use(pea,[s.replace]))return
  }
  function feed(v){
   if(!v||!pf||now<s.boost)return false
   const {q,p}=v
   if(!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false).length!==1)return false
   cell(p).plantfood()
   s.boost=now+1550
   return true
  }
  play({s,now,cell,plants,zombies,carts,ice,use,convert,feed,sun,pf,ready,wave:a.currentWave})
 })
}
const rows=[1,2,3,4,5]
const lane=(zombies,r)=>zombies.filter(z=>z.r===r)
function play({s,now,plants,zombies,ice,use,convert,feed,sun,pf,wave}){
 const moving=z=>z.z.sandStormTween||z.z.changeLaneTween
 const live=v=>!ice.includes(v.p)
 const shooters=plants.filter(v=>v.k===pea&&live(v))
 const producers=plants.filter(v=>v.k==='primalsunflower'&&live(v)).length
 const paths=rows.map(r=>{
  const line=lane(zombies,r).filter(z=>!z.doomed&&!moving(z)&&z.x>.1).sort((a,b)=>a.x-b.x)
  const near=line[0],guns=shooters.filter(v=>v.r===r&&(!near||v.c<near.x+.25))
  const pressure=line.reduce((a,z)=>a+Math.max(0,z.score)*(z.x>6.3&&!z.z.flying&&!z.z.objdataOwn?.CannotBePushedBySliders?0.35:1),0)
  const danger=near&&(near.x<4.9||near.urgent&&near.x<6.2||near.giant&&near.x<6.6)
  const need=(!guns.length?80:0)+pressure/(1+guns.length*2)+(danger?50:0)-guns.length*14
  return {r,line,near,guns,need,danger}
 }).sort((a,b)=>b.need-a.need)
 const thaw=p=>{
  const t=paths.find(v=>v.r===Math.floor(p/10))
  const k=plants.find(v=>v.p===p)?.k
  return (k===pea?65:k==='chardguard'?25:k?15:0)+(t.danger?55:0)+t.line.length*5
 }
 if(ice.length&&use('hotpotato',ice.sort((a,b)=>thaw(b)-thaw(a))))return
 const guard=(r,x)=>plants.some(v=>v.r===r&&v.c<x+.3&&v.k==='chardguard'&&v.q.leftBounceTime>0&&live(v))
 const idle=paths.every(t=>!t.danger)
 const fourth=[34,24,44,14,54],third=fourth.map(p=>p-1)
 const beds=[...third,...fourth]
 if(beds.every(p=>plants.some(v=>v.p===p&&v.k==='primalsunflower')))s.farmed=true
 const rearReady=rows.every(r=>[1,2].every(c=>shooters.some(v=>v.r===r&&v.c===c)))
 if(s.farmed&&rearReady)s.expanding=true
 const safe=p=>!zombies.some(z=>z.r===Math.floor(p/10)&&!z.doomed&&z.x<p%10+1.65&&z.x>p%10-.6)
 const economy=(s.expanding?fourth:beds).filter(safe)
 const goal=s.expanding?5:10
 if(producers<3&&idle&&use('primalsunflower',economy))return
 // Keep control cards until a target has a stable lane. Column 4 is a fallback.
 for(const {r,near:z,guns,line} of paths){
  if(plants.some(v=>v.r===r&&v.k==="stunion"&&live(v)&&z&&v.c<=z.x+.25&&z.x-v.c<2))continue
  if(!z||z.x>6.65||z.x<1.3||z.z.chiliStun>0||z.z.freeze>0)continue
  const front=[5,4,3,2].filter(c=>c<=z.x+.12&&z.x-c<=1.75).map(c=>10*r+c)
  const blocked=guard(r,z.x)
  const canPush=z.z.knockBackable!==false&&z.z.leapable!==false&&z.z.specialZombieLeapable?.()!==false
  const urgent=z.urgent||z.giant||z.x<4.85||line.length>=3
  const torch=/explorer/.test(z.k)&&z.z.ignited!==false
  if(urgent&&(!blocked||!canPush||torch||z.giant)&&use('stunion',front,z.z))return
  if(!blocked&&!torch&&canPush&&(urgent||!guns.length&&z.x<5.85)&&use('chardguard',front,z.z))return
 }
 if(pf&&now>=(s.nextLeaf||0)){
  for(const {line,near:z,guns,r} of paths){
   if(!z||!guns.length||z.z.chiliStun>0||z.x>7.5)continue
   const breach=z.x<4.3&&!guard(r,z.x)
   const crush=z.giant&&z.x<6.25||z.sprint&&z.x<5.8||z.x<5.8&&line.length>=3
   if(!breach&&!crush&&!(wave===12&&z.x<7&&(line.length>=2||z.giant)))continue
   if(feed(guns.find(v=>v.q.foodable))){s.nextLeaf=now+2100;return}
  }
 }
 const cells=t=>[1,2].filter(c=>!t.near||c<t.near.x+.25).map(c=>10*t.r+c)
 const uncovered=paths.filter(t=>!t.guns.length&&t.near)
 if(use(pea,uncovered.flatMap(cells)))return
 if(producers<5&&idle&&use('primalsunflower',economy))return
 if(use(pea,paths.filter(t=>!t.guns.length).flatMap(cells)))return
 if((s.expanding||producers<goal)&&use('primalsunflower',economy))return
 if(use(pea,paths.flatMap(cells)))return
 if(s.expanding&&rearReady&&!s.replace){
  for(const {r} of paths){
   const p=r*10+3
   if(safe(p)&&(use(pea,[p])||convert(p)))return
  }
 }
 if(sun>=225&&shooters.length>=5){
  const guards=paths.filter(t=>!guard(t.r,6)&&!t.line.some(z=>/explorer/.test(z.k)&&z.z.ignited!==false))
  use('chardguard',guards.map(t=>t.r*10+5))
 }
}
