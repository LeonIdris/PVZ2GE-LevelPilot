const pea = 'poisonpeashooter'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===3 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===pea &&
    l.StageModule==="RTID(FrontLawnStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[PoisonPea3]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 try{ctx.unsafe.hooks.wrapMethod({className:'GargantuarZombie',methodName:'_smash',handler({thisArg:z,callNext}){
  if(live&&s?.a.gameStarted&&!s.done&&!s.a.paused&&s.board===board&&match(s.a.levelDefinition)){
   try{s.rescue?.(z)}catch(e){if(!s.warned){console.warn('[PoisonPea3]',String(e));s.warned=true}}
  }
  return callNext()
 }})}catch(e){console.warn('[PoisonPea3] smash',String(e))}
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
  if(!s||s.done&&a.gameStarted&&!a.gameWon&&!a.gameLost&&!a.gameOver||s.a!==a||s.board!==board||s.n!==n)s={a,n,board,at:0,dialog:0,speed:0,until:{}}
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
   if(forbidden(p,k)||!o||o.occupied||o.plantSpawning||o.sheep||o.slider||o.rail&&!o.cart)return false

   if(o.tombstone)return false
   const existing=o.getAllPlants()
   if(existing.length)return k==='wallnut'&&existing.some(q=>type(q.Plant_Type)===k&&q.health<1800&&o.replantable?.(q.ID)===q)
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
    const avoid=k.includes("punk")||/explorer|torch/.test(k)&&z.ignited!==false
    const giant=k.includes('gargantuar'), sprint=k.includes('allstar')&&z.isRunning!==false
    const urgent=sprint||/explorer|punk|hunter|jane|dodo|pelican|superfan/.test(k)
    const poison=(z._poison_stacked||[]).reduce((t,v)=>t+Math.max(0,v.duration)*v.DPS,0)
    const doomed=Number.isFinite(z.health)&&poison>=z.health+1
    const score=(10-x)*6+(giant?17:0)+(urgent?14:0)+(sprint?34:0)+Math.min(12,hp/220)-(doomed?45:0)
    zombies.push({z,r,x,k,hp,avoid,giant,sprint,urgent,poison,doomed,score})
   }
  }
  zombies.sort((a,b)=>b.score-a.score)
  // Check the live torch and punk state on every decision, including the frame
  // between card selection and placement. Cold explorers can be stalled.
  const avoid=zombies.filter(t=>t.avoid)
  const inPath=(r,c,range=Infinity)=>avoid.some(t=>t.r===r&&t.x>=c-.55&&t.x-c<=range)
  const forbidden=(p,k)=>{
   const r=Math.floor(p/10),c=p%10
   return inPath(r,c,k===pea?2.65:Infinity)
  }
  // Distances to the near edge of the actual attack rectangle, in tiles.
  const gap=(t,c,q)=>{
   const box=t.z.plantDetectorRec?.prjX?.(),body=q?.bodyRec?.prjX?.()
   if(!box||box.y<=box.x)return t.x-c-1.82
   if(box.y<(body?.x??x0+(c-1.3)*dx))return Infinity
   return (box.x-(body?.y??x0+(c-.65)*dx))/dx
  }
  const approaching=(r,c,d,q)=>avoid.some(t=>t.r===r&&t.x>=c-.6&&gap(t,c,q)<=d)
  for(const t of avoid)t.close=c=>gap(t,c,cell(t.r*10+c).getAllPlants(false)[0])<=.36
  const mustMove=v=>{
   const q=cell(v.p).getAllPlants(false)[0]
   if(approaching(v.r,v.c,.36,q))return true
   if(!approaching(v.r,v.c,1.45,q))return false
   return ![-1,1].some(dir=>{
    const y=v.r+dir
    return y>=1&&y<=5&&cell(y*10+v.c)?.rail&&!approaching(y,v.c,1.45)
   })
  }
  const rescue=(p,q)=>{
   const tile=cell(p),all=tile.getAllPlants()
   if(ui.paused||ui.indexLocked||all.length!==1||all[0]!==q||q.endangered||q.invincible||q.fooding||!q.shovelable?.())return false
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
  // Sample actual combined damage. Do not dig a wounded survivor once attacks stop.
  s.hp??=new WeakMap()
  for(const {q,p} of plants){
   if(!(q.health>0))continue
   const prev=s.hp.get(q)
   s.hp.set(q,{hp:q.health,time:now})
   if(!prev||prev.hp<=q.health||now-prev.time>250)continue
   const lost=prev.hp-q.health
   if(q.health<=lost*Math.max(1.2,55/Math.max(16,now-prev.time)))rescue(p,q)
  }
  s.rescue=(z)=>{
   const rect=z.AttackRect
   if(!rect||z.hypnotized||!z.inLane||!z.shadeSocket)return
   const x=z.shadeSocket.worldPosition.x+rect.x*(z.reversed?-1:1)
   const targets=[]
   for(const {q,p} of plants){
    if(cell(p).inLane!==z.inLane||!cell(p).getAllPlants().includes(q)||!q.smasherDetectable)continue
    const b=q.bodyRec?.prjX?.()
    if(b&&b.y>=x-.75*rect.w&&b.x<=x+.75*rect.w)targets.push({p,q,x:z.reversed?-b.x:b.y})
   }
   const hit=targets.sort((a,b)=>b.x-a.x)[0]
   if(hit)rescue(hit.p,hit.q)
  }

  const escaped=new Set()
  const step=(v,row,evacuating=false)=>{
   if(!v||row===v.r||row<1||row>5||escaped.has(v.c))return false
   const y=v.r+Math.sign(row-v.r),dest=cell(10*y+v.c),cart=cell(v.p).cart
   if(!cart||!dest?.rail||dest.cart||dest.occupied||!cart.canMoveToLnC?.(dest))return false
   if(approaching(y,v.c,evacuating?.25:.65))return false
   if(row<v.r)cart.moveUp()
   else cart.moveDown()
   return dest.cart===cart
  }
  if(avoid.length){
   // Never move through the burning lane to reach a safer lane beyond it.
   for(const v of carts){
    if(!mustMove(v))continue
    const options=[]
    // Reserve the exit before adjacent torches cut off the end of a rail.
    // A transit square must still have clearance for the next move.
    for(const dir of [-1,1]){
     for(let dist=1;dist<5;dist++){
      const y=v.r+dist*dir
      if(y<1||y>5||!cell(10*y+v.c)?.rail||approaching(y,v.c,.25))break
      if(approaching(y,v.c,1.45))continue
      let cost=dist*12+(inPath(y,v.c)?120:0)
      for(const t of zombies){
       const d=t.x-v.c
       if(t.r===y&&d>=-1&&d<=2.5)cost+=t.giant?800:300-50*d
      }
      options.push({y,cost})
      break
     }
    }
    for(const {y} of options.sort((a,b)=>a.cost-b.cost)){
     if(step(v,y,true)){escaped.add(v.c);break}
    }
   }
   if(s.replace&&forbidden(s.replace,pea))s.replace=0
   // Only a fixed plant whose hitbox is about to be hit is dug up.
   // Use the engine's live rectangle rather than the zombie centre.
   if(ui.index===-1||s.pending){
    for(const t of avoid){
     const z=t.z
     if((!t.k.includes("punk")&&z.ignited!==true)||z.freeze>0||z.chiliStun>0||z.stun>0||z.hypnotized)continue
     const box=z.plantDetectorRec?.prjX?.()
     if(!box)continue
     for(const {p,k,q,r,c} of plants){
      if(r!==t.r||escaped.has(c)||gap(t,c,q)>.13)continue
      rescue(p,q)
     }
    }
   }
  }


  if(s.pending){
   const {p,cf,i,k}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{if(open(p,k))cell(p).PlaceUIPlant()}
    finally{if(ui.index===i&&selected(i)===cf)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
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
  // A shovel clears the current selection. Reserve exactly one tile until
  // the game accepts the replacement through the normal card interface.
  function convert(p){
   const o=cell(p),card=ready[pea]
   if(forbidden(p,pea)||!card||sun<150||s.replace||s.until[p]>now||![12,22,41,51,14,24,34,44,54].includes(p))return false
   if(!o||o.rail||o.cart||o.occupied||o.plantSpawning||o.plantCooling||o.sheep||o.tombstone||o.slider)return false
   const all=o.getAllPlants()
   if(all.length!==1||type(all[0].Plant_Type)!=='sunflower'||!all[0].shovelable?.())return false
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
   if(o.getAllPlants().length)s.replace=0
   else if(o.plantSpawning||use(pea,[s.replace]))return
  }

  play({s,now,cell,plants,zombies,carts,ice,use,convert,step,sun,ready,wave:a.currentWave})
 })
}
const rows=[1,2,3,4,5]
const lane=(zombies,r)=>zombies.filter(z=>z.r===r)
const count=(plants,k,r)=>plants.filter(v=>v.k===k&&(!r||v.r===r)).length
const nearest=(zs,c)=>zs.filter(z=>z.x>c-.4).sort((a,b)=>a.x-b.x)[0]


