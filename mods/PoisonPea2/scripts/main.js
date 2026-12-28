const pea = 'poisonpeashooter'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===2 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===pea &&
    l.StageModule==="RTID(EightiesTutorialStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[PoisonPea2]',className,String(e));if(s)s.warned=true}}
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
   if(k==='hotpotato')return !!o.tombstone?.hotpotato&&o.putPlantTypeAvailable(true,k,true,false)
   if(o.tombstone)return false
   const existing=o.getAllPlants()
   if(existing.length)return k==='chardguard'&&existing.some(q=>
    type(q.Plant_Type)===k&&q.leftBounceTime===0&&o.replantable?.(q.ID)===q)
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
   if([pea,'sporeshroom','puffshroom'].includes(k))ready[k]={cf,i:8}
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
    const giant=k.includes('gargantuar'), sprint=k.includes('allstar')&&z.isRunning!==false
    const urgent=sprint||/explorer|punk|hunter|jane|dodo|pelican|superfan/.test(k)
    const poison=(z._poison_stacked||[]).reduce((t,v)=>t+Math.max(0,v.duration)*v.DPS,0)
    const doomed=Number.isFinite(z.health)&&poison>=z.health+1
    const score=(10-x)*6+(giant?17:0)+(urgent?14:0)+(sprint?34:0)+Math.min(12,hp/220)-(doomed?45:0)
    zombies.push({z,r,x,k,hp,giant,sprint,urgent,poison,doomed,score})
   }
  }
  zombies.sort((a,b)=>b.score-a.score)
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
  const step=(v,row)=>{
   if(!v||row===v.r||row<1||row>5)return false
   const dest=cell(v.p+(row>v.r?10:-10)),cart=cell(v.p).cart
   if(!cart||!dest?.rail||dest.cart||dest.occupied||!cart.canMoveToLnC?.(dest))return false
   if(row<v.r)cart.moveUp()
   else cart.moveDown()
   return dest.cart===cart
  }
  play({s,now,cell,plants,zombies,carts,ice,use,feed,step,sun,pf,ready,wave:a.currentWave})
 })
}
const rows=[1,2,3,4,5]
const lane=(zombies,r)=>zombies.filter(z=>z.r===r)
const count=(plants,k,r)=>plants.filter(v=>v.k===k&&(!r||v.r===r)).length
const nearest=(zs,c)=>zs.filter(z=>z.x>c-.4).sort((a,b)=>a.x-b.x)[0]


