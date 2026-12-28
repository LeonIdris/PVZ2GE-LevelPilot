const mush = 'glaciershroom'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===4 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===mush &&
    l.StageModule==="RTID(FallsStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[IceShroom4]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 // Measure the actual event rather than the end of the entire animation.
 try{watch('GlacierShroom',(q,event)=>{
  const c=s?.casting
  if(!c||q!==c.q||event?.name!=='Freeze'||s.done)return
  const elapsed=s.a.gamedTime-c.time
  if(elapsed>.4&&elapsed<1.5){
   s[c.kind]=elapsed
   s.castUntil=s.a.gamedTime+.14
  }
  s.casting=null
 },'animationListener')}catch{}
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
   if(!o||o.occupied||o.plantSpawning||o.sheep||o.slider||o.rail&&!o.cart)return false
   if(o.tombstone||o.getAllPlants().length)return false
   return o.putPlantTypeAvailable(true,k,true,false)
  }
  const selected=i=>i===8?ui.currentFreeCF:ui.currentCF
  if(s.pending){
   const {p,cf,i,k,target}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{
     const tile=cell(p)
     if(target&&(!tile.inLane.zombiePool().includes(target)||!available(target,tile,cell(12).node.worldPosition.x-cell(11).node.worldPosition.x,s)))return
     if(open(p,k))tile.PlaceUIPlant()
    }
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
  function use(k,ps,target){
   if(!ready[k])return false
   for(const p of ps){
    if(s.until[p]>now||!open(p,k))continue
    const {cf,i}=ready[k]
    s.until[p]=now+390
    if(i===8&&ui.currentFreeCF!==cf)belt.chooseCard(cf,cf.ca)
    else ui.tryChangingIndex(i)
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
   const stock=food?.plantFoodNum
   cell(p).plantfood()
   if(!q.fooding&&food?.plantFoodNum===stock)return false
   s.boost=now+1550
   return true
  }
  const step=(v,row)=>{
   if(!v||row===v.r||row<1||row>5)return false
   const dest=cell(v.p+(row>v.r?10:-10)),cart=cell(v.p).cart
   if(!cart||!dest?.rail||dest.cart||dest.occupied||!cart.canMoveToLnC?.(dest))return false
   if(row<v.r)cart.moveUp()
   else cart.moveDown()
   return dest.cart===cart
  }
  play({s,now,ui,time:a.gamedTime??now/1000,cell,plants,zombies,carts,ice,use,feed,step,sun,pf,ready,wave:a.currentWave})
 })
}
const celery='celerystalker'
const bird=t=>t.k==='chicken'||t.k==='chicken_ge'||t.k==='cowboy_chicken'
const carrier=t=>t.k.includes('chicken_farmer')&&t.z.haveChicken!==false
function control(s,time,wave,ice,zombies,danger,feed,pf,focus){
 const birds=zombies.filter(bird)
 const carrying=zombies.some(carrier)
 const reserve=carrying||[10,11,13,14,16,17].includes(wave)
 const awake=ice.filter(v=>v.q.Attackable?.())
 s.used??=new WeakSet()
 const covered=v=>ice.filter(w=>w!==v&&Math.abs(v.r-w.r)<=1&&Math.abs(v.c-w.c)<=1).length
 const fresh=ice.filter(v=>!v.q.lit&&!v.q.fooding&&!s.used.has(v.q)&&v.q.foodable)
  .sort((a,b)=>covered(b)-covered(a)||Math.abs(a.r-3)-Math.abs(b.r-3))
 // Both timers advance in game seconds. At 2x, wall time is half as long.
 const remaining=(s.a.chickenThrowers||[]).reduce((t,v)=>v.hypno?t:Math.max(t,v.chickeningLeftTime||0),0)
 if(time<(s.castUntil||0)||ice.some(v=>v.q.fooding||v.q.switching&&v.q.sleeping<=0))return
 const normal=s.normalWindup??27/30,food=s.foodWindup??25/30
 const mark=(v,kind,lead)=>{
  s.casting={q:v.q,kind,time}
  s.castUntil=time+lead+.14
  s.nextIce=time+lead+3.9
  return true
 }
 const cast=()=>{
  for(const v of awake)if(v.q.specialPlantOnMouseDown())return mark(v,'normalWindup',normal)
  return false
 }
 const boost=()=>{
  if(!pf)return false
  for(const v of fresh)if(feed(v)){
   s.used.add(v.q)
   return mark(v,'foodWindup',food)
  }
  return false
 }
 if(remaining>0||birds.length){
  // Aim just after the last async spawn. A second farmer can extend the batch.
  const margin=.09
  if(awake.length&&remaining<=normal-margin&&cast())return
  if(!awake.length&&remaining<=food-margin)boost()
  return
 }
 if(carrying){
  // Let a distant farmer release its flock. Freeze a close one before striking
  // only if another mushroom or an unused boost can cover the next batch.
  if(focus&&focus.x<5.2&&!(focus.z.freeze>.85)&&
     (awake.length>1||(pf&&fresh.length))&&!focus.z.objdataOwn?.ChillInsteadOfFreeze)cast()
  return
 }
 if(!danger||time<(s.nextIce||0)||!zombies.some(t=>valid(t.z)&&!(t.z.freeze>.65)&&t.x<10))return
 const emergency=zombies.some(t=>valid(t.z)&&t.x<=3.65)
 if(!emergency&&reserve&&awake.length<=(wave>=13?2:1))return
 if(cast())return
 // After the last farmer wave the reserve may be used to stop a breach.
 if(wave>=18&&emergency)boost()
}
function valid(z){
 return z&&!z.dead&&!z.displayed&&!z.invincible&&!z.hypnotized&&!z.changeLaneTween
}
function overlaps(rect,x0,x1,y0,y1){
 const x=rect?.prjX?.(),y=rect?.prjY?.()
 return !!x&&x.x<=x1&&x.y>=x0&&(!y||y.x<=y1&&y.y>=y0)
}
// Use each zombie's live detector, which already includes facing and scale.
// The giant's hammer sweeps 1.5 times the normal width during its swing.
function exposed(z,o,s,q){
 const a=z.plantDetectorRec
 if(!a||z.dead||z.hypnotized||z.displayed)return false
 const pos=o.plantPoint?.worldPosition??o.node.worldPosition
 const {w,h}=s.size??{w:48,h:72}
 const hit=q?.bodyRec?q.bodyRec.judgeCrossRec(a):overlaps(a,pos.x-w/2,pos.x+w/2,pos.y,pos.y+h)
 if(hit)return true
 if(!z.switching||!type(z.Zombie_Type).includes('gargantuar')||z.freeze>0)return false
 const r=z.AttackRect,base=z.shadeSocket?.worldPosition
 if(!r||!base)return false
 const x=base.x+r.x*(z.reversed?-1:1)
 return x+.75*r.w>=pos.x-w/2&&x-.75*r.w<=pos.x+w/2
}
function reach(z,o,dx,s,q){
 if(!valid(z)||!o||!(dx>0))return false
 const body=z.bodyRecForShooter
 if(q?.detector&&body)return q.detector.judgeCrossRec(body)&&!exposed(z,o,s,q)
 const pos=o.node.worldPosition
 if(!body)return z.worldPositionX<pos.x&&z.worldPositionX>=pos.x-1.5*dx&&!exposed(z,o,s,q)
 const rect=body.constructor?.createRectangleNodeSide?.(o.node,-1.5*dx,s.tileHeight)
 const detectable=rect?rect.judgeCrossRec(body):overlaps(body,pos.x-1.5*dx,pos.x,pos.y-s.tileHeight/2,pos.y+s.tileHeight/2)
 return detectable&&!exposed(z,o,s,q)
}
function available(z,o,dx,s){
 return reach(z,o,dx,s)&&!o.inLane.zombiePool().some(v=>v!==z&&exposed(v,o,s))
}

