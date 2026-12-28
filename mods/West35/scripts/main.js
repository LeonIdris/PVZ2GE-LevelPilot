// WestPilot 35. Coordinates are one-based row * 10 + column.
const E='electriccurrant',H='hypnoshroom',I='iceburg',S='spikeweed',W='wallnut'
const types=[E,H,I,S,W],rows=[1,2,3,4,5],rails=[[23,33],[34,44],[16,26],[46,56]]
const row=p=>Math.floor(p/10),key=x=>String(x??'').toLowerCase().trim().replace(/^rtid\(/,'').split('@')[0]
const type=c=>key(c?.Type||c?.ca?.Type||c?.PF?.CODENAME)
const active=g=>g?.gameStarted&&!g.paused&&!g.gameOver&&!g.gameWon&&!g.gameLost&&
 +g.levelDefinition?.LevelNumber===35&&g.levelDefinition.Name==='[WEST_LEVEL_NAME]'&&
 g.levelDefinition.StageModule==='RTID(WestStage@LevelModules)'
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
  const store=items=>{
   const encode=a=>JSON.stringify(a).replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
   let data=encode(items)
   if(data.length>3072){
    const snap=items.findLast(e=>e[1]==='board')
    items=items.filter(e=>e[1]!=='board'||e===snap)
    data=encode(items)
    if(data.length>3072&&snap){
     const {stage,hp,anim}=snap[2]
     data=encode(items.map(e=>e===snap?[snap[0],'summary',[stage,hp,anim]]:e))
    }
    if(data.length>3072)data=encode([[round(s.t),'summary',['oversize']]])
   }
   globalThis.localStorage?.setItem('WestPilot35.v1.'+s.slot+'.'+s.part%32,
    'WP35BEGIN|'+s.id+'|'+s.part+'|'+data.length+'|'+data+'|WP35END')
  }
  // Use only the rolling West35 keys. Preserve actions if a crowded board exceeds storage quota.
  try{store(s.buf)}catch{
   const actions=s.buf.filter(e=>e[1]!=='board')
   try{store(actions.length?actions:[[round(s.t),'summary',[v.stage,v.hp,v.anim]]])}catch{}
  }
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
    if(errors++<5){log('error',[className,String(err)],true);console.error('[West35]',err)}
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
  s={board,id:now+'-'+(++seq),slot:0,part:0,buf:[],save:0,t:0,clock:a.gamedTime,
   next:0,snap:0,stage:-1,wait:new Map(),feed:0,avoid:new Map(),moved:new Map(),ice:0,boost:0}
  log('start',['3.0.0',a.difficulty],true)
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
  const lanes=[[]],allies=[[]],plants=[],at=new Map(),bossRows=new Set()
  for(const r of rows){
   const lane=cell(10*r+1).inLane
   lanes[r]=[];allies[r]=[]
   function read(z,friendly){
    if(!z||z.dead)return
    const k=key(z.Zombie_Type)
    if(k==='zombossmech_cowboy2'||z.ZombieSort===2&&z.currentMechStages?.length===3){
     boss=z;bossRows.add(r);return
    }
    if(z.displayed||z.iceblocked||!!z.hypnotized!==friendly)return
    const x=1+((z.worldPositionX??z.shadeSocket?.worldPosition?.x)-x0)/dx,hp=z.totalHealth?.()??z.health
    if(!Number.isFinite(x)||x>11||!(hp>0))return
    const giant=k.includes('gargantuar'),bull=k.startsWith('west_bull')&&!k.includes('rider'),bird=k.startsWith('chicken')&&!k.includes('farmer')
    const heavy=giant||bull,back=z.reversed&&!friendly
    ;(friendly?allies:lanes)[r].push({z,k,r,x,hp,bull,giant,bird,heavy,back,ice:z.freeze||0,spawning:z.teleporting||z.flying})
   }
   for(const z of lane?.zombiePool?.()||[])read(z,false)
   for(const z of lane?.hypnoZombiePool?.()||[])read(z,true)
   lanes[r].sort((a,b)=>a.x-b.x)
   for(let c=1;c<=7;c++){
    const p=r*10+c
    for(const q of cell(p).getAllPlants()){
     const k=key(q.Plant_Type)
     if(q.dead||!types.includes(k))continue
     const v={p,r,c,q,k};at.set(p,v);plants.push(v)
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
  if(stage!==s.stage){s.stage=stage;log('stage',[stage+1,boss.health,food?.plantFoodNum,food?.maxCount],true)}
  if(boss.lIndex>=1&&boss.lIndex<=4&&bossRows.size<2){bossRows.add(boss.lIndex);bossRows.add(boss.lIndex+1)}
  const anim=boss.body?.db?.armature?.()?.animation?.lastAnimationName||''
  const diving=!!boss.jumpHeightTween||anim==='LeapStart',landing=boss.willLandPos?.y
  const aim=r=>bossRows.has(r),arrive=r=>diving&&landing>=1&&(r===landing||r===landing+1)
  const rush=!!boss.rushing,wind=!!boss.willRush||anim==='Stomp'||anim==='WalkR'
  const charging=wind||rush,calling=boss.summonning||boss.willSummon||anim==='SummonStart'
  // A moving mech crushes enemies in both rows. Never start a food animation on its path.
  const swept=r=>charging&&aim(r)
  const power=food?.plantFoodNum||0,targets=new Set((boss.targetLocators||[]).map(u=>u.inLnC))
  for(const o of targets)if(o&&o.cIndex<7)s.avoid.set((o.lIndex+1)*10+o.cIndex+1,t+1.55)
  const marked=p=>targets.has(cell(p))||s.avoid.get(p)>t
  const mobs=lanes.slice(1).flat(),danger=mobs.filter(z=>!z.back&&z.ice<.65&&z.x<(z.heavy?4.6:z.bird?3.5:2.6))
  const exposed=r=>!cell(10*r+1).inLane?.mower
  const near=(z,c)=>z.back?c-z.x:z.x-c
  // Chicken contact changes sides without consuming a mushroom. Only a real bite can make a giant.
  const feeds=z=>!(z.giant||z.bull&&z.z.rushing)&&!z.bird&&!z.back
  const canEat=(z,c)=>feeds(z)&&near(z,c)>-.25&&near(z,c)<.94&&z.ice<.8
  const smashing=z=>z.giant&&z.z.switching!==false&&
    (z.z.body?.currentAnimationName==='Smash'||z.z.body?.db?.armature?.()?.animation?.lastAnimationName==='Smash')
  const giants=mobs.filter(z=>z.giant&&!z.back&&!z.z.flying)
  const nearRail=(z,c)=>z.x-c>=-.32&&z.x-c<=1.48
  // Cowboy smash splashes in a two-tile-wide rectangle even after a cart has left.
  const impact=z=>{
   const x=z.z.smashPoint?.worldPosition?.x
   return Number.isFinite(x)?1+(x-x0)/dx:z.x-.85
  }
  const hazard=(r,c)=>giants.some(z=>z.r===r&&smashing(z)&&
   (Math.abs(impact(z)-c)<1.46||Math.abs(z.x-c-.55)<1.55))
  const splashRisk=(r,c)=>giants.some(z=>z.r===r&&z.x>c-.35&&z.x<c+2.18&&z.ice<1.25)
  const lure=(r,c)=>!swept(r)&&giants.some(z=>z.r===r&&nearRail(z,c)&&!smashing(z)&&z.ice<.65)
  const railCover=z=>rails.some(pair=>{
   const p=pair.find(j=>cell(j).cart),v=at.get(p)
   if(!v||v.k===I||!pair.some(j=>row(j)===z.r)||!nearRail(z,v.c)||swept(z.r))return false
   const other=pair.find(j=>row(j)!==z.r)
   return !marked(other)&&!swept(row(other))&&!hazard(row(other),v.c)&&!marked(z.r*10+v.c)
  })
  const snapshot=z=>[z.k,round(z.x),round(z.hp),round(z.ice),z.z.havePlantfood?1:0,...(z.giant?[smashing(z)?1:0]:[])]
  if(charging!==!!s.charging){
   s.charging=charging
   log('rush',[charging,[...bossRows],mobs.filter(z=>aim(z.r)).map(z=>[z.r,z.k,round(z.x)])])
  }
  if(t>=s.snap){
   log('board',{stage:stage+1,hp:round(boss.health),rows:[...bossRows],anim,food:power,cap:food?.maxCount,mowers:rows.filter(r=>!exposed(r)),queue:boss.summonZombieList?.length,
    front:[...bossRows].map(r=>+!!boss.bodyRec?.judgeCrossRec?.(cell(10*r+7).rec)),bx:round(1+(boss.worldPositionX-x0)/dx),
    cards:cards.map(type),plants:plants.map(v=>[v.p,v.k,round(v.q.health),v.q.fooding?1:v.q.fooded?2:0]),
    carts:rails.flat().filter(p=>cell(p).cart),targets:[...targets].filter(Boolean).map(o=>10*(o.lIndex+1)+o.cIndex+1),
    lanes:lanes.slice(1).map(zs=>zs.map(snapshot)),friends:allies.slice(1).map(zs=>zs.map(snapshot))})
   s.snap=t+(danger.length||charging ? .8 : 1.8)
  }
  if(ui.indexLocked||boss.introing)return
  function legal(p,card){
   const o=cell(p),r=row(p),k=type(card)
   if(!o||o.occupied||o.tombstone||o.plantSpawning||o.sheep||o.crackleCountdown>0||s.wait.get(p)>t||
     at.has(p)||o.getAllPlants().length||o.rail&&!o.cart||marked(p))return false
   if(arrive(r)&&p%10===7)return false
   if(swept(r)||hazard(r,p%10))return false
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
      s.wait.set(h.p,t+(ok ? .38 : .3))
      log('plant',[h.p,h.k,ok,anim,boss.health])
     }
    }finally{if(ui.index===8&&ui.currentFreeCF===h.card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(blocked(ui))return
  const canFeed=v=>usable(v.q)&&v.q.foodable&&cell(v.p).foodable?.()&&cell(v.p).getAllPlants(false).length===1
  const threatened=(v,r)=>lanes[r].some(z=>!z.spawning&&z.ice<.5&&near(z,v.c)>-.4&&near(z,v.c)<(z.heavy?1.35:.6))
  const protectedAt=(r,x,exclude)=>plants.some(v=>v!==exclude&&v.r===r&&v.k===H&&v.c<x+.1)
  const vulnerable=z=>z.bird&&!protectedAt(z.r,z.x)
  // Move only after the enemy has committed to Smash. Wait out the whole
  // animation, including any pause for freeze, before putting a plant back.
  const railActions=[]
  const baitCard=cards.some(card=>[W,H,E,S].includes(type(card))&&card.ca&&card.ca.getSelectable?.()!==false)
  // Evaluate every pair before moving, so an ordinary move cannot delay a dodge.
  for(const pair of rails){
   const p=pair.find(j=>cell(j).cart)
   if(!p)continue
   const dest=pair.find(j=>j!==p),r=row(p),y=row(dest),cart=cell(p).cart,v=at.get(p)
   const c=p%10
   if(v&&!usable(v.q)||marked(dest)||swept(y)||hazard(y,c)||at.has(dest)||cell(dest).occupied||!cart.canMoveToLnC?.(cell(dest)))continue
   const propose=(priority,reason)=>railActions.push({priority,reason,p,dest,r,y,pair,cart,v})
   if(!v){
    if(baitCard&&lure(y,c)&&!lure(r,c)&&!hazard(r,c)&&!(s.moved.get(pair)>t))propose(340,'prepare')
    continue
   }
   if(hazard(r,c)){propose(1200,'dodge');continue}
   if(marked(p)||swept(r)){propose(1100,'evade');continue}
   const bait=v.k!==I&&v.q.smasherDetectable!==false
   if(bait&&lure(r,c))continue
   if(bait&&lure(y,c)){propose(550,'bait');continue}
   const score=a=>{
    const line=lanes[a],hits=line.filter(z=>near(z,v.c)>-.3&&near(z,v.c)<1.3)
    if(v.k===H){
     const bird=line.find(z=>z.bird&&near(z,v.c)>-.18&&near(z,v.c)<2.1&&z.ice<.6)
     if(bird&&!protectedAt(a,bird.x,v))return 240+(exposed(a)?150:0)-Math.max(0,near(bird,v.c))*50
    }
    if(v.k===H)return (hits.some(z=>canEat(z,v.c))?125:0)+(line.some(z=>feeds(z)&&z.x>=v.c)?32:0)+(aim(a)&&calling?24:0)-(hits.some(z=>z.heavy)?120:0)
    if(v.k===S)return 0
    if(v.k===I)return hits.some(z=>z.heavy)?95:hits.length?10:0
    if(v.k===W)return hits.length?18:0
    return threatened(v,a)?-75:0
   }
   const value=score(y)
   if(value>score(r)+16&&(!(s.moved.get(pair)>t)||value>=160))propose(value,'cover')
  }
  // Independent carts can dodge simultaneous swings in the same update.
  let moved=false
  for(const h of railActions.sort((a,b)=>b.priority-a.priority)){
   const {priority,reason,p,dest,r,y,pair,cart,v}=h
   if(moved&&priority<1000)break
   if(y<r)cart.moveUp();else cart.moveDown()
   if(cell(dest).cart!==cart)continue
   moved=true;s.moved.set(pair,t+.45);log('cart',[p,dest,v?.k||'',reason])
  }
  if(moved)return
  const choices=[],pick=(v,score,why)=>{if(score>0)choices.push({v,score,why})}
  // Two overlapping eaters can consume the last mushroom almost together.
  // Save one card during the bite, then immediately replace the mushroom.
  const door=rows.map(r=>{
   const eaters=lanes[r].filter(z=>feeds(z)&&z.x>=.42&&z.x<2.35&&z.ice<1.3)
   const guard=at.get(10*r+1)
   const covered=guard?.k===H&&guard.q.health>0
   return {r,eaters,covered,need:exposed(r)&&!swept(r)&&eaters.length>(covered?1:0)}
  }).filter(v=>v.need).sort((a,b)=>a.eaters[0].x-b.eaters[0].x)
  // Keep four leaves through both early phases. Bank the fifth before the final transition.
  const hold=stage<2&&(power<=4||stage===1&&boss.health<=12000)
  if(power&&!hold&&t>=s.feed){
   const urgent=danger.filter(z=>!swept(z.r)&&!(z.giant&&railCover(z)))
   const crisis=urgent.filter(z=>z.giant?z.x<3.2:z.bird?vulnerable(z)&&z.x<3.75:z.x<1.9)
   for(const v of plants){
    if(!canFeed(v)||swept(v.r))continue
    const {r,c,p,k,q}=v,zs=lanes[r]
    if(k===I&&stage===2&&t>=s.ice&&crisis.length)
     pick(v,1400+(threatened(v,r)?-60:0),'freeze')
    if(k!==H||q.fooded||marked(p)||charging||t<s.boost||cell(p).cart&&lure(r,c))continue
    const bite=zs.find(z=>canEat(z,c)&&!z.spawning&&z.ice<=0&&!z.bull)
    if(!bite||splashRisk(r,c)||allies[r].some(z=>Math.abs(z.x-c)<.65))continue
    const attack=aim(r)&&!diving&&boss.willChangeStage<0&&c>=5
    const giant=allies[r].some(z=>z.giant&&z.x>=c-.6)
    if(stage<2&&!attack)continue
    if(stage===2&&!attack&&!zs.some(z=>z.giant&&z.x>c+1.5)&&power<4)continue
    if(giant&&power<3)continue
    pick(v,250+(attack?450:0)+c*30+(bite.k.includes('armor')?130:0)+(calling&&attack?65:0)-(giant?220:0),'giant')
   }
   const h=best(choices,a=>a.score)
   if(h){
    const {p,k,q}=h.v
    cell(p).plantfood()
    const ok=q.fooding||q.fooded||food.plantFoodNum<power
    log('food',[p,k,ok,h.why,boss.health],true)
    s.feed=t+(ok ? .45 : .22)
    if(ok){if(k===I)s.ice=t+6;if(k===H)s.boost=t+.75;return}
   }
  }
  choices.length=0
  const seen=new Set()
  const count=k=>cards.filter(c=>type(c)===k).length
  for(const card of cards){
   const k=type(card)
   if(seen.has(k)||!card.ca||card.node?.active===false||card.ca.getSelectable?.()===false)continue
   seen.add(k)
   for(const r of rows){
    const zs=lanes[r],line=plants.filter(v=>v.r===r),hot=danger.some(z=>z.r===r)
    const h=line.filter(v=>v.k===H),anchor=aim(r)&&calling&&!diving
    const front=zs.find(z=>!z.back&&z.ice<1),big=zs.find(z=>z.heavy&&z.ice<1.2&&!(z.giant&&railCover(z)))
    // The bull can throw its rider four tiles back, clamped to the first column.
    const rider=zs.some(z=>z.k.includes('bullrider')&&z.x<4.6)
    const launch=zs.some(z=>z.bull&&z.z.haveImp!==false&&z.x<10.9)
    const guard=allies[r].some(z=>z.giant&&z.x<8)
    for(let c=1;c<=7;c++){
     const p=10*r+c
     if(!legal(p,card))continue
     const watchDoor=door.find(v=>v.r===r)
     if(watchDoor&&c===1&&k!==S&&k!==E){
      choices.push({k,p,card,score:(k===H?3200:k===I?3000:2800)-watchDoor.eaters[0].x*100})
      continue
     }
     if(k===H&&door.some(v=>v.covered)&&count(H)===1&&!zs.some(z=>z.bird&&z.x<2.5&&vulnerable(z)))continue
     if(cell(p).cart&&lure(r,c)&&baitCard){
      if(k!==I)choices.push({k,p,card,score:k===W?1060:k===H?1010:k===E?990:960})
      continue
     }
     if((k===H||k===E)&&splashRisk(r,c)&&!cell(p).cart&&c>1&&!zs.some(z=>z.bird&&near(z,c)>-.2&&near(z,c)<1))continue
     const gap=z=>near(z,c)
     const close=zs.filter(z=>gap(z)>=-.25&&gap(z)<.85)
     const bite=close.find(z=>!z.giant&&(!z.bull||!z.z.rushing)&&!z.bird)
     const smash=big&&gap(big)>-.5&&gap(big)<1.35
     const jumping=zs.some(z=>z.z.flying&&z.k.includes('rider'))
     let score=-500
     if(k===H){
      if(c===7&&anchor&&close.some(z=>canEat(z,c))&&!zs.some(z=>z.giant&&z.x>5.65)){
       choices.push({k,p,card,score:1130});continue
      }
      if(c===1&&(stage===1||stage===2&&(launch||rider))){
       choices.push({k,p,card,score:rider?1850:launch?1650:1170})
       continue
      }
      if(smash&&!bite&&big?.giant&&!line.some(v=>v.c>big.x-1.1&&v.c<=big.x+.3)&&!allies[r].some(z=>Math.abs(big.x-z.x)<1.25)){
       if(big.x<4.3||exposed(r))choices.push({k,p,card,score:(big.x<3.6?570:290)+(exposed(r)?170:0)-Math.abs(gap(big)-.6)*20})
       continue
      }
      if(stage===2&&c===1&&!h.some(v=>v.c<=3))choices.push({k,p,card,score:950})
      const crow=zs.find(z=>z.bird&&gap(z)>-.12&&gap(z)<3.5)
      if(crow&&vulnerable(crow)){choices.push({k,p,card,score:945+(exposed(r)?240:0)-Math.abs(gap(crow)-.8)*42});continue}
      if(bite){
       score=350+Math.round((7-bite.x)*30)+(bite.back?0:65)+(bite.z.havePlantfood?95:0)+(bite.k.includes('farmer')?70:0)
       if(bite.ice>1)score-=160
      }else{
       const next=zs.find(z=>feeds(z)&&gap(z)>=.85&&gap(z)<2.4&&!h.some(v=>v.c>c&&v.c<=z.x+.25))
       if(next)score=260-gap(next)*34+(hot?145:0)
       else if(c===7)score=100+(anchor?153:aim(r)?20:0)+(arrive(r)?-200:0)-h.length*10
       else if(c>=5)score=64-(6-c)*9+(anchor?37:0)-h.length*11+(cell(p).cart?6:0)
       else if(c===1)score=stage?(exposed(r)?390:270):92
       else if(c===2)score=24+(jumping?150:0)-(h.some(v=>v.c<=2)?25:0)
       else if(cards.length>=4)score=10-h.length
       if(guard)score-=12
       if(cell(p).cart&&c<=4)score+=85
       if(stage&&c===1&&!h.length)score+=100
       if(c===7&&stage>0&&big?.giant&&big.x>6&&!next)continue
       if(c===7&&!anchor&&cards.length<4)continue
       if(big?.giant&&gap(big)>=1.05&&gap(big)<2.1&&big.ice<.2&&big.x<4.4)score=246
      }
     }else if(k===I){
      if(stage===2&&cell(p).cart&&baitCard)continue
      if(smash)score=640+(big.giant?70:0)+(hot?160:0)-Math.abs(gap(big))*75
      else if(big&&gap(big)>=1.35&&gap(big)<2.6)score=360-48*gap(big)
      else if(hot&&close.length&&!count(H))score=390
      else if(c===4||c===3)score=54-line.filter(v=>v.k===I).length*70+(cell(p).cart?13:0)+stage*5
      else if(c===2||c===1)score=25-line.filter(v=>v.k===I).length*35
     }else if(k===S||k===E){
      // Spare cards are decoys or cart loads, never chosen to deal direct damage.
      if(cell(p).cart&&stage===2&&!count(W)){score=k===E?155:128}
      else if(c>=2&&c<=5&&!zs.some(z=>Math.abs(z.x-c)<1.6)&&!line.some(v=>v.k===k))
       score=24-Math.abs(c-2)*5
      else continue
     }else if(k===W){
      if(stage===2&&cell(p).cart){choices.push({k,card,p,score:208});continue}
      if(c>5)continue
      score=35-Math.abs(c-2)*10-line.filter(v=>v.k===W).length*45
      if(front&&gap(front)>-.25&&gap(front)<1.45&&(front.heavy||!count(H)))score+=hot?330:135
      if(c===1)score-=20
     }
     if(c===1&&k!==H&&(!hot||launch||rider||stage===1))continue
     if(score>0)choices.push({k,card,p,score:score+(exposed(r)&&hot?160:0)})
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
