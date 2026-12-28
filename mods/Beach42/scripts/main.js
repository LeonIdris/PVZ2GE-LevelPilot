// BeachPilot 42. One-based positions, row * 10 + column.
const L='lilypad',K='tanglekelp',G='ghostpepper',I='coldsnapdragon',S='seashooter',R='escaperoot',C='coconutcannon',P='pineapple'
const types=[L,K,G,I,S,R,C,P],rows=[1,2,3,4,5]
const urgentType=k=>/surfer|octopus|gargantuar|fisherman/.test(k)
const row=p=>Math.floor(p/10),key=x=>String(x??'').toLowerCase().trim().replace(/^rtid\(/,'').split('@')[0]
const type=c=>key(c?.Type||c?.ca?.Type||c?.PF?.CODENAME)
const active=g=>g?.gameStarted&&!g.paused&&!g.gameOver&&!g.gameWon&&!g.gameLost&&
 +g.levelDefinition?.LevelNumber===42&&g.levelDefinition.Name==='[BEACH_LEVEL_NAME]'&&
 g.levelDefinition.StageModule==='RTID(BeachStage@LevelModules)'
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
   globalThis.localStorage?.setItem('BeachPilot42.v1.'+s.slot+'.'+s.part%120,
    'BP42BEGIN|'+s.id+'|'+s.part+'|'+data.length+'|'+data+'|BP42END')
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
    if(errors++<5){log('error',[className,String(err)],true);console.error('[Beach42]',err)}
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
   next:0,snap:0,stage:-1,wait:new Map(),feed:0,sharks:new Map(),shots:new WeakMap(),fired:new Map(),kelp:0,pads:0}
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
  const lanes=[[]],plants=[],at=new Map(),pads=new Set(),bossRows=new Set(),covered=[]
  for(const r of rows){
   const zs=lanes[r]=[]
   for(const z of cell(10*r+1).inLane?.zombiePool?.()||[]){
    if(!z||z.dead||z.hypnotized)continue
    const id=key(z.Zombie_Type)
    if(id==='zombossmech_beach2'||z.ZombieSort===2&&z.currentMechStages?.length===3){
     boss=z;bossRows.add(r);continue
    }
    if(z.displayed||z.teleporting||z.iceblocked)continue
    const x=1+((z.worldPositionX??z.shadeSocket?.worldPosition?.x)-x0)/dx,hp=z.totalHealth?.()??z.health
    if(!Number.isFinite(x)||x>10.5||!(hp>0))continue
    const k=id.replace(/^beach_/,'')
    zs.push({k,x,r,hp,fast:k.includes('surfer')&&z.surfing!==false,sub:k==='snorkel'&&!!(z.diving||z.submerged)})
   }
   zs.sort((a,b)=>a.x-b.x)
   for(let c=1;c<=6;c++){
    const p=r*10+c,o=cell(p)
    if(o.hasLilyPad)pads.add(p)
    if(o.octopus)covered.push(p)
    for(const q of o.getAllPlants()){
     if(q.dead)continue
     const k=key(q.Plant_Type)
     if(k===L){pads.add(p);continue}
     const v={p,r,c,k,q}
     at.set(p,v);plants.push(v)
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
  const aim=r=>bossRows.has(r)
  const anim=boss.body?.db?.armature?.()?.animation?.lastAnimationName||''
  const diving=boss.bodyRecHiddenCD>0||!!boss.jumpHeightTween||anim==='LeapStart'
  const open=!diving&&boss.willChangeStage<0&&!boss.introing
  const pulling=!!(boss.rushing||boss.rushTween)
  const starting=anim==='RushStart'&&!pulling
  if(starting)s.rushAt??=t
  else s.rushAt=null
  const suction=starting||pulling
  const left=boss.health-[41000,25000,0][stage]
  const bossX=1+(boss.cIndex??6)
  const mobs=lanes.slice(1).flat(),front=r=>lanes[r][0]?.x??20
  const critical=mobs.some(z=>z.x<2.7||z.fast&&z.x<4.5)
  const water=p=>cell(p).squareType===2
  const power=food?.plantFoodNum||0
  // Sharks are detached from the boss list when ordered to dive. Keep their references until impact.
  const danger=new Set()
  for(const shark of boss.sharks||[])s.sharks.set(shark,t)
  for(const [shark,last] of s.sharks){
   const o=shark.targetLnC
   if(t-last>14||shark.node?.isValid===false||shark.node?.activeInHierarchy===false||
      shark.db?.armature?.()?.animation?.lastAnimationName==='Kill'){s.sharks.delete(shark);continue}
   if(o&&shark.kill&&board[o.lIndex]?.[o.cIndex]===o)danger.add((o.lIndex+1)*10+o.cIndex+1)
  }
  const free=v=>usable(v.q)&&!cell(v.p).octopus&&!cell(v.p).iceblock&&!v.q.switching
  const kelpInLine=plants.some(v=>v.k===K&&aim(v.r)&&!v.q.diving&&free(v))
  if(t>=s.snap){
   log('board',{stage:stage+1,hp:boss.health,rows:[...bossRows],anim,diving,pulling,food:power,targets:[...danger],
    covered,pads:[...pads],cards:cards.map(type),plants:plants.map(v=>[v.p,v.k,round(v.q.health),v.q.fooding?1:0,round(v.q.sleepCD||0)]),
    lanes:lanes.slice(1).map(zs=>zs.map(z=>[z.k,round(z.x),round(z.hp)]))})
   s.snap=t+(critical||suction||danger.size ? .7 : 2.4)
  }
  if(ui.indexLocked||boss.introing)return
  function legal(p,card){
   const o=cell(p),k=type(card),r=row(p),c=p%10
   if(!o||o.plantSpawning||o.occupied||o.octopus||o.sheep||o.tombstone||o.iceblock||s.wait.get(p)>t)return false
   if(danger.has(p)&&k!==K)return false
   if(suction&&aim(r)&&k!==K)return false
   if(k===L){
    if(pads.has(p)||!water(p)||c>4||t<s.pads||at.get(p)?.k===K)return false
   }else if(at.has(p))return false
   if(k===K&&(pads.has(p)||!water(p)||t<s.kelp||suction&&aim(r)&&kelpInLine))return false
   if((k===C||k===I)&&water(p)&&!pads.has(p))return false
   return o.putPlantTypeAvailable(true,card.Type||card.ca.Type,true,false)
  }
  if(s.pending){
   const h=s.pending;s.pending=null
   if(ui.index===8&&ui.currentFreeCF===h.card){
    try{
     if(cards.includes(h.card)&&type(ui.currentCF)===h.k&&legal(h.p,h.card)){
      const o=cell(h.p)
      o.PlaceUIPlant()
      const ok=ui.index===-1||!!o.plantSpawning
      s.wait.set(h.p,t+(ok ? .6 : .25))
      if(ok&&h.k===L)s.pads=t+.65
      if(ok&&h.k===K)s.kelp=t+.55
      log('plant',[h.p,h.k,ok,anim,boss.health],h.k===K)
     }
    }finally{if(ui.index===8&&ui.currentFreeCF===h.card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(blocked(ui))return
  // Fire through the plant's own activation handler. Let the second cannon wait for the first impact.
  const guns=plants.filter(v=>v.k===C)
  let reserved=s.impact>t?(s.damage||0):0
  for(const v of guns){
   const {q,r,c,p}=v
   if(!free(v)||q.fooding||q.shooting||!(q.sleepCD<=0)||!q.specialPlantOnMouseDown||s.shots.get(q)>t)continue
   const target=lanes[r].find(z=>z.x>c+.1&&!z.sub)
   const rescue=target&&(target.x<=4.3||target.fast||urgentType(target.k))
   const hitBoss=aim(r)&&open&&!target
   const clearOcto=covered.some(n=>row(n)===r&&n%10>c)
   if(!target&&!hitBoss&&!clearOcto)continue
   if(hitBoss&&!clearOcto){
    if(starting&&t-s.rushAt<(64/30/[1,1.1,1.25][stage]-.5))continue
    if(reserved>=left||pulling&&reserved>=400)continue
   }
   if(target&&!rescue&&!clearOcto){
    const group=mobs.filter(z=>Math.abs(z.r-r)<=1&&Math.abs(z.x-target.x)<1.45).length
    if(!aim(r)&&group<2&&target.hp<650&&target.x>4.3&&!danger.has(p))continue
    if(target.x>9.1)continue
   }
   if((s.fired.get(r)||0)>t)continue
   if(q.specialPlantOnMouseDown()){
    s.shots.set(q,t+1.3);s.fired.set(r,t+.78)
    if(hitBoss){reserved+=900;s.damage=reserved;s.impact=t+.82}
    log('fire',[p,target?.k|| (clearOcto?'octopus':'boss'),anim,boss.health])
   }
  }
  const choices=[]
  function pick(v,score,why){
   if(score>0)choices.push({v,score,why})
  }
  // A planted lily usually becomes ineligible. Check the actual stack just before feeding.
  if(power>0&&t>=s.feed){
   const drag=mobs.filter(z=>z.k!=='gargantuar'&&z.x>1.7&&z.x<9.6)
   for(const v of plants){
    const {p,r,c,k,q}=v,o=cell(p)
    if(![I,K,S,C].includes(k)||!free(v)||!q.foodable||!o.foodable?.()||q.diving)continue
    const recipients=o.getAllPlants(false).filter(u=>u.foodable&&!u.fooding&&!u.sheepend)
    if(recipients.length!==1||recipients[0]!==q)continue
    const nearby=mobs.filter(z=>Math.abs(z.r-r)<=1&&z.x>=c-.3&&z.x<=c+3.85)
    const strike=aim(r)&&open&&left>800
    const dangerCount=nearby.filter(z=>urgentType(z.k)||z.x<3.4).length
    const urgent=critical||nearby.some(z=>z.k==='gargantuar'&&z.x<5.1)
    if(k===K&&!suction&&(drag.length>=5||critical&&drag.length>=3||drag.filter(z=>/fisherman|octopus/.test(z.k)).length>=2)){
     pick(v,drag.length*62+drag.filter(z=>urgentType(z.k)).length*28+(critical?150:0),'drag')
    }
    if(k===I){
     const connects=open&&[...bossRows].some(y=>Math.abs(y-r)<=1)&&c>=4
     if(dangerCount||nearby.length>=3||connects&&power>=2)
      pick(v,nearby.length*62+dangerCount*52+(urgent?160:0)+(connects?62:0),'freeze')
    }
    if(k===S&&water(p)&&!q.transing){
     const threatened=nearby.some(z=>z.r===r&&z.x<3.4)
     if(nearby.length>=3||strike&&(power>=2||stage===2&&left<3300)||threatened)
      pick(v,nearby.length*40+(strike?90+c*13:0)+(threatened?160:0)+(danger.has(p)?34:0),'spread')
    }
    if(k===C&&!q.shooting){
     const line=lanes[r].filter(z=>z.x>c+.3)
     if(line.some(z=>z.x<2.75||z.k==='gargantuar')||strike&&stage===2&&left<=1800&&reserved<left)
      pick(v,(line.some(z=>z.x<2.75)?265:110)+line.length*30+(strike?50:0),'heavy')
    }
   }
   const h=best(choices,a=>a.score)
   if(h){
    const {p,q,k}=h.v
    cell(p).plantfood()
    const ok=q.fooding||food.plantFoodNum<power
    s.feed=t+(ok ? 1.85 : .35)
    log('food',[p,k,ok,h.why,mobs.length,boss.health],true)
    if(ok)return
   }
  }
  if(!cards.length)return
  const options=[],seen=new Set()
  const count=k=>plants.filter(v=>v.k===k).length
  const spare=cards.filter(v=>type(v)===K).length
  const wall=r=>plants.some(v=>v.r===r&&v.k===P&&v.c<=front(r)+.35&&v.q.health>700)
  for(const card of cards){
   const k=type(card)
   if(seen.has(k)||!card.ca||card.node?.active===false||card.ca.getSelectable?.()===false)continue
   seen.add(k)
   for(const r of rows){
    const x=front(r),zs=lanes[r],mid=3-Math.abs(3-r)
    const adjacent=mobs.filter(z=>Math.abs(z.r-r)<=1)
    const copies=plants.filter(v=>v.r===r&&v.k===k).length
    const fast=zs.find(z=>z.fast),close=x<3.7
    for(let c=1;c<=6;c++){
     const p=10*r+c
     if(!legal(p,card))continue
     let score=0
     if(k===K){
      const interrupt=suction&&aim(r)&&!kelpInLine
      const hits=zs.filter(z=>Math.abs(z.x-c)<.9&&z.k!=='gargantuar')
      const priority=hits.some(z=>z.k==='octopus'||z.fast||z.hp>=1000)
      if(interrupt)score=1100+c*19-(hits.length?80:0)
      else if(hits.length&&(priority||close||spare>1||stage===0))
       score=225+(priority?165:0)+(close?350:0)-Math.abs(hits[0].x-c)*40
      else if(fast&&fast.x>=c&&fast.x<c+2.2)score=370+c
      else if(power&&mobs.length>=4&&!count(K)&&!suction)score=202+(r===3?8:0)-Math.abs(c-5)*13
      else if(spare>=2&&cards.length>=3&&!copies&&c>=4)score=85+(aim(r)?24:0)+c
      else continue
     }else if(k===L){
      const land=[p,p-10,p+10,p-1,p+1].filter(n=>row(n)>=1&&row(n)<=5&&n%10>=2&&n%10<=5&&
       !pads.has(n)&&at.get(n)?.k!==K&&!danger.has(n)&&!cell(n).occupied)
      if(!land.length)continue
      score=32+land.length*20+land.filter(n=>n%10===4||n%10===3).length*17
      if(cards.some(v=>type(v)===I)&&!plants.some(v=>v.k===I))score+=105
      if(c===4)score+=10
      if(r===2||r===4)score+=12
     }else if(k===C){
      if(c!==1&&rows.some(y=>!at.has(y*10+1)))continue
      score=235+mid*13+(aim(r)?78:0)+(c===1?85:0)-c*23-copies*140
      if(zs.length)score+=Math.min(120,zs.length*38)+(close?145:0)
      if(c>3)score-=100
     }else if(k===R){
      if(c!==1||water(p))continue
      score=44-mid*9+(aim(r)?0:18)+(x>3?14:0)
      if(!guns.length&&cards.length<2)continue
     }else if(k===I){
      if(c===1)continue
      const range=adjacent.filter(z=>z.x>=c-.25&&z.x<=c+2.9)
      score=165-Math.abs(c-4)*32+(r===2||r===4?57:r===3?25:0)-copies*97
      score+=range.length*27+(stage===0?0:12)
      if(aim(r)&&c>=4)score+=23
     }else if(k===S){
      if(!water(p))continue
      score=255-Math.abs(c-2)*33+(aim(r)?42:0)-copies*63+mid*4
      if(zs.length&&c<x)score+=Math.min(100,zs.length*22)
      if(c>=5)score-=70
      if(c===4&&pads.has(p))score-=45
     }else if(k===P){
      if(c<2||c===6)continue
      score=96-Math.abs(c-5)*32+(aim(r)?10:0)-copies*80
      if(!wall(r)&&x<6.8&&c<=x+.35)score+=90-Math.abs(x-c-.35)*20+(close?190:0)
      if(c<=2&&x>3.2)continue
     }else if(k===G){
      if(c<2)continue
      const group=zs.filter(z=>Math.abs(z.x-c)<=2)
      if(!group.length&&!(aim(r)&&open&&c>=5)&&cards.length<3)continue
      score=85+group.length*43+(aim(r)&&open&&c>=5?89:0)-Math.abs(c-5)*12
      if(group.some(z=>urgentType(z.k)))score+=95
      if(group.some(z=>z.x<3.3))score+=226
     }
     if([I,S,C].includes(k)){
      if(x<c+.4)score-=170
      if(c>=5)score-=60
     }
     if(score>0||cards.length>=4)options.push({p,card,k,score})
    }
   }
  }
  const h=best(options,a=>a.score)
  if(!h)return
  if(ui.currentFreeCF===h.card)ui.tryChangingIndex(8)
  else belt.chooseCard(h.card,h.card.ca)
  if(ui.index===8&&ui.currentFreeCF===h.card)s.pending=h
  else s.wait.set(h.p,t+.25)
 }
}
