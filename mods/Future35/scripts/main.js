// FuturePilot 35. Positions are one-based row * 10 + column.
const B='bloomerang',W='blover',C='citron',E='electricblueberry',M='empea',H='holonut'
const A='powerplant_alpha',D='powerplant_beta',types=[B,W,C,E,M,H,A,D],rows=[1,2,3,4,5]
const group=k=>k===A?0:k===D?1:-1
const jet=z=>z.k.includes('jetpack')
const heavy=z=>/gargantuar|mech|protector/.test(z.k)
const row=p=>Math.floor(p/10),key=x=>String(x??'').toLowerCase().trim().replace(/^rtid\(/,'').split('@')[0]
const type=c=>key(c?.Type||c?.ca?.Type||c?.PF?.CODENAME)
const active=g=>g?.gameStarted&&!g.paused&&!g.gameOver&&!g.gameWon&&!g.gameLost&&
 +g.levelDefinition?.LevelNumber===35&&g.levelDefinition.Name==='[FUTURE_LEVEL_NAME]'&&
 g.levelDefinition.StageModule==='RTID(FutureNightStage@LevelModules)'
const round=v=>Math.round(v*100)/100
const usable=q=>!q.dead&&!q.fooding&&!q.leapTween&&!q.sheepend
const best=(arr,score)=>arr.reduce((a,b)=>!a||score(b)>score(a)?b:a,null)
const blocked=(u)=>u?.indexLocked||u?.paused||u?.index!==-1
export function setup(ctx){
 let live=true,g,board,belt,food,s,errors=0,seq=0
 const cell=p=>board[row(p)-1][p%10-1]
 function log(k,v,flush=false){
  if(!s)return
  s.buf.push([round(s.t),k,v])
  if(!flush&&s.buf.length<16&&s.t<s.save)return
  try{
   const data=JSON.stringify(s.buf).replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
   globalThis.localStorage?.setItem('FuturePilot35.v1.'+s.slot+'.'+s.part%120,
    'FP35BEGIN|'+s.id+'|'+s.part+'|'+data.length+'|'+data+'|FP35END')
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
    if(errors++<5){log('error',[className,String(err)],true);console.error('[Future35]',err)}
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
 function newGame(a){
  if(s)finish('reset')
  g=a
  const now=Date.now()
  s={board,id:now+'-'+(++seq),slot:(now+seq)%3,part:0,buf:[],save:0,t:0,clock:a.gamedTime,
   next:0,snap:0,stage:-1,wait:new Map(),feed:0,link:[0,0],wind:0,emp:0}
  log('start',['1.0.0',a.difficulty],true)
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
  const at=new Map(),plants=[],lanes=[[]],bossRows=new Set(),tiles=new Map()
  for(const r of rows){
   const zs=lanes[r]=[]
   for(const z of cell(10*r+1).inLane?.zombiePool?.()||[]){
    if(!z||z.dead||z.hypnotized)continue
    const k=key(z.Zombie_Type)
    if(k==='zombossmech_future2'||(z.ZombieSort===2&&z.currentMechStages?.length===3)){
     boss=z;bossRows.add(r);continue
    }
    if(z.displayed||z.teleporting||z.iceblocked)continue
    const x=1+((z.worldPositionX??z.shadeSocket?.worldPosition?.x)-x0)/dx
    const hp=z.totalHealth?.()??z.health
    if(Number.isFinite(x)&&x<=10.6&&hp>0)zs.push({k,x,hp,r,emp:z.empCD||0,locked:!!z.BlueBerryCloud})
   }
   zs.sort((a,b)=>a.x-b.x)
   for(let c=1;c<=7;c++){
    const p=r*10+c,o=cell(p),tile=o.FoodLinkTile
    if(tile&&!tile.dead)tiles.set(p,tile)
    for(const q of o.getAllPlants()){
     const k=key(q.Plant_Type)
     if(q.dead||![B,C,E,H].includes(k))continue
     const v={p,r,c,q,k,g:tiles.get(p)?.foodLinkID??-1}
     plants.push(v);at.set(p,v)
    }
   }
  }
  const cards=belt?.node?.activeInHierarchy===false?[]:(belt?.getCards?.()||[]).filter(c=>types.includes(type(c)))
  if(!boss||!(boss.health>0)||!Number.isInteger(boss.currentStage)){
   if(t>=s.snap){log('waiting',[a.currentWave,cards.map(type)],true);s.snap=t+4}
   return
  }
  const stage=boss.currentStage
  if(stage<0||stage>2)return
  if(stage!==s.stage){s.stage=stage;log('stage',[stage+1,boss.health],true)}
  if(bossRows.size===1&&boss.lIndex>=1){bossRows.add(boss.lIndex);bossRows.add(boss.lIndex+1)}
  const anim=boss.body?.db?.armature?.()?.animation?.lastAnimationName||''
  const rush=!!boss.rushing,windup=!!(boss.willRush||boss.rushTween&&!boss.jumpHeightTween&&!rush)
  const target=new Set((boss.targetLocators||[]).map(u=>u.inLnC).filter(Boolean))
  const marked=p=>target.has(cell(p))&&tiles.get(p)?.locatingZomboss===boss
  const bossX=1+((boss.worldPositionX??x0+6*dx)-x0)/dx
  const aim=r=>bossRows.has(r)
  const mobs=lanes.slice(1).flat(),front=r=>lanes[r][0]?.x??20
  const power=food?.plantFoodNum||0
  const walls=plants.filter(v=>v.k===H)
  const shields=walls.filter(v=>v.q.foodShields?.some(z=>!z.dead&&z.health>0))
  const protectedAt=x=>shields.some(v=>v.c<=x+.25)
  const jets=mobs.filter(z=>jet(z)&&!protectedAt(z.x))
  const crisis=mobs.some(z=>!protectedAt(z.x)&&z.x<(jet(z)?3.1:2.6))
  const urgent=crisis||mobs.some(z=>heavy(z)&&z.x<4.5&&!z.locked&&z.emp<1)
  const launching=!!(boss.shooting&&target.size)
  const stable=!boss.jumpHeightTween&&boss.willChangeStage<0
  if(t>=s.snap){
   log('board',{stage:stage+1,hp:boss.health,rows:[...bossRows],x:round(bossX),anim,rush,windup,
    targets:[...target].map(o=>10*o.lIndex+o.cIndex+11),food:power,cards:cards.map(type),
    tiles:[...tiles].map(([p,u])=>[p,u.foodLinkID,marked(p)]),
    plants:plants.map(v=>[v.p,v.k,round(v.q.health),v.q.fooding?1:0,v.q.foodShields?.[0]?.health]),
    lanes:lanes.slice(1).map(zs=>zs.map(z=>[z.k,round(z.x),round(z.hp)]))})
   s.snap=t+(urgent||rush||launching ? .65 : 2.4)
  }
  if(ui.indexLocked||boss.introing)return
  const opening=walls.filter(v=>v.q.fooding||v.q.waiting)
  const exposed=jets.filter(z=>!opening.some(v=>v.c+.85<z.x))
  const needsWind=exposed.some(z=>z.x<3.8&&(!z.locked||z.x<1.45))||exposed.length>=3||exposed.length>=2&&exposed.some(z=>z.x<5)
  const rushBlocked=rush&&plants.some(v=>aim(v.r)&&v.c<bossX&&(v.q.fooding||v.q.invincible))
  const danger=target.size&&plants.some(v=>target.has(cell(v.p))&&[C,E,H].includes(v.k))
  const empBoss=stable&&!(boss.mechStunningCD>.12)&&(launching&&danger||rush||boss.summonning&&mobs.length>=5)
  const robots=mobs.filter(z=>heavy(z)&&z.emp<1&&!z.locked)
  const inRange=(r,c,y,x)=>Math.abs(y-r)<=2&&Math.abs(x-c)<=(Math.abs(y-r)<2?2.5:1.5)
  function empValue(r,c){
   const bossHit=empBoss&&[...bossRows].some(y=>inRange(r,c,y,bossX))
   const hits=robots.filter(z=>inRange(r,c,z.r,z.x))
   const worth=hits.length>=2||hits.some(z=>z.x<4.2)
   if(!worth&&!bossHit)return 0
   return (bossHit?(rush?850:launching?420:210):0)+hits.length*75+(worth?150:0)
  }
  function legal(p,card){
   const o=cell(p),v=at.get(p),k=type(card),r=row(p),c=p%10
   if(!o||o.occupied||o.tombstone||o.plantSpawning||o.sheep||o.crackleCountdown>0||s.wait.get(p)>t)return false
   if(group(k)>=0){
    if(tiles.has(p)||target.has(o)||v&&(!usable(v.q)||v.k===B))return false
   }else if(v||o.getAllPlants().length)return false
   if(k===W)return t>=s.wind&&(needsWind||rush&&!rushBlocked&&aim(r)&&c<bossX)&&o.putPlantTypeAvailable(true,k,true,false)
   if(k===M)return t>=s.emp&&empValue(r,c)>0&&o.putPlantTypeAvailable(true,k,true,false)
   if((rush||windup)&&aim(r)||target.has(o))return false
   return o.putPlantTypeAvailable(true,k,true,false)
  }
  if(s.pending){
   const h=s.pending;s.pending=null
   if(ui.index===8&&ui.currentFreeCF===h.card){
    try{
     if(cards.includes(h.card)&&h.k===type(ui.currentCF)&&legal(h.p,h.card)){
      const o=cell(h.p)
      o.PlaceUIPlant()
      const ok=ui.index===-1||!!o.plantSpawning
      s.wait.set(h.p,t+(ok? .65:.25))
      if(ok&&h.k===W)s.wind=t+3.1
      if(ok&&h.k===M)s.emp=t+2
      log('plant',[h.p,h.k,ok,anim,boss.health],h.k===M||h.k===W)
     }
    }finally{if(ui.index===8&&ui.currentFreeCF===h.card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(blocked(ui))return
  const lineClear=v=>!lanes[v.r].some(z=>z.x>=v.c-.25&&heavy(z))
  const ready=v=>usable(v.q)&&v.q.foodable&&cell(v.p).foodable?.()&&cell(v.p).getAllPlants(false).length===1
  const threat=mobs.filter(z=>!z.locked&&z.k!=='future_protector_shield')
  const barrier=shields.length===0&&!opening.length&&mobs.length>0
  const reserve=stage>0&&power===1&&!urgent&&!jets.length
  function value(v){
   if(v.k===E)return threat.length?Math.min(threat.length,3)*44+(urgent?100:0)+(v.q.cloudCD>3?20:0):0
   if(v.k===H)return barrier&&v.c>=2?(jets.some(z=>z.x>v.c+.65)?450:120)+(v.c===3?20:0):0
   if(v.k===C){
    const hit=stable&&aim(v.r)&&lineClear(v)&&!boss.willSummon
    const d=boss.health-[58000,32000,0][stage]
    return (hit?(stage===2&&d<2501?260:d<800?20:100):0)+
     (lanes[v.r].some(z=>z.x>=v.c-.2)?Math.min(65,lanes[v.r].length*25):0)
   }
   return 0
  }
  // Only the marked source cancels the current volley. A propagated cast does not.
  if(power>0&&t>=s.feed){
   let use=null
   for(const v of plants){
    if(!ready(v))continue
    const cancel=launching&&marked(v.p)
    const stop=rush&&!rushBlocked&&aim(v.r)&&v.c<bossX+.45
    if(!stop&&!cancel&&(s.link[v.g]>t||windup||rush||!stable&&!urgent))continue
    const linked=v.g<0?[]:plants.filter(u=>u.g===v.g&&u!==v&&ready(u))
    const own=value(v),extra=linked.reduce((n,u)=>n+value(u),0)
    let score=own+.78*extra
    if(cancel)score+=1300
    else if(stop)score+=1000+v.c*45
    else{
     if(!own||reserve&&score<210)continue
     if(!urgent&&power<3&&score<125&&!(v.k===H&&barrier&&mobs.length>=2))continue
     if(v.k===E&&plants.some(u=>u.k===E&&u.q.fooding))continue
    }
    if(score>0&&(!use||score>use.score))use={v,score,why:cancel?'missile':stop?'rush':'field'}
   }
   if(use){
    const {p,k,q,g:color}=use.v
    cell(p).plantfood()
    const ok=q.fooding||food.plantFoodNum<power
    s.feed=t+(ok ? .48 : .2)
    log('food',[p,k,ok,use.why,boss.health],true)
    if(ok){
     if(color>=0)s.link[color]=t+1.9
     if(use.why==='field')s.feed=t+1.15
     return
    }
   }
  }
  const choices=[],seen=new Set()
  for(const card of cards){
   const k=type(card),color=group(k)
   if(seen.has(k)||!card.ca||card.node?.active===false||card.ca.getSelectable?.()===false)continue
   seen.add(k)
   const partners=plants.filter(v=>v.g===color)
   for(const r of rows){
    const same=plants.filter(v=>v.r===r),count=same.filter(v=>v.k===k).length
    const x=front(r),mid=3-Math.abs(r-3)
    for(let c=1;c<=6;c++){
     const p=10*r+c
     if(!legal(p,card))continue
     const tile=tiles.get(p),v=at.get(p)
     let score=0
     if(k===W){
      if(!needsWind&&(!rush||rushBlocked||!aim(r)||c>=bossX))continue
      score=needsWind?780:540
      if(rush&&aim(r)&&c<bossX)score+=70+c*10
      else score+=c
     }else if(k===M){
      score=empValue(r,c)+c
     }else if(color>=0){
      if(!v){
       if(cards.length<3||c>2)continue
       score=18+mid*3+(aim(r)?10:0)-c
      }else{
       const repeated=partners.some(u=>u.k===v.k)
       score=(v.k===E?140:v.k===C?110:color===1?117:70)+(aim(r)&&v.k===C?15:0)
       if(repeated)score-=v.k===C?35:90
       if(partners.some(u=>u.r===r))score-=25
       if(v.k===H&&c<3)continue
       if(repeated&&v.k!==C&&cards.length<3)continue
      }
     }else{
      const behind=x<c-.25
      if(k===C){
       score=180+mid*7+(aim(r)?56:0)+Math.min(30,lanes[r].length*13)-count*61
       score-=Math.abs(c-1)*14
       if(tile)score+=60
       if(c>3)score-=70
      }else if(k===E){
       score=280-c*15-count*80+(aim(r)?0:22)+(tile?85:0)
       if(c>3)score-=85
      }else if(k===H){
       score=85-Math.abs(c-3)*30-(walls.some(u=>u.c===c)?40:0)+(aim(r)?25:0)-count*45+(tile&&c>=3?65:0)
       if(!walls.length&&power)score+=80
       if(x<6.6&&!behind)score+=55-Math.abs(c+.45-x)*17
       if(c===1)score-=90
      }else{
       if(tile)continue
       score=78+(aim(r)?20:0)+mid*3+Math.min(35,lanes[r].length*10)-count*38
       score-=Math.abs(c-4)*14
       if(c===1||c===3)score-=35
       if(c===6)score-=30
      }
      if(behind)score-=180
      if(c+.4>=x&&k!==H)score-=110
      if(c>4&&k!==H)score-=35
     }
     if(score>0||cards.length>=4)choices.push({card,k,p,score})
    }
   }
  }
  const h=best(choices,a=>a.score)
  if(!h)return
  if(ui.currentFreeCF===h.card)ui.tryChangingIndex(8)
  else belt.chooseCard(h.card,h.card.ca)
  if(ui.index===8&&ui.currentFreeCF===h.card)s.pending=h
  else s.wait.set(h.p,t+.3)
 }
}
