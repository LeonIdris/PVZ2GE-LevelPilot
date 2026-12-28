// DarkPilot 30. Positions are one-based row * 10 + column.
const S='splitpea',M='magnetshroom',X='xshot',G='guacodile',J='jackolantern',P='peanut'
const types=[S,M,X,G,J,P],rows=[1,2,3,4,5]
const row=p=>Math.floor(p/10),key=x=>String(x??'').toLowerCase().trim().replace(/^rtid\(/,'').split('@')[0]
const type=c=>key(c?.Type||c?.ca?.Type||c?.PF?.CODENAME)
const active=g=>g?.gameStarted&&!g.paused&&!g.gameOver&&!g.gameWon&&!g.gameLost&&
 +g.levelDefinition?.LevelNumber===30&&g.levelDefinition.Name==='[DARKAGES_LEVEL_NAME]'&&
 g.levelDefinition.StageModule==='RTID(DarkStage@LevelModules)'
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
   globalThis.localStorage?.setItem('DarkPilot30.v1.'+s.slot+'.'+s.part%120,
    'DP30BEGIN|'+s.id+'|'+s.part+'|'+data.length+'|'+data+'|DP30END')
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
    if(errors++<5){log('error',[className,String(err)],true);console.error('[Dark30]',err)}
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
   next:0,snap:0,stage:-1,wait:new Map(),feed:0,owned:new Map(),cleared:0,seen:new WeakSet()}
  log('start',['1.2.0',a.difficulty],true)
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
  const at=new Map(),plants=[],lanes=[[]],bossRows=new Set(),graves=[],burn=[]
  for(const r of rows){
   const zs=lanes[r]=[]
   for(const z of cell(10*r+1).inLane?.zombiePool?.()||[]){
    if(!z||z.dead||z.hypnotized)continue
    const id=key(z.Zombie_Type)
    if(id==='zombossmech_dark2'||(z.ZombieSort===2&&z.currentMechStages?.length===3)){
     boss=z;bossRows.add(r);continue
    }
    if(z.displayed||z.teleporting||z.iceblocked)continue
    const x=1+((z.worldPositionX??z.shadeSocket?.worldPosition?.x)-x0)/dx
    if(!Number.isFinite(x)||x>10.6)continue
    const hp=z.totalHealth?.()??z.health
    if(hp>0)zs.push({k:id.replace(/^dark_/,''),x,hp,r})
   }
   zs.sort((a,b)=>a.x-b.x)
   for(let c=1;c<=7;c++){
    const p=r*10+c,o=cell(p)
    if(o.tombstone&&!o.tombstone.dead)graves.push([p,round(o.tombstone.health)])
    if(o.crackleCountdown>0)burn.push(p)
    for(const q of o.getAllPlants()){
     if(q.dead)continue
     const v={p,r,c,q,k:key(q.Plant_Type)}
     plants.push(v);at.set(p,v)
     if(v.k===M&&q.fooding)s.seen.add(q)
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
  if(bossRows.size===1&&boss.lIndex>=1)bossRows.add(boss.lIndex)
  const anim=boss.body?.db?.armature?.()?.animation?.lastAnimationName||''
  const sweeping=!!(boss.rushing||boss.willRush||/^Rush/.test(anim))
  const volley=!!(boss.shooting||/^Fire/.test(anim))
  const summon=!!(boss.summonning||/^Summon/.test(anim))
  const danger=sweeping||volley
  const stun=Math.max(0,boss.mechStunningCD||0)
  const ready=!boss.introing&&!boss.jumpHeightTween&&boss.willChangeStage<0&&stun<.18
  const monsters=lanes.slice(1).flat()
  const front=r=>lanes[r][0]?.x??20
  const near=rows.some(r=>front(r)<2.9)
  if(t>=s.snap){
   log('board',{stage:stage+1,hp:boss.health,rows:[...bossRows],anim,stun:round(stun),rush:sweeping,fire:volley,
    food:food?.plantFoodNum,cards:cards.map(type),graves,burn,
    plants:plants.map(v=>[v.p,v.k,round(v.q.health),v.q.fooding?1:v.q.sheepend?-1:0]),
    lanes:lanes.slice(1).map(zs=>zs.map(z=>[z.k,round(z.x),round(z.hp)]))})
   s.snap=t+(near||danger ? .75 : 2.5)
  }
  if(ui.indexLocked)return
  // Identify our own magnet by the card we just played and its subsequent instance.
  if(s.spawn){
   const h=s.spawn,v=at.get(h.p)
   if(v||t>h.until){
    if(v?.k===h.k)s.owned.set(v.q,{p:h.p,born:t})
    s.spawn=null
   }
  }
  for(const [q,h] of s.owned)if(q.dead||at.get(h.p)?.q!==q)s.owned.delete(q)
  const magnets=plants.filter(v=>v.k===M)
  const metal=monsters.filter(z=>z.k==='armor2'||z.k==='armor3').length
  const hasMagnet=cards.some(c=>type(c)===M)
  if(hasMagnet)s.magSince??=t
  else s.magSince=null
  // The conveyor's boosted magnet interrupts the boss without spending the player's meter.
  // Stop breath or fireballs before the recovery animation. Recheck on the placement tick.
  const interrupt=danger&&!/^(Rush|Fire)End/.test(anim)
  const trigger=hasMagnet&&ready&&(interrupt||!danger&&(summon||metal>=2||cards.length>=4||t-s.magSince>9))
  function legal(p,card){
   const o=cell(p),k=type(card),v=at.get(p)
   if(!o||o.occupied||o.tombstone||o.plantSpawning||o.sheep||o.crackleCountdown>0||s.wait.get(p)>t)return false
   if(k===M&&(!trigger||magnets.length||s.spawn?.k===M))return false
   if(sweeping&&bossRows.has(row(p))&&k!==M)return false
   if(v)return k===P&&v.k===P&&usable(v.q)&&v.q.ID!=null&&o.replantable?.(v.q.ID)
   return o.putPlantTypeAvailable(true,card.Type||card.ca.Type,true,false)
  }
  if(s.pending){
   const h=s.pending;s.pending=null
   if(ui.index===8&&ui.currentFreeCF===h.card){
    try{
     if(cards.includes(h.card)&&h.k===type(ui.currentCF)&&legal(h.p,h.card)){
      const o=cell(h.p)
      o.PlaceUIPlant()
      const ok=ui.index===-1||!!o.plantSpawning
      s.wait.set(h.p,t+(ok ? .6 : .25))
      if(ok&&h.k===M)s.spawn={p:h.p,k:M,until:t+1.3}
      log('plant',[h.p,h.k,ok,anim,boss.health],h.k===M)
     }
    }finally{if(ui.index===8&&ui.currentFreeCF===h.card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(blocked(ui)||boss.introing)return
  const jester=r=>lanes[r].some(z=>z.k==='juggler')
  const power=food?.plantFoodNum||0
  // The nine fire patches target the board, so use a recharging pumpkin first.
  if(power>0&&t>=s.feed&&boss.willChangeStage<0&&!plants.some(v=>v.k===J&&v.q.fooding)){
   const threats=monsters.filter(z=>z.k!=='imp_dragon'&&!(sweeping&&bossRows.has(z.r)))
   const urgent=threats.some(z=>z.x<3.3||z.k==='gargantuar'&&z.x<5.7||z.k.startsWith('wizard')&&z.x<6.3)
   const finish=stage===2&&boss.health<=2600
   const useful=urgent||threats.length>=3||power>=3||finish
   const spaced=t>=(s.nextBurn??0)||urgent&&t>=(s.nextRescue??0)
   if(useful&&spaced&&(!sweeping||urgent)){
    const candidates=plants.filter(({q,k,p})=>{
     if(k!==J||!usable(q)||!q.foodable)return false
     const o=cell(p)
     if(!o.foodable?.())return false
     const recipients=o.getAllPlants(false).filter(u=>u.foodable&&!u.fooding)
     return recipients.length===1&&recipients[0]===q
    })
    const h=best(candidates,({q,r,c})=>(q.rechargeCD>0?100:0)+(q.shooting?0:30)+
     (front(r)<=c+.7?15:0)+(q.health<100?10:0))
    if(h){
     const {p,q}=h
     cell(p).plantfood()
     const ok=q.fooding||food.plantFoodNum<power
     s.feed=t+(ok?1.45:.4)
     log('food',[p,J,ok,anim,threats.length,urgent,boss.health],true)
     if(ok){
      s.nextBurn=t+6.5
      s.nextRescue=t+3.2
      return
     }
    }
   }
  }
  // A live magnet, including one planted from a boosted packet, prevents another packet.
  // Wait for its own completed boost, never remove a manually planted magnet or a stack.
  for(const {q,p,r,c} of magnets){
   const h=s.owned.get(q),o=cell(p)
   if(!h||!s.seen.has(q)||t-h.born<1.6||!usable(q)||q.switching||q.absorbedArmor||
      front(r)<=c+.65||o.getAllPlants().length!==1||o.sheep||!q.shovelable?.()||!o.removePlant||t<s.cleared)continue
   ui.tryChangingIndex(-2)
   if(ui.index===-2){
    try{o.removePlant()}finally{if(ui.index===-2)ui.tryChangingIndex(-1)}
    log('recycle',[p,boss.health]);s.cleared=t+1
   }
   return
  }
  if(!cards.length)return
  const choices=[],seen=new Set()
  for(const card of cards){
   const k=type(card)
   if(k===G&&stage>=1&&!near&&cards.length<2&&!monsters.some(z=>z.k==='gargantuar'||z.x<4.2))continue
   if(seen.has(k)||!card.ca||card.node?.active===false||card.ca.getSelectable?.()===false)continue
   seen.add(k)
   for(const r of rows){
    const x=front(r),zs=lanes[r],aim=bossRows.has(r),all=plants.filter(v=>v.r===r&&usable(v.q))
    const count=all.filter(v=>v.k===k).length
    const imp=zs.some(z=>z.k==='imp_dragon'&&z.x<5)
    const wall=all.some(v=>v.k===P&&v.c<x+.4&&v.q.health>900)
    const exposed=x<3.8&&!wall
    const caster=zs.some(z=>z.k.startsWith('wizard')||z.k.startsWith('king'))
    const close=zs.some(z=>z.k==='gargantuar'&&z.x<4.7)
    const cols=k===S?[2,1,3,4,5,6]:k===X?[3,2,4,1,5,6]:k===P?[5,6,4,3,2,1]:
     k===J?[4,5,6,3,2,1]:k===G?[5,4,3,6,2,1]:[1,2,3,4,5,6]
    for(const [i,c] of cols.entries()){
     const p=10*r+c
     if(!legal(p,card))continue
     const q=at.get(p)?.q
     let v=({[S]:60,[X]:55,[P]:68,[J]:105,[G]:49,[M]:130})[k]-i*13
     if(k===M){
      if(interrupt)v+=800
      else if(summon||metal>=2)v+=115
      if(aim)v-=sweeping?200:40
      if(x<4)v-=100
      if(x<c+.7)v-=80
     }else if(k===J){
      if(power>0&&!plants.some(v=>v.k===J&&usable(v.q)))v+=165
      if(aim)v+=c>=4?115:20
      if(c>=4)v+=45
      if(c<4&&x>c+3.4)v-=95
      if(jester(r)||caster)v+=105
      v+=zs.filter(z=>z.k!=='imp_dragon'&&z.x>=c-.2&&z.x<c+3.5).length*26
      v-=count*33
     }else if(k===P){
      if(q)v+=q.health<1800?85:5
      if(wall&&!q)v-=55
      if(aim&&c>=4)v+=22
      if(x<6.9&&x>=c-.3)v+=60-Math.abs(c+.4-x)*15
      if(imp)v+=34
     }else if(k===X){
      v+=monsters.filter(z=>Math.abs(Math.abs(z.x-c)-Math.abs(z.r-r))<.7&&z.r!==r).length*10
      if(c>=2&&c<=5)v+=12*rows.filter(a=>bossRows.has(a)&&Math.abs(a-r)>=6.5-c).length
      v-=count*28
     }else if(k===S){
      v+=aim?24:0
      if(!all.some(v=>v.k===S||v.k===P))v+=25
      if(imp)v+=55
      if(jester(r))v-=58
      if(x<c&&c-x<2.5)v+=24
      v-=count*40
     }else if(k===G){
      v-=count*28
      const big=zs.find(z=>z.k==='gargantuar')
      if(big&&big.x<5.8&&c<=big.x+.2)v+=240-Math.abs(big.x-.2-c)*50
      if(zs.length&&x>=c-.4)v+=Math.min(4,zs.length)*13+Math.max(0,85-Math.abs(c+.25-x)*42)
      if(x<4.4||close||jester(r)||imp)v+=58
     }
     if(k!==M){
      if(x<c-.4&&k!==S)v-=115
      if(exposed&&c<=x+.25){
       v+=Math.max(0,5-x)*30
       if(k===G||k===P||k===J&&!imp)v+=85
       if(k===X)v-=80
      }
      if(!all.length)v+=12
      if((c===4||c===5)&&[S,X].includes(k))v-=24
     }
     if(v>0||cards.length>=4)choices.push({card,p,k,v})
    }
   }
  }
  const h=best(choices,a=>a.v)
  if(!h)return
  if(ui.currentFreeCF===h.card)ui.tryChangingIndex(8)
  else belt.chooseCard(h.card,h.card.ca)
  if(ui.index===8&&ui.currentFreeCF===h.card)s.pending=h
  else s.wait.set(h.p,t+.3)
 }
}