// Bait a charge before dodging. Once Punch starts the runner has lost
// its speed bonus, but the game has not selected the victim of the hit yet.
const safeRail=(v,y,carts)=>{
 if(y<1||y>5)return false
 if(v.c===4)return v.r<=2?y<=2:y>=4
 if(v.c===1)return !carts.some(t=>t.c===1&&t.r!==v.r&&(t.r-v.r)*(t.r-y)<=0)
 return true
}
function intercept(movable,zombies,carts){
 const orders=new Map()
 const charges=zombies.filter(z=>z.sprint).sort((a,b)=>a.x-b.x)
 // Hold a cart already in the path, even when another shooter is reloading.
 for(const z of charges){
  const choices=movable.filter(v=>v.r===z.r&&z.x-v.c>-.35&&z.x-v.c<1.85&&!orders.has(v))
  const here=choices.sort((a,b)=>b.c-a.c)[0]
  if(here)orders.set(here,z)
 }
 // Different runners require different carts. Prefer the outer columns so
 // the two rear shooters keep firing after the charge has been interrupted.
 for(const z of charges){
  if([...orders.values()].includes(z))continue
  let best=-Infinity,pick
  for(const v of movable){
   if(orders.has(v)||!safeRail(v,z.r,carts))continue
   const steps=Math.abs(v.r-z.r),gap=z.x-v.c
   if(gap<steps*.23-.1)continue
   const score=v.c*10-steps*3+(steps===0?6:0)-(v.k===pea?9:0)+(v.k==='puffshroom'?20:0)
   if(score>best){best=score;pick=v}
  }
  if(pick)orders.set(pick,z)
 }
 return orders
}
const spore='sporeshroom'
const railCell=(t,r,c)=>t.c===c&&(c!==4||(t.r<=2?r<=2:r>=4))
// A marked zombie converts on its own tile after a 0.3 s death animation.
// Track the last occupied tile even if the zombie leaves the lane pool.
function receive(s,zombies,empty,step,now){
 const held=new Set(),marked=new Map()
 const time=Number.isFinite(s.a.gamedTime)?s.a.gamedTime:now/1000
 if(!s.drops)s.drops=new Map()
 for(const t of zombies){
  if(!t.z.CarriedSporeShroom)continue
  const c=(t.z.inLnC?.cIndex??(Math.round(t.x)-1))+1
  marked.set(t.z,{r:t.r,c})
 }
 for(const [z,last] of s.marked||[]){
  if(marked.has(z))continue
  const c=(z.inLnC?.cIndex??(last.c-1))+1,r=(z.inLnC?.lIndex??(last.r-1))+1
  if(z.dead||z.blew||z.health<=0||!z.CarriedSporeShroom)s.drops.set(10*r+c,time+.42)
 }
 s.marked=marked
 for(const [p,until] of s.drops)if(time>until)s.drops.delete(p)
 for(const v of empty){
  let goal=0,best=-Infinity
  for(const [p,until] of s.drops){
   const y=Math.floor(p/10)
   if(!railCell(v,y,p%10))continue
   const score=5000-Math.abs(y-v.r)*30-until
   if(score>best){goal=y;best=score}
  }
  for(const t of zombies){
   if(!railCell(v,t.r,v.c)||t.sprint)continue
   const d=(t.z.inLnC?.cIndex??(Math.round(t.x)-1))+1-v.c
   if(d<0||d>2)continue
   const score=(t.z.CarriedSporeShroom?500:0)+(t.doomed?130:0)+
    (d===0?220:d===1?75:0)+Math.max(0,120-t.z.health*.35)+(v.r===t.r?24:0)
   if(score>best){goal=t.r;best=score}
  }
  if(goal){
   held.add(v.cart)
   if(v.r!==goal)step(v,goal)
  }
 }
 return held
}
// Keep the two poison shooters on the shared rear rail in vertical order.
// Assign them as a pair so the idle one never blocks its neighbour.
function rearPair(movable,lines,orders,risk,shift,moved){
 const pair=movable.filter(v=>v.c===1&&v.k===pea).sort((a,b)=>a.r-b.r)
 if(pair.length!==2||pair.some(v=>orders.has(v)||moved.has(v.q)))return
 const score=(v,r)=>{
  const z=nearest(lines[r],1)
  if(risk(r,1)&&!z?.sprint)return -200
  let value=z&&!z.doomed?55+z.score+Math.min(12,lines[r].length*3)-Math.min(24,z.poison/4):0
  if(v.r===r&&z&&!z.doomed&&v.q.shooting&&v.q.shootCD>.65)value+=90
  return value-Math.abs(r-v.r)*2
 }
 let best=-Infinity,a=1,b=5
 for(let i=1;i<5;i++)for(let j=i+1;j<=5;j++){
  const value=score(pair[0],i)+score(pair[1],j)
  if(value>best){best=value;a=i;b=j}
 }
 if(a>pair[0].r){shift(pair[1],b);shift(pair[0],a)}
 else{shift(pair[0],a);shift(pair[1],b)}
 for(const v of pair)moved.add(v.q)
}

