// RockPilot 42. All positions use row*10+column, one-based.
const B='strawburst',H='hollyknight',P='phatbeet',S='sporeshroom',L='loquat'
const types=[B,H,P,S,L],rows=[1,2,3,4,5],ends=[20500,19000,14500,9000,4500,0]
const row=p=>Math.floor(p/10),key=x=>String(x??'').toLowerCase().trim().replace(/^rtid\(/,'').split('@')[0]
const type=c=>key(c?.Type||c?.ca?.Type||c?.PF?.CODENAME)
const active=g=>g?.gameStarted&&!g.paused&&!g.gameOver&&!g.gameWon&&!g.gameLost&&
 +g.levelDefinition?.LevelNumber===42&&g.levelDefinition.Name==='[EIGHTIES_LEVEL_NAME]'&&
 g.levelDefinition.StageModule==='RTID(EightiesStage@LevelModules)'
const round=v=>Math.round(v*100)/100
const usable=q=>!q.dead&&!q.fooding&&!q.leapTween&&!q.sheepend
const best=(arr,score)=>arr.reduce((a,b)=>!a||score(b)>score(a)?b:a,null)
const blocked=(u)=>u?.indexLocked||u?.paused||u?.index!==-1
const damage=[200,400,900]
export function setup(ctx){
 let live=true,g,board,belt,food,s,errors=0,seq=0
 const cell=p=>board[row(p)-1][p%10-1]
 function log(k,v,flush=false){
  if(!s)return
  s.buf.push([round(s.t),k,v])
  if(!flush&&s.buf.length<16&&s.t<s.save)return
  try{
   const data=JSON.stringify(s.buf).replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
   globalThis.localStorage?.setItem('RockPilot42.v1.'+s.slot+'.'+s.part%60,
    'RP42BEGIN|'+s.id+'|'+s.part+'|'+data.length+'|'+data+'|RP42END')
  }catch{}
  s.buf=[];s.part++;s.save=s.t+3
 }
 function finish(reason){
  if(s)log('end',reason,true)
  g=s=null
 }
 ctx.events.onDispose(()=>{live=false;finish('dispose');board=belt=food=null})
 function watch(className,methodName,fn){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const ret=callNext()
   if(live)try{fn(a,args?.[0])}catch(err){
    if(errors++<5){log('error',[className,String(err)],true);console.error('[Rock42]',err)}
   }
   return ret
  }})
 }
 watch('Square','update',a=>board=a.inLawnLnCs)
 watch('Conveyor','update',a=>belt=a)
 watch('PlantFoodCount','update',a=>food=a)
 watch('plantFood','specialDroppingUpdate',d=>{
  if(active(g)&&s&&s.board===board&&!cell(11).UIInGame?.paused&&food&&!food.full()&&
   d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&d.collectable())d.collect()
 })
 watch('levelController','onDisable',a=>{if(a===g)finish(a.gameWon?'won':a.gameLost?'lost':'exit')})
 watch('levelController','update',tick)
 // Keep animation polling as a fallback when the game registers only base tomb hooks.
 try{watch('EightiesSpeaker','playCharging',o=>{
  if(s&&active(g))s.charge.set(o,s.t)
 })}catch{}
 function newGame(a){
  if(s)finish('reset')
  g=a
  const now=Date.now()
  s={board,id:now+'-'+(++seq),slot:(now+seq)%3,part:0,buf:[],save:0,t:0,clock:a.gamedTime,
   next:0,snap:0,stage:-1,charge:new WeakMap(),ages:new WeakMap(),wait:new Map(),shot:[],
   leaf:0,feed:0,leafWait:new Map(),flying:[],since:0}
  log('start',['1.3.0',a.difficulty],true)
 }
 function tick(a,dt){
  if(!active(a)){
   if(s&&a===g&&!a.paused)finish(a.gameWon?'won':a.gameLost?'lost':'exit')
   return
  }
  if(!board?.[4]?.[8])return
  const ui=cell(11).UIInGame
  if(!ui||ui.paused||ui.exitNextTick||ui.restartNextTick)return
  if(!s||a!==g||s.board!==board||a.gamedTime<s.clock-.1)newGame(a)
  const step=Number.isFinite(a.gamedTime)&&Number.isFinite(s.clock)&&a.gamedTime>s.clock?a.gamedTime-s.clock:dt
  s.clock=a.gamedTime
  const t=s.t+=Math.min(.5,Math.max(0,step??.016))
  if(t<s.next)return
  s.next=t+.04
  const x0=cell(11).node.worldPosition.x,dx=cell(12).node.worldPosition.x-x0
  if(!(dx>0))return
  let boss=null
  const plants=[],at=new Map(),lanes=[[]],charges=[],marked=new Set(),tombs=[]
  for(const r of rows){
   const zs=lanes[r]=[]
   for(const z of cell(r*10+1).inLane?.zombiePool?.()||[]){
    if(!z||z.dead||z.hypnotized)continue
    const k=key(z.Zombie_Type).replace(/^eighties_/,'')
    if(k==='zombossmech_eighties2'||(z.ZombieSort===2&&z.currentMechStages?.length===6)){boss=z;continue}
    if(z.displayed||z.dirtSpawning||z.teleporting||z.iceblocked)continue
    const x=1+((z.worldPositionX??z.shadeSocket?.worldPosition?.x)-x0)/dx
    if(!Number.isFinite(x)||x>10.5)continue
    const hp=z.totalHealth?.()??z.health
    if(hp>0)zs.push({k,x,hp,r,fast:k==='skunk'&&z.running!==false,cd:z.SkunkCD,walking:z.isWalking})
   }
   zs.sort((a,b)=>a.x-b.x)
   for(let c=1;c<=7;c++){
    const p=r*10+c,o=cell(p),box=o.tombstone
    if(box&&!box.dead){
     tombs.push([p,round(box.health)])
     if(c===7){
      const an=box.db?.armature?.()?.animation
      const name=an?.lastAnimationName||an?.lastAnimationState?.name||box.db?.animationName
      if(name==='Charge'||box.willCharge){
       if(!s.charge.has(box))s.charge.set(box,t)
      }else if(name==='Idle'&&box.Idling)s.charge.delete(box)
      if(s.charge.has(box))charges.push({p,r,hp:box.health,age:t-s.charge.get(box)})
     }
    }
    for(const q of o.getAllPlants()){
     if(q.dead)continue
     if(!s.ages.has(q))s.ages.set(q,t)
     const item={p,r,c,q,k:key(q.Plant_Type),born:s.ages.get(q)}
     plants.push(item);at.set(p,item)
    }
   }
  }
  if(!boss||!(boss.health>0)||!Number.isInteger(boss.currentStage)){
   if(t>=s.snap){log('waitingForBoss',[a.currentWave,cardsSeen()],true);s.snap=t+6}
   return
  }
  function cardsSeen(){return belt?.getCards?.().map(type)??[]}
  const stage=boss.currentStage
  if(stage<0||stage>5)return
  const left=boss.health-ends[stage],queued=boss.willChangeStage>=0
  if(s.hp!==undefined&&s.hp!==boss.health&&s.shot.length)log('impact',[s.hp,boss.health,stage+1])
  s.hp=boss.health
  if(stage!==s.stage){s.stage=stage;s.since=t;log('stage',[stage+1,boss.health],true)}
  if(boss.aiming)for(const m of boss.targetLocators||[]){
   const o=m?.inLnC
   if(o)marked.add(10*(o.lIndex+1)+o.cIndex+1)
  }
  const cards=belt?.node?.activeInHierarchy===false?[]:(belt?.getCards?.()||[]).filter(c=>types.includes(type(c)))
  const berries=plants.filter(a=>a.k===B).sort((a,b)=>a.born-b.born)
  const danger=r=>lanes[r][0]?.x??20
  // In punk music a veteran releases skunks into its own or either adjacent lane.
  // Use the actual runner and adjacent veterans. Record spawn timers to check the next release.
  const punk=stage===1||stage===4||stage===0&&left<650
  const groupRisk=lanes.slice(1).flat().filter(z=>z.k==='punk_veteran')
  const risk=[null]
  for(const r of rows){
   const fast=lanes[r].find(z=>z.fast||punk&&z.k==='skunk')
   const vets=groupRisk.filter(z=>Math.abs(z.r-r)<=1)
   const front=Math.min(...vets.map(z=>z.x),20)
   const rear=[1,2].filter(c=>{const a=at.get(r*10+c);return a&&a.k!==L&&!marked.has(a.p)})
   // A resting berry can be eaten in four seconds without ever firing.
   const exposed=!rear.length
   const stop=fast?plants.filter(a=>a.r===r&&a.c<=fast.x+.16&&a.k!==L&&
     !marked.has(a.p)).sort((a,b)=>b.c-a.c)[0]:null
   const pinned=!!stop&&fast.x-stop.c<.82
   const gap=fast&&fast.x<4.8&&(!stop||stop.k===B&&
     (stop.q.growthStage<0||stop.q.firing)||stop.q.health<110)
   const urgent=!!gap
   const priority=fast&&fast.x<5.8?4:punk&&front<5?3:punk&&front<9?2:front<5?1:0
   risk[r]={fast,front,priority,exposed,urgent,stop,pinned}
   if(fast){
    fast.critical=urgent
    fast.anchor=stop?stop.c+.51:0
   }
   if((fast&&fast.x<3||priority>=3&&exposed)&&!(s.laneLog?.[r]>t)){
    s.laneLog??={};s.laneLog[r]=t+.55
    log('threat',[r,fast?round(fast.x):null,round(front),rear,stop?.p,stop?.q.health,urgent,vets.map(z=>[z.r,round(z.x),round(z.cd)])])
   }
  }
  const loss=p=>marked.has(p)||charges.some(h=>h.r===row(p))
  const hit=d=>stage===5?d>=left:d>left
  s.shot=s.shot.filter(v=>v.until>t)
  if(t>=s.snap){
   s.snap=t+(risk.some(v=>v?.urgent) ? .21 : punk ? .75 : 2)
   log('board',{stage:stage+1,hp:boss.health,wait:queued,food:food?.plantFoodNum,
    cards:cards.map(type),boxes:tombs,charge:charges.map(o=>o.p),aim:[...marked],
    plants:plants.map(({p,q,k})=>[p,k,round(q.health),q.growthStage??q.leftPrj]),
    lanes:lanes.slice(1).map(l=>l.map(z=>[z.k,round(z.x),round(z.hp)]))})
  }
  if(ui.indexLocked)return
  if(s.pending){
   const h=s.pending;s.pending=null
   if(ui.index===8&&ui.currentFreeCF===h.card){
    try{
     if(cards.includes(h.card)&&type(ui.currentCF)===type(h.card)&&legal(h.p,h.card)){
      const o=cell(h.p)
      o.PlaceUIPlant()
      const ok=ui.index===-1||!!o.plantSpawning
      if(ok&&s.reuse?.p===h.p)s.reuse=null
      log('plant',[h.p,h.kind,ok]);s.wait.set(h.p,t+(ok ? .48 : .25))
     }
    }finally{if(ui.index===8&&ui.currentFreeCF===h.card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(blocked(ui))return
  function legal(p,card){
   const o=cell(p)
   if(o.tombstone||o.occupied||o.plantSpawning||marked.has(p)||s.wait.get(p)>t)return false
   const item=at.get(p)
   if(item)return item.k===H&&type(card)===H&&usable(item.q)&&!item.q.shooting&&
     item.q.ID!=null&&!!o.replantable?.(item.q.ID)
   return o.putPlantTypeAvailable(true,card.Type||card.ca?.Type,true,false)
  }
  // LnC.plantfood() can feed every eligible plant on a tile. Never share a dose with another type.
  const crisis=risk.some(v=>v?.urgent)
  const targets=a=>lanes[a.r].filter(z=>z.x>=a.c-.35&&z.x<8.6)
  if(food?.plantFoodNum>0&&t>=s.feed&&!queued&&!boss.introing){
   const breach=rows.some(r=>danger(r)<2.9)||crisis
   const last=stage===5
   const candidates=[]
   for(const a of berries){
    const {p,q,r}=a,level=q.growthStage,o=cell(p)
    if(!usable(q)||q.firing||!q.foodable||!o.foodable?.()||![-1,0,1,2].includes(level))continue
    const recipients=o.getAllPlants(false).filter(v=>v.foodable&&!v.fooding)
    if(recipients.length!==1||recipients[0]!==q)continue
    const save=marked.has(p)&&boss.shootCountDownSec<=.5
    const clear=targets(a).every(z=>z.hp<=400||z.x>=6.85)
    // Let a mature berry launch before reloading it. A finishing hit or an imminent breach takes priority.
    if(level===2&&!save&&!breach&&!(last&&left<=400))continue
    const score=(save?180:loss(p)?-65:0)+[80,48,18,0][level+1]+(clear?36:0)
      +(danger(r)>8.6?12:0)+(q.health<100?5:0)
    candidates.push({p,q,score,level,why:save?'saveBerry':last?'finish':breach?'clear':'reload'})
   }
   const u=best(candidates,a=>a.score)
   if(u){
    const before=food.plantFoodNum
    cell(u.p).plantfood()
    const ok=food.plantFoodNum<before||u.q.fooding
    s.feed=t+(ok?1.55:.4)
    log('food',[u.p,u.why,before,ok,B,u.level,boss.health],true)
    if(ok){
     s.refilled=u.q
     s.snap=0
     return
    }
   }
  }
  // Avoid double spending on a threshold. Crowd shots are deliberately not credited to the boss.
  let incoming=s.shot.reduce((v,h)=>v+(h.direct?h.d:0),0)
  const fruit=berries.filter(a=>usable(a.q)&&!a.q.firing&&a.q.growthStage>=0)
  for(const a of fruit.sort((a,b)=>Number(loss(b.p))-Number(loss(a.p))||b.q.growthStage-a.q.growthStage)){
   const {q,p,r}=a,level=q.growthStage,d=damage[level],zs=targets(a),z=zs[0]
   if(!d||boss.introing)continue
   const urgent=loss(p),spend=urgent||z&&(z.x<3.0||z.k==='mc'&&z.x<5.3)
   let why=''
   if(urgent)why='salvage'
   else if(z){
    const cluster=zs.filter(v=>v.x<=z.x+1.4).length
    const protectedFruit=stage===0&&berries.indexOf(a)<2&&level===1&&z.x>=3.8&&!urgent
    if((z.fast||punk&&z.k==='skunk')&&(risk[r].urgent||risk[r].stop?.p===p)&&z.x<6.9)why='intercept'
    else if(!protectedFruit&&(spend||level===2||level===1&&(z.x<5||cluster>=3)))why='defend'
   }else if(!queued&&!hit(incoming)){
    const keep=stage===0&&berries.indexOf(a)<2&&t-s.since<57&&
      !(t-s.since>34&&plants.filter(a=>a.k===S).length<2)
    const alone=risk[r].front<8.6&&!plants.some(v=>v!==a&&v.r===r&&v.c<=3&&v.k!==L)
    if(stage===1&&level===0&&alone&&left-incoming>=200&&a.c<=2&&t-a.born<4.5)continue
    const grow=(stage!==1)&&left-incoming>1800&&level<2
    if((!keep||s.refilled===q&&level===2)&&(!grow||hit(incoming+d)))why=stage===1?'burst':'boss'
   }
   if(!why||!q.specialPlantOnMouseDown?.())continue
   if(s.refilled===q)s.refilled=null
   const direct=!z&&!queued
   if(direct)incoming+=d
   s.shot.push({until:t+1.43,d,direct})
   log('fire',[p,level,why,z?.k??'boss',boss.health])
  }
  // A leaf is aimed through the same locator and trigger used by a manual plant.
  s.flying=s.flying.filter(v=>v.until>t)
  if(t>=s.leaf){
   const shooter=best(plants.filter(a=>a.k===H&&usable(a.q)&&a.q.sniperPlantLocatable?.()&&
     a.q.baseLocatable?.()),a=>(loss(a.p)?20:0)+3-a.q.leftPrj)
   if(shooter){
    const goals=[]
    // Aim at the centre of a group, including neighbouring lanes. Account for leaves in flight.
    const mobs=lanes.slice(1).flat()
    for(const z of mobs){
     // Predict contact with the first surviving blocker before placing the leaf.
     const runner=z.fast||punk&&z.k==='skunk'
     z.projected=runner?Math.max(z.anchor||0,z.x-(punk?2.25:1.5)):z.x-.2
     for(const v of s.flying)if(Math.abs(v.r-z.r)<=1&&Math.abs(z.projected-v.c)<1.5)
      z.projected=Math.min(9.45,z.projected+1)
    }
    for(const r of rows){
     for(let c=crisis?1:2;c<=8;c++){
      const p=r*10+c
      let score=0,dist=0
      for(const z of mobs){
       if(Math.abs(z.r-r)>1||z.projected>=6.7||Math.abs(z.projected-c)>1.43)continue
       const x=z.projected
       const danger=(x<3.8?70:x<5?30:x<6.6?13:5)+(z.k==='gargantuar'?16:0)
       score+=danger+(z.critical&&z.x<4.85?800:0)+(punk&&z.k==='punk_veteran'&&z.x<5.9?90:0)
       dist+=Math.abs(x-c)+Math.abs(z.r-r)*.12
      }
      if(score)goals.push({p,r,c,score:score-dist+(c>=7?1.8:0)+(score>=800&&c===2?1.7:0)})
     }
     const p=r*10+5
     if(!mobs.length&&!at.has(p)&&!cell(p).tombstone&&!marked.has(p)&&
        !(s.leafWait.get(p)>t)&&!charges.some(h=>h.r===r)&&plants.filter(a=>a.k===H).length>=1)
      goals.push({p,r,c:5,score:1})
    }
    const target=best(goals,v=>v.score)
    if(target){
     const q=shooter.q
     if(q.specialPlantOnMouseDown?.()&&ui.index===-4&&ui.currentSniperPlant===q){
      try{
       q.trigger(cell(target.p))
       s.leaf=t+(target.score>=700 ? .28 : 1);s.leafWait.set(target.p,t+1.15);s.flying.push({...target,until:t+.98})
       log('leaf',[shooter.p,target.p])
      }finally{if(ui.index===-4&&ui.currentSniperPlant===q)ui.tryChangingIndex(-1)}
     }
    }
   }
  }
  if(!cards.length||blocked(ui))return
  // If First Aid is locked, only recycle a solitary empty knight with a replacement in hand.
  const replacement=cards.find(c=>type(c)===H&&c.ca&&c.ca.getSelectable?.()!==false)
  if(!crisis&&replacement&&t>=(s.recycle??0)&&!s.reuse){
   const spent=plants.find(({k,q,p,r,c})=>k===H&&q.leftPrj===0&&usable(q)&&!q.shooting&&
    q.shovelable?.()&&cell(p).getAllPlants().length===1&&cell(p).removePlant&&
    !cell(p).replantable?.(q.ID)&&!cell(p).plantSpawning&&!loss(p)&&danger(r)>c+1.1)
   if(spent){
    ui.tryChangingIndex(-2)
    if(ui.index===-2){
     try{cell(spent.p).removePlant()}finally{if(ui.index===-2)ui.tryChangingIndex(-1)}
     s.reuse={p:spent.p,until:t+1.2};s.recycle=t+1.25
     log('replace',[spent.p]);return
    }
    s.recycle=t+3
   }
  }
  if(s.reuse&&(s.reuse.until<t||!replacement))s.reuse=null
  const reserveCard=punk&&cards.length===1&&type(cards[0])===L&&!risk.some(v=>v?.urgent)&&
    !rows.some(r=>danger(r)<3.25)
  if(reserveCard)return
  const options=[],seen=new Set()
  for(const card of cards){
   const k=type(card)
   if(!card.ca||card.node?.active===false||card.ca.getSelectable?.()===false||seen.has(k))continue
   seen.add(k)
   for(const r of rows){
    const x=danger(r),group=plants.filter(a=>a.r===r&&a.k===k)
    const wave=charges.some(h=>h.r===r)
    const order=(k===S?[1,5,3,2,4]:k===H?[3,2,4,1,5]:[2,4,3,1,5]).indexOf(r)
    const columns=k===B?[1,2,3]:k===S?[2,3,1,4]:k===P?[3,4,5,6]:k===H?[4,3,5,6,2]:[5,4,3,2,6]
    const threat=risk[r]
    if(threat.priority>=2)for(const c of [1,2])if(!columns.includes(c))columns.push(c)
    for(const [i,c] of columns.entries()){
     const p=r*10+c
     if(!legal(p,card))continue
     const q=at.get(p)?.q
     let score=({[B]:95,[H]:68,[S]:86,[P]:78,[L]:5})[k]-i*13-order*2
     if(group.length)score-=k===H?17:47
     if(wave)score-=120
     if(k===B||k===S){
      if(x<=c+.4)score-=65
      if(k===S&&c===1&&[2,4,3].includes(r))score-=26
      if(k===B&&x>=c+.5&&x<=4.6)score+=18
     }else if(k===H){
      if(s.reuse?.p===p)score+=240
      if(q)score+=q.leftPrj===0||q.health<950?52:5
      if(x<6)score+=37-Math.abs(x-.6-c)*16
      if(c===6&&!q)score-=35
     }else if(k===P){
      if(c===6)score+=charges.filter(h=>Math.abs(h.r-r)<=1).length*70
      const n=lanes.slice(1).flat().filter(z=>Math.abs(z.r-r)<=1&&Math.abs(z.x-c)<1.6).length
      score+=Math.min(n,4)*10
      if(x<3.8&&Math.abs(x-c)<1.35)score+=68
     }else{
      const cluster=lanes.slice(1).flat().filter(z=>Math.abs(z.r-r)<=1&&Math.abs(z.x-c)<1.65)
      if(!cluster.length&&cards.length<4)continue
      score+=cluster.length*20+cluster.filter(z=>z.x<3.6).length*78
     }
     if(!wave&&threat.priority>=2&&c<=2&&!q){
      if(threat.urgent&&threat.stop?.k===B&&threat.stop.q.growthStage<0&&c===2&&
         threat.fast.x>=2.15&&[S,H,P].includes(k))score+=380
      // The final tile holds a 40-HP skunk long enough for the next attack.
      if(threat.urgent&&c<=threat.fast.x+.14)score+=k===L?240:420+(c===1?55:0)
      else if(threat.exposed&&k!==L){
       score+=threat.priority*34+(c===1&&threat.priority>=3?76:0)+(r===3?14:0)
       if(threat.front<5)score+=Math.round((5-threat.front)*15)
      }
     }
     if(!wave&&crisis){
      if(k===H&&q&&q.leftPrj===0&&risk.some(h=>h?.urgent&&h.pinned))score+=260
      for(const h of risk)if(h?.urgent&&h.stop?.k===B){
       const z=h.fast
       if(k===P&&Math.abs(z.r-r)<=1&&c===2&&z.x<=4.8&&(h.stop||z.x>=2.55))score+=210
       if(k===L&&z.r===r&&c<=3&&Math.abs(z.x-c)<1.45)score+=310
      }
     }
     if(score>-20||cards.length>=5)options.push({card,p,kind:k,score})
    }
   }
  }
  const h=best(options,v=>v.score)
  if(!h)return
  if(ui.currentFreeCF===h.card)ui.tryChangingIndex(8)
  else belt.chooseCard(h.card,h.card.ca)
  if(ui.index===8&&ui.currentFreeCF===h.card)s.pending=h
  else s.wait.set(h.p,t+.3)
 }
}
