const mush = 'glaciershroom'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===3 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===mush &&
    l.StageModule==="RTID(HalloweenStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[IceShroom3]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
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
  s.at=now+38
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
   const {p,cf,i,k}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{if(open(p,k))cell(p).PlaceUIPlant()}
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
   if(!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false).length!==1)return false
   cell(p).plantfood()
   s.boost=now+1550
   return true
  }
  play({s,now,ui,time:a.gamedTime??now/1000,cell,plants,zombies,carts,ice,use,feed,sun,pf,ready,wave:a.currentWave})
 })
}
function freeze(s,time,ice,enemies,wanted){
 if(!wanted||time<(s.nextIce||0)||!enemies.some(t=>!(t.z.freeze>.65)))return
 if(ice.some(v=>v.q.fooding||v.q.switching&&v.q.sleeping<=0))return
 const v=ice.filter(v=>v.q.Attackable?.()).sort((a,b)=>Number(a.q.lit)-Number(b.q.lit))[0]
 if(v?.q.specialPlantOnMouseDown())s.nextIce=time+4.55
}
function play({s,now,cell,ui,plants,zombies,use,feed,pf,wave,time}){
 const guns=plants.filter(v=>v.k==='banana')
 const ready=guns.filter(({q})=>q.sniperPlantLocatable?.()&&q.baseLocatable?.())
 const ice=plants.filter(v=>v.k===mush)
 const targets=zombies.filter(t=>t.x<=10.2&&t.x>0)
 const recent=s.shots=(s.shots||[]).filter(a=>a.end>time)
 const threatened=targets.some(t=>t.x<5.3)
 if(targets.length)freeze(s,time,ice,targets,threatened||targets.length>=3||targets.some(t=>t.giant&&t.x<8.7))
 if(ready.length&&targets.length){
  let best=0,aim
  for(const t of targets){
   const remaining=t.hp-recent.filter(a=>a.ids.includes(t.z)&&a.r===t.r&&Math.abs(a.c-t.x)<=1.65).length*1200
   if(remaining<=0||t.z.invincible)continue
   t.need=remaining
   const stunned=t.z.freeze>0||t.z.stun>0||t.z.isWalking===false
   t.pos=t.x-(stunned?0:t.giant?.25:.43)
  }
  for(let r=1;r<=5;r++)for(let c=1;c<=9;c++){
   const group=targets.filter(t=>t.r===r&&t.need>0&&Math.abs(t.pos-c)<=1.28)
   let value=0
   for(const t of group){
    const urgency=t.x<3.5?9:t.x<5?4:t.x<6?2:1
    const score=(Math.min(1200,t.need)+350+(t.need<=1200?280:0))*urgency
    value+=score*(1-.1*Math.abs(t.pos-c))*(1+.065*(10-t.x))
   }
   if(group.length===1&&!group[0].giant&&group[0].x>6&&ready.length<3&&wave<12)value=0
   if(value>best){best=value;aim={r,c,group}}
  }
  if(aim){
   const {r,c,group}=aim,q=ready[0].q
   q.locateStart()
   if(ui.currentSniperPlant===q){
    q.trigger(cell(r*10+c))
    recent.push({r,c,ids:group.map(t=>t.z),end:time+1.6})
   }
  }
 }
 if(use('banana',[31,11,51,21,41,32,12,52,22,42]))return
 if(use(mush,[23,43,33,22,42,13,53]))return
 if(pf&&targets.length&&!ready.length&&(threatened||targets.length>=5||wave===12)){
  const dormant=ice.find(v=>v.q.sleeping>0&&!v.q.lit)
  if(dormant&&targets.some(t=>!(t.z.freeze>1))&&feed(dormant))return
  feed(guns.filter(v=>v.q.coolingdown>1).sort((a,b)=>b.q.coolingdown-a.q.coolingdown)[0])
 }
}