// The first two carts must survive. Score their positions together because
// both mortars fire in the current lane and the two neighbouring lanes.
function play({s,now,ready,plants,zombies,carts,use,convert,step,sun,wave}){
 const mortars=plants.filter(v=>v.k==='applemortar')
 const mobile=carts.find(v=>v.c===5)
 const rider=plants.find(v=>v.c===5)
 const growers=plants.filter(v=>v.k==='sunflower'&&v.c<=4).length
 const shootersOnline=count(plants,pea)
 const rearBeds=[12,51,22,41],flowers=[34,14,54,24,44]
 const filled=(beds,k)=>beds.every(p=>plants.some(v=>v.p===p&&v.k===k))
 const shootersReady=filled(rows.map(r=>10*r+3),pea)
 const rearReady=filled(rearBeds,pea)
 if(s.developed&&rearReady&&shootersReady)s.expanding=true
 s.changed??=new Set()
 for(const v of plants)if(v.c===4&&v.k===pea)s.changed.add(v.p)
 const coreReady=shootersReady&&(s.expanding||filled(flowers,'sunflower'))
 if(wave>=3&&coreReady&&filled(rearBeds,'sunflower'))s.developed=true
 const nuts=plants.filter(v=>v.k==='wallnut')
 const fixedNuts=nuts.filter(v=>v.c!==5)
 const shielded=z=>!z.avoid&&nuts.some(v=>v.r===z.r&&v.c>=4&&v.c<=z.x+.35&&!v.q.dead)
 const leak=z=>!z.doomed&&(!shielded(z)||z.giant||z.urgent)&&
  (z.x<=4.65||z.urgent&&z.x<6.5||z.giant&&z.x<7.5)
 const crisis=zombies.some(leak)
 // Old enemies screen the current wave. Only the latter's remaining body
 // health is used for early wave release. Stop stalling if the line breaks.
 const slow=!s.developed&&!crisis&&wave>0&&wave<=4&&(wave<=2||growers<7)
 const lines=rows.map(r=>{
  const line=lane(zombies,r)
  const front=nearest(line,0)
  const shooters=plants.filter(v=>v.k===pea&&v.c!==5&&v.r===r&&(!front||v.c<front.x+.2)).length
  let danger=0
  for(const z of line){
   const weight=z.avoid?1.8:z.doomed ? .08 : 1
   danger+=weight*(Math.max(0,z.score)+(/explorer|jane|twin/.test(z.k)?22:0)+Math.max(0,5-z.x)*8)
  }
  return {r,line,front,shooters,danger,need:danger/(1+shooters*1.6)+(shooters?0:14)}
 })
 const risk=(r,c)=>lines[r-1].line.reduce((cost,z)=>{
  const d=z.x-c
  if(z.avoid)return z.close(c)?50000:cost
  if(d<-.95||d>3.2)return cost
  const limit=z.giant?2.2:z.urgent?2:1.45
  if(d<=limit)return Math.max(cost,1500+100*(limit-d))
  return Math.max(cost,(3.2-d)*(z.giant||z.urgent?75:24))
 },0)
 const next=(v,y)=>v.r+Math.sign(y-v.r)
 const upper=mortars.find(v=>v.c===1),lower=mortars.find(v=>v.c===2)
 if(upper&&lower){
  let best=-Infinity,dest=[upper.r,lower.r]
  for(const a of [1,2,3])for(const b of [3,4,5]){
   if((upper.q.fooding&&a!==upper.r)||(lower.q.fooding&&b!==lower.r))continue
   let score=(a===2?13:0)+(b===4?13:0)+(a===upper.r?4:0)+(b===lower.r?4:0)
   for(const [v,y] of [[upper,a],[lower,b]]){
    score-=risk(y,v.c)+risk(next(v,y),v.c)
   }
   for(const t of lines){
    const hits=Number(Math.abs(t.r-a)<=1)+Number(Math.abs(t.r-b)<=1)
    const weight=Math.min(110,t.danger)
    if(slow&&t.front){
     const z=t.front
     const fresh=(z.z.spawnedWave??wave)===wave
     if(fresh){
      const damage=Math.min(30*hits,z.z.health??z.hp)
      score-=damage*2
      if(shielded(z))score-=hits*13
     }else if(!shielded(z))score+=Math.min(22,weight)*Math.min(1,hits)
    }else score+=weight*(hits===0?-1:hits===1?1:1.56)
   }
   if(score>best){best=score;dest=[a,b]}
  }
  for(const [v,y] of [[upper,dest[0]],[lower,dest[1]]]){
   if(y!==v.r)step(v,y)
  }
 }
 // The fifth column is a mobile wall. Keep it in contact with eaters,
 // withdraw on a giant's wind-up, and avoid a punk that can still push.
 const unsafe=y=>lines[y-1].line.some(z=>z.x>=4.25&&(
  (z.giant&&z.z.switching&&z.x<=7)||
  (z.avoid&&z.close(5))))
 const block=t=>{
  if(t.line.some(z=>z.avoid&&z.x>=4.25&&z.close(5)))return -1000
  const candidates=t.line.filter(z=>!z.avoid&&z.x>=4.65&&!z.doomed&&!fixedNuts.some(v=>v.r===t.r&&v.c>=5&&v.c<=z.x+.25))
  const z=nearest(candidates,4.7)
  if(unsafe(t.r))return -1000
  if(!z)return 0
  const contact=z.x<6.1
  return Math.max(0,11-z.x)*8+(z.giant?40:0)+(contact?42:0)+
   (t.r===mobile?.r&&contact?45:0)+Math.min(20,candidates.length*4)
 }
 let shifted=false
 if(mobile&&rider?.k==='wallnut'&&!rider.q.fooding){
  const retreat=unsafe(mobile.r)
  let goal=mobile.r,best=block(lines[mobile.r-1])+4
  for(const t of lines){
   if(unsafe(next(mobile,t.r)))continue
   const score=block(t)-Math.abs(t.r-mobile.r)*2
   if(score>best){goal=t.r;best=score}
  }
  if(goal!==mobile.r&&(retreat||now>=(s.shift||0))){
   shifted=step(mobile,goal)
   if(shifted)s.shift=now+105
  }
 }
 const order=lines.slice().sort((a,b)=>b.need-a.need)
 // The only fixed rear cells are 12, 22, 41 and 51. The remaining
 // six are reserved for the two protected mortars and their rails.
 const economy=s.developed?flowers.filter(p=>!s.changed.has(p)&&(!s.expanding||wave<13)&&s.replace!==p):[...rearBeds,...flowers]
 if(mobile&&!rider&&!unsafe(mobile.r)&&use('wallnut',[mobile.p]))return
 // Spend spare sun to buy time before a giant reaches the core.
 // Keep the rear exclusively for shooters and never feed a lit torch.
 const bait=[]
 if(ready.sunflower&&sun>=50&&(s.developed||wave>=4||crisis)){
  for(const t of lines){
   if(t.line.some(z=>z.avoid))continue
   const z=t.line.filter(z=>!z.doomed&&z.x>=3.85&&z.x<11.6&&
    !/sky_twin|dark_king/.test(z.k)&&!z.z.off_ground).sort((a,b)=>a.x-b.x)[0]
   if(!z)continue
   if(shielded(z)||z.giant&&z.z.switching)continue
   if(!z.giant&&(!z.urgent||z.x>6.35||sun<200))continue
   if(z.giant&&z.x>9.2)continue
   if(s.expanding&&sun<200&&z.x>6.25)continue
   // Column 7 is a bare track. Intercept at 8, 6 or a breached 4.
   const spot=(s.developed?[8,6]:[8,6,4]).find(c=>z.x-c>=-.1&&z.x-c<=(z.giant?1.25:.65)&&
    !plants.some(v=>v.r===t.r&&v.c===c))
   if(!spot)continue
   if(plants.some(v=>v.r===t.r&&v.c>=spot&&v.c<=z.x+.3&&
    (v.k==='wallnut'||v.k==='sunflower')))continue
   const score=(z.giant?65:0)+(9-z.x)*9+(t.line.length-1)*5
   bait.push({p:t.r*10+spot,score})
  }
 }
 const stall=()=>bait.length&&use('sunflower',bait.sort((a,b)=>b.score-a.score).map(v=>v.p))



 const exposed=lines.filter(t=>t.front&&!t.front.doomed&&t.front.x>=5.85&&
  !fixedNuts.some(v=>v.r===t.r&&v.c===6)&&!(rider&&t.r===mobile?.r))
  .sort((a,b)=>a.front.x-b.front.x)
 if(exposed.length&&use('wallnut',exposed.map(t=>10*t.r+6)))return
 if(stall())return
 const damaged=nuts.filter(v=>v.q.health<1800&&!(shifted&&v.c===5))
  .sort((a,b)=>a.q.health-b.q.health)
 if(damaged.length&&use('wallnut',damaged.map(v=>v.p)))return
 const emergency=zombies.some(z=>leak(z)&&z.x<4.3)
 if(!s.developed){
  if(growers>=3&&use('wallnut',[26,46,36,16,56]))return
  const goal=economy.length
  if(growers<goal&&!emergency&&use('sunflower',economy))return
  if(wave<3&&!crisis)return
  if(growers<6&&!crisis&&wave<=4)return
  if(!crisis&&growers<goal&&sun<200)return
 }else if(!s.expanding&&!filled(flowers,"sunflower")&&!emergency&&use('sunflower',economy))return
 // Fill each lane first. If an attacker has broken through, shoot from
 // behind it instead of spending the last sun on an unrelated lane.
 if(!s.replace){
  const ranked=order.slice().sort((a,b)=>
   Number(b.line.some(z=>z.avoid))-Number(a.line.some(z=>z.avoid))||
   Number(!!b.front&&leak(b.front))-Number(!!a.front&&leak(a.front))||
   Number(a.shooters>0)-Number(b.shooters>0)||b.need-a.need)
  for(const {r,front,shooters} of ranked){
   if(shooters&&s.developed&&coreReady&&!crisis)continue
   const rear=r===3?0:r*10+(r<=2?2:1)
   if(s.developed&&coreReady&&rear&&(!front||front.x>rear%10+.1)){
    if(use(pea,[rear])||s.developed&&convert(rear))return
   }
   if((!front||front.x>3.1)&&use(pea,[r*10+3]))return
  }
  if(s.developed&&coreReady)for(const {r,front} of ranked){
   if(r===3)continue
   const p=r*10+(r<=2?2:1)
   if(front&&front.x<=p%10+.1)continue
   if(use(pea,[p])||convert(p))return
  }
  if(s.expanding&&shootersReady&&rearReady){
   const limit=Math.min(5,Math.max(0,wave-8))
   const reserve=wave>=14?0:wave>=12?100:200
   for(const {r,front} of ranked){
    const p=r*10+4
    if(front&&front.x<5.35)continue
    if(s.changed.has(p)&&use(pea,[p]))return
   }
   if(s.changed.size<limit&&sun>=150+reserve){
    for(const {r,front} of ranked){
     const p=r*10+4
     if(s.changed.has(p)||front&&front.x<5.35)continue
     if(use(pea,[p])||convert(p))return
    }
   }
  }
  if(use(pea,order.filter(t=>!t.front||t.front.x>3.1).map(t=>t.r*10+3)))return
 }
 if(growers>=3&&use('wallnut',[26,46,36,16,56]))return
 if(growers<economy.length)use('sunflower',economy)
}