function play({s,time,cell,ui,plants,zombies,carts,use,step,feed,pf,ready,wave}){
 const back=carts.find(v=>v.c===1)
 const sap=plants.find(v=>v.k==='sapfling'),stalk=plants.find(v=>v.k===celery)
 const ice=plants.filter(v=>v.k===mush)
 const dx=cell(12).node.worldPosition.x-cell(11).node.worldPosition.x
 s.tileHeight=Math.abs(cell(21).node.worldPosition.y-cell(11).node.worldPosition.y)||dx
 if(stalk?.q.bodySize){
  const scale=Math.abs(stalk.q.scale||1)
  s.size={w:stalk.q.bodySize.width*scale,h:stalk.q.bodySize.height*scale}
 }
 const enemies=zombies.filter(t=>!bird(t)&&valid(t.z)&&t.x>1.5&&t.x<=11)
 const urgency=t=>(carrier(t)&&t.x<9.6?560:0)+(t.x<3.4?800:t.x<4.7?370:t.x<6?150:0)+(11-t.x)*25+
  (/chicken|imp/.test(t.k)?60:0)+(t.giant?28:0)
 enemies.sort((a,b)=>urgency(b)-urgency(a))
 const inRange=t=>stalk&&t.r===stalk.r&&reach(t.z,cell(stalk.p),dx,s,stalk.q)
 const engaged=enemies.filter(inRange)
 const lead=enemies[0]
 const danger=lead&&(lead.x<4.8||enemies.filter(t=>t.x<6.5).length>1||
  enemies.some(t=>/chicken/.test(t.k)&&t.x<7.5)||engaged.some(t=>t.giant||t.x<stalk.c-1.05))
 const front=carts.find(v=>v.c===6)
 const railTarget=front&&enemies.find(t=>available(t.z,cell(10*t.r+6),dx,s))
 const spotsFor=t=>[3,4,5,7,8,9].map(c=>10*t.r+c).filter(p=>available(t.z,cell(p),dx,s))
 const focus=engaged.find(carrier)||(!stalk&&ready[celery]&&enemies.find(t=>carrier(t)&&(
   (railTarget===t&&front.r===t.r)||spotsFor(t).some(p=>{
    const o=cell(p)
    return !o.plantSpawning&&!o.tombstone&&!o.getAllPlants().length&&o.putPlantTypeAvailable(true,celery,true,false)
   })
 )))
 control(s,time,wave,ice,zombies,danger,feed,pf,focus)
 if(focus&&!stalk){
  // The farmer checks the speed cached at the start of its own update.
  const casting=time<(s.castUntil||0)||ice.some(v=>v.q.fooding||v.q.switching&&v.q.sleeping<=0)
  if(casting&&!(focus.z.freeze>0))return
  if(focus.z.freeze>0&&focus.z.shouldSpeedScaleThisTick>0)return
  if(focus.z.freeze>0)enemies.sort((a,b)=>Number(b===focus)-Number(a===focus))
 }
 if(back&&!sap&&use('sapfling',[back.p]))return
 // Slow a second lane while the current stalk is occupied.
 if(back&&sap&&!sap.q.fooding&&!sap.q.shooting&&time>=(s.sapAt||0)){
  const score=t=>urgency(t)-(t.z.sapflingCD>0?90:0)-(t.z.freeze>1?90:0)-
   (inRange(t)&&!t.giant&&t.x>4?100:0)+(back.r===t.r?10:0)
  const best=enemies.slice().sort((a,b)=>score(b)-score(a))[0]
  if(best&&step(back,best.r))s.sapAt=time+.16
 }
 // Use the sixth column when the current target is in backstab range.
 // Keep a fixed stalk on its victim. Only move an idle cart or an idle rider.
 let transfer=false
 if(front&&(!stalk||stalk.c!==6||!engaged.length)){
  const next=railTarget||(!stalk||stalk.c!==6?enemies.find(t=>t.x>=6&&t.x<8):null)
  if(next&&front.r!==next.r){
   const y=front.r+Math.sign(next.r-front.r)
   const safe=stalk?.c!==6||!cell(y*10+6).inLane.zombiePool().some(z=>exposed(z,cell(y*10+6),s))
   if(safe){
    if(time>=(s.forwardAt||0)&&step(front,next.r)){
     s.forwardAt=time+.12
     s.transit=time+.4
    }
    transfer=time<(s.transit||0)
   }
  }
 }
 if(stalk?.c===6&&transfer)return

 if(stalk){
  const {q,p}=stalk,o=cell(p)
  if(s.stalk!==q){s.stalk=q;s.since=time;s.seen=false}
  if(engaged.length)s.seen=true
  // Removing the last stalk restores its belt weight. Never remove a
  // stalk while it can still hit another zombie at the same location.
  if(!engaged.length&&(s.seen||time-s.since>.6)&&!q.fooding&&q.shovelable?.()&&
    !q.endangered&&!o.tombstone&&o.getAllPlants().length===1&&ui.index===-1){
   ui.tryChangingIndex(-2)
   if(ui.index===-2){
    try{o.removePlant()}finally{if(ui.index===-2)ui.tryChangingIndex(-1)}
    if(!o.getAllPlants().includes(q)){s.stalk=null;s.until[p]=0;return}
   }
  }
 }
 if(!stalk&&ready[celery]){
  for(const t of enemies){
   if(front&&railTarget===t){
    if(front.r===t.r&&cell(front.p).cart===front.cart&&use(celery,[front.p],t.z))return
    if(transfer&&t.x>=4.85)break
   }
   const spots=spotsFor(t)
   if(use(celery,spots,t.z))return
  }
 }
 const beds=[32,22,42,12,52].filter(p=>!ice.some(v=>v.p===p))
 const adjacent=p=>ice.filter(v=>Math.abs(v.p-p)===10).length
 beds.sort((a,b)=>adjacent(b)-adjacent(a))
 use(mush,beds)
}