function play({s,now,cell,plants,zombies,carts,use,step,feed,ready,wave}){
 const empty=carts.filter(v=>!plants.some(t=>t.p===v.p)&&!cell(v.p).plantSpawning)
 const held=receive(s,s.a.cowboyMinigameWaiting?[]:zombies,empty,step,now)
 const card=Object.keys(ready)[0]
 if(card&&s.a.cowboyMinigameWaiting){
  // Place the permanent rear line first. Reserve columns 3, 4, 6 and 7
  // for new spore plants. Short-lived puffs take the stationary squares.
  const priority=card===pea?[1,2,3,4,6,7]:card===spore?[2,3,1,4,6,7]:[7,6,4,3,2,1]
  const targets=empty.filter(v=>!held.has(v.cart)).sort((a,b)=>priority.indexOf(a.c)-priority.indexOf(b.c)||
   lane(zombies,b.r).length-lane(zombies,a.r).length).map(v=>v.p)
  const fixed=[35,25,45,15,55,34].sort((a,b)=>lane(zombies,Math.floor(b/10)).length-lane(zombies,Math.floor(a/10)).length)
  const backup=empty.filter(v=>held.has(v.cart)&&!s.drops.has(v.p)).map(v=>v.p)
  const places=card==='puffshroom'?[...fixed,...targets,...backup]:[...targets,...backup,...fixed]
  if(use(card,places))return
  // Last resort if every planting site is taken: recycle the oldest
  // stationary puff through the game's shovel, never a permanent shooter.
  if(card==='puffshroom'&&!empty.length&&fixed.every(p=>cell(p).getAllPlants().length)&&
     cell(11).UIInGame?.shovel?.node?.activeInHierarchy&&now>=(s.recycle||0)){
   const spent=plants.filter(v=>fixed.includes(v.p)&&v.k==='puffshroom'&&v.q.shovelable?.())
    .sort((a,b)=>a.q.lifeCD-b.q.lifeCD)[0]
   if(spent){s.recycle=now+1500;cell(spent.p).removePlant()}
  }
  return
 }
 if(!zombies.length||s.a.cowboyMinigameWaiting)return
 if(!s.routes)s.routes=new WeakMap()
 const movable=plants.filter(v=>cell(v.p).cart&&!v.q.fooding)
 const orders=intercept(movable,zombies,carts)
 const busy=[0,0,0,0,0,0],moved=new Set()
 const lines=[[],...rows.map(r=>lane(zombies,r))]
 // A winding-up attacker is dangerous even after its centre passes the cart.
 const risk=(y,c)=>lines[y].reduce((value,z)=>{
  const d=z.x-c
  if(d<-.95||d>2.1)return value
  if(z.z.switching&&(z.giant||z.k.includes('allstar')))return 1000
  if(z.sprint)return Math.max(value,80)
  if(z.giant&&d<1.45)return Math.max(value,60)
  return Math.max(value,d<.93?40:0)
 },0)
 function shift(v,y){
  if(y===v.r)return
  if(step(v,y)){moved.add(v.q);s.routes.delete(v.q)}
 }
 // Move threatened carts first. Do not go back until the hit has resolved.
 for(const v of movable){
  const {r,c}=v,threat=risk(r,c)
  if(threat<1000&&orders.has(v))continue
  if(!threat)continue
  const exits=[r-1,r+1].filter(y=>safeRail(v,y,carts)&&cell(10*y+c)?.rail&&!cell(10*y+c).cart)
   .sort((a,b)=>risk(a,c)-risk(b,c))
  if(exits.length&&risk(exits[0],c)<threat)shift(v,exits[0])
 }
 for(const [v,z] of orders){
  if(moved.has(v.q))continue
  const next=v.r+Math.sign(z.r-v.r)
  if(risk(next,v.c)<1000)shift(v,z.r)
 }
 rearPair(movable,lines,orders,risk,shift,moved)
 const top=zombies[0]
 if((top.x<4.5||wave===10)&&feed(movable.find(v=>v.k===pea&&v.r===top.r&&!orders.has(v)&&!moved.has(v.q)&&!risk(v.r,v.c))))return
 movable.sort((a,b)=>(a.k===pea?0:1)-(b.k===pea?0:1)||a.c-b.c)
 for(const v of movable){
  const {c,r,q,k}=v,puff=k==='puffshroom'
  if(moved.has(q)||orders.has(v))continue
  const target=nearest(lines[r],c),old=s.routes.get(q)
  let best=-Infinity,goal=r
  for(const y of rows){
   if(!safeRail(v,y,carts))continue
   const next=r+Math.sign(y-r)
   if(risk(y,c)||risk(next,c))continue
   const line=lines[y],z=nearest(line,c)
   let score=-24
   if(z){
    score=z.score+Math.min(13,line.length*4)
    if(k===pea)score+=Math.min(12,z.hp/130)-Math.min(15,z.poison/7)+(/armor4/.test(z.k)?7:0)
    if(puff)score+=z.x-c<3.6?10:-22
    if(k===spore&&!z.z.CarriedSporeShroom&&!z.z.ImmuneToSporeShroom&&z.x<=10.3){
     const receiver=empty.some(t=>railCell(t,y,t.c)&&z.x-t.c>=-.45&&z.x-t.c<=2.6)
     score+=receiver?37:14
    }
    if(z.k.includes('8bit')&&z.x<4)score+=30
   }
   score-=busy[y]*(z?.giant||z?.x<3.8?7:26)
   score-=Math.abs(r-y)*1.2
   if(r===y)score+=2
   if(old?.row===y&&now<old.until&&z&&!z.doomed)score+=38
   if(score>best){best=score;goal=y}
  }
  if(!risk(r,c)&&target&&((q.shooting&&q.shootCD>.65)||(k===spore&&q._shooting&&q.shootCD>1.7)))goal=r
  if(!old||goal!==old.row||now>=old.until)s.routes.set(q,{row:goal,until:now+850})
  if(goal!==r)step(v,goal)
  busy[goal]++
 }
}
