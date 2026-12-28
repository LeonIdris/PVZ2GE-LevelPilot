function timing(r,c,zs,age,tomb,shot,sync){
 const target=zs.find(z=>z.x>=c-.03)
 if(!target)return ''
 const {k,x,w}=target
 if(k==='punk'){
  if(c===6&&tomb&&[1,3,5].includes(r)&&!shot&&x>8)return 'open'
  // After the jump 26 -> 24, hit speaker 25 while the punk is behind it.
  if(r===2&&c===4&&tomb&&x<=6.06&&x>5.45)return 'open25'
  const stop=[0,2,4,1,3,3][r]
  if(c>stop)return ''

  // The lunge can cover 0.44 tiles during a shot. Release before the next shove.
  if(r===3&&c===1){
   const rear=zs.find(z=>z.k==='punk'&&z!==target)
   return x<=2.24&&(!rear||rear.x<=3.43||x<=2.16)?'pair':''
  }
  return x<=[0,3.62,5.25,2.24,4.10,4.48][r]?'back':''
 }
 if(k==='mc'&&r===4&&w===5&&x>5.65&&(sync||age<16.25))return ''
 if(k==='mc'&&w===6&&age<10.3)return ''
 if(k==='mc'||k==='basic')return 'rap'
 if(k==='armor2')return 'iron'
 if(k==='armor4'){
  if(r===4&&x>9.92)return ''
  return 'heavy'
 }
 return ''
}

const key=v=>String(v??"").trim().toLowerCase().replace(/^rtid\(([^@)]+)@planttypes\)$/,"$1")
const cardType=k=>key(k?.Type||k?.ca?.Type||k?.PF?.CODENAME)
const active=g=>g?.gameStarted&&!g.paused&&!g.gameOver&&!g.gameWon&&!g.gameLost&&
 +g.levelDefinition?.LevelNumber===41&&g.levelDefinition.Name==="[EIGHTIES_LEVEL_NAME]"&&
 g.levelDefinition.StageModule==="RTID(EightiesStage@LevelModules)"
export function setup(ctx){
 let live=true,g,board,belt,s,errors=0,db,run,serial=0
 const prefix="RockPilot41.v1."
 const round=n=>Number.isFinite(n)?Math.round(n*100)/100:null
 function begin(a){
  if(run)return
  try{
   db=globalThis.localStorage
   if(!db?.setItem)return
   const id=Date.now()+"-"+(++serial)
   const keys=[]
   for(let i=0;i<db.length;i++){
    const k=db.key(i)
    if(k?.startsWith(prefix)&&/^\d{13}-\d+\.\d+$/.test(k.slice(prefix.length)))keys.push(k)
   }
   const groups=[...new Set(keys.map(k=>k.split('.')[2]))].sort().reverse()
   let bytes=0
   for(const group of groups){
    const parts=keys.filter(k=>k.split('.')[2]===group)
    bytes+=parts.reduce((sum,k)=>sum+(db.getItem(k)?.length||0),0)
    if(groups.indexOf(group)>=4||bytes>1350000)for(const k of parts)db.removeItem(k)
   }
   run={id,a,seq:0,time:0,saved:0,buf:[],last:-2,ids:new WeakMap(),n:0,old:groups.reverse(),keys}
   record("start",{version:"3.7.0",difficulty:a.difficulty??null},true)
  }catch{db=null;run=null}
 }
 function record(type,data={},save=false){
  if(!run)return
  try{
   run.buf.push([round(run.time),run.a.currentWave??0,type,data])
   if(save||run.time-run.saved>=2||run.buf.length>18)flush()
  }catch{}
 }
 function flush(){
  if(!run?.buf.length)return
  try{
   const json=JSON.stringify(run.buf).replace(/[^\x20-\x7e]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"))
   const entry="RP41BEGIN|"+run.id+"|"+run.seq+"|"+json.length+"|"+json+"|RP41END"
   while(true){
    try{db.setItem(prefix+run.id+"."+run.seq,entry);break}
    catch(err){
     if(err.name!=="QuotaExceededError"||!run.old.length)throw err
     const old=run.old.shift()
     for(const k of run.keys)if(k.split('.')[2]===old)db.removeItem(k)
    }
   }
   run.seq++;run.buf=[];run.saved=run.time
  }catch{
   run.failed=true
   if(run.buf.length>80)run.buf.splice(0,40)
  }
 }
 function stop(reason){
  if(run)record('end',{reason},true)
  s=run=g=null
 }
 ctx.events.onDispose(()=>{live=false;stop('dispose');board=belt=null})
 function watch(className,methodName,fn){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const ret=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){
    if(errors++<6){record('error',[className,String(e)],true);console.error('[Rock41]',e)}
   }
   return ret
  }})
 }
 watch('Square','update',a=>board=a.inLawnLnCs)
 watch('Conveyor','update',a=>belt=a)
 watch('levelController','update',tick)
 watch('levelController','onDisable',a=>{if(g===a)stop(a.gameWon?'won':a.gameLost?'lost':'exit')})
 watch('commonShot','dealSplashDamage',p=>{
  if(!s||!g||!active(g)||!(s.dx>0))return
  if(p.damage===900||p.damage===12000){
   record('blast',[p.damage,p.lIndex+1,round(1+(p.worldPositionX-s.x0)/s.dx)])
   s.snapshot=0
   if(p.damage===12000){
    const wave=g.currentWave
    if(s.clearWave!==wave){s.clearWave=wave;s.blasts=0}
    s.blasts++
    s.safe=s.blasts>=3?s.t+.08:Math.max(s.safe,s.t+.2)
   }
  }
 })
 const R=p=>Math.floor(p/10),cell=p=>board[R(p)-1][p%10-1]
 const intended=p=>key(cell(p).deadPlantType)==='coconutcannon'?'coconutcannon':plant[p%10]
 const plant=['','puffshroom','phatbeet','gumnut','puffshroom','celerystalker','coconutcannon','spikerock']
 const carrot=c=>cardType(c)==='intensivecarrot'
 function legal(p,c){
  const a=cell(p)
  return carrot(c)&&key(a.deadPlantType)===intended(p)&&!a.tombstone&&!a.plantSpawning&&!a.occupied&&
   !a.getAllPlants().some(q=>!q.dead)&&a.putPlantTypeAvailable(true,c.Type||c.ca?.Type,true,false)
 }
 function tick(a,dt){
  if(s&&g===a&&(a.gameLost||a.gameWon||a.gameOver||!a.gameStarted))stop(a.gameWon?'won':a.gameLost?'lost':'exit')
  if(!active(a)||!board?.[4]?.[8])return
  const ui=cell(11).UIInGame
  if(!ui||ui.paused)return
  const w=a.currentWave
  if(!s||g!==a||s.board!==board||w<s.w){
   if(s)stop('reset')
   g=a;begin(g);s={board,t:0,w:-2,next:0,safe:0,snapshot:0,cannonPos:new WeakMap(),used:new Set(),wait:new Map(),shots:new Map(),alerts:new Set()}
  }
  const t=s.t+=Math.min(.25,dt||.016)
  if(run)run.time=t
  if(w!==s.w){
   s.w=w;s.since=t;s.snapshot=0
   if(w===1||w===7||w===11){
    s.safe=s.clearWave===w&&s.blasts>=3?t+.08:t+(w===1 ? 0 : 1.45)
    s.used.clear();s.shots.clear();s.wait.clear()
   }
   record('wave',{w},true)
  }
  if(w<1||t<s.next)return
  s.next=t+.03
  const x0=s.x0=cell(11).node.worldPosition.x,dx=s.dx=cell(12).node.worldPosition.x-x0
  if(!(dx>0))return
  const lanes=[[]],alive=new Map(),tombs=[],dead=[]
  for(let r=1;r<=5;r++){
   const zs=lanes[r]=[]
   for(const z of cell(10*r+1).inLane?.zombiePool?.()||[]){
    if(!z||z.dead||z.displayed||z.hypnotized)continue
    const x=1+((z.shadeSocket?.worldPosition?.x??z.worldPositionX)-x0)/dx
    const k=key(z.Zombie_Type).split('@')[0].replace(/^rtid\(/,'').replace(/^eighties_?/,'')||'basic'
    if(!Number.isFinite(x))continue
    const hp=z.totalHealth?.()??z.health
    zs.push({x,k,hp,w:z.spawnedWave,gum:!!z.gummed,v:z.randomSpeed,
     smash:z.ArbitrarySmashCD,walking:z.isWalking,swing:z.switching})
    if(x<2.3&&!s.alerts.has(r+':'+w)){
     s.alerts.add(r+':'+w);record('alarm',[r,k,hp,round(x)],true)
    }
   }
   zs.sort((b,c)=>b.x-c.x)
   for(let c=1;c<=9;c++){
    const p=r*10+c,o=cell(p)
    if(o.tombstone)tombs.push([p,round(o.tombstone.health)])
    if(o.deadPlantType)dead.push(p)
    const q=o.getAllPlants().find(q=>!q.dead)
    if(q){
     alive.set(p,q)
     if(key(q.Plant_Type)==='coconutcannon'){
      const from=s.cannonPos.get(q)
      if(from&&from!==p){if(p===43)s.arrived43=t;if(p===12)s.arrived12=t;record('push',[from,p],true)}
      s.cannonPos.set(q,p)
     }
    }
   }
  }
  const cards=belt?.getCards?.().filter(carrot)||[]
  if(t>=s.snapshot){
   const closeGiant=w>=11&&lanes.some(row=>row.some(z=>z.k.includes('gargantuar')&&z.x<4.6&&!z.gum))
   s.snapshot=t+(closeGiant?.15:w===1?.2:w<=6||w>=14?.5:1)
   record('board',{cards:cards.length,tombs,dead,records:[12,22,24,33,43,53].map(p=>[p,key(cell(p).deadPlantType)]),plants:[...alive].map(([p,q])=>[p,key(q.Plant_Type),round(q.health),round(q.sleepCD)]),
    lanes:lanes.slice(1).map(zs=>zs.map(z=>[z.k,round(z.x),z.hp,z.w,z.gum,round(z.v),...(z.k.includes('gargantuar')?[round(z.smash),!!z.walking,!!z.swing]:[])]))})
  }
  if(ui.indexLocked)return
  if(s.pending){
   const h=s.pending;s.pending=null
   if(ui.index===8&&ui.currentFreeCF===h.card){
    try{
     if(h.w===w&&t>=s.safe&&cards.includes(h.card)&&carrot(ui.currentCF)&&legal(h.p,h.card)){
      cell(h.p).PlaceUIPlant()
      const ok=ui.index===-1||!!cell(h.p).plantSpawning
      if(ok)s.used.add(h.p)
      s.wait.set(h.p,t+(ok?1.3:.3))
      record('revive',[h.p,ok,cards.length],true)
     }
    }finally{if(ui.index===8&&ui.currentFreeCF===h.card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(ui.index!==-1||t<s.safe)return
  for(const [p,q] of alive){
   // Shoot animation takes about 0.4s. Only start it on the final jump to 12,
   // with less than 0.4s left before landing and the punk still in front.
   const landShot=p===12&&w<=3&&s.arrived12&&t-s.arrived12>=.105&&lanes[1][0]?.k==='punk'
   if((q.leapTween&&!landShot)||key(q.Plant_Type)!=='coconutcannon'||q.sleepCD>0||q.shooting||q.sheepend||q.fooding||!q.specialPlantOnMouseDown)continue
   const r=R(p),lane=lanes[r],ahead=lane.filter(z=>z.x>=p%10-.05&&z.x<=13.55)
   let target=ahead[0],reason='direct'

   if(w<=6){
    const a1=alive.get(12)
    const sync=a1&&a1.sleepCD>0&&a1.sleepCD<6
    reason=timing(r,p%10,lane,t-s.since,cell(p+1).tombstone,s.shots.has(p),sync)
    if(p===43&&target?.k==='punk'&&s.arrived43){
     const slowFirst=alive.has(13)&&lanes[1][0]?.k==='punk'
     if(t-s.arrived43<(slowFirst?2.13:1.92)&&target.x>(slowFirst?3.91:3.99))continue
    }
    if(!reason||!target)continue
   }else{
    if(w>=13&&r===4&&p%10<5&&cell(45).tombstone){
     target={x:5,k:'speaker'};reason='open45'
    }else if(w>=11&&w<14&&r===5&&cell(57).tombstone){
     if(w===11&&t-s.since<17)continue
     target={x:7,k:'speaker'};reason='open57'
    }
    if(!target)continue
    // Let lane 2 catch up before lane 4 triggers the next wave.
    if(w===8&&r===4&&target.x>4&&t-s.since<(key(cell(51).deadPlantType)==='coconutcannon'?26:23.8))continue
    if(w===9&&r===1&&target.x>10.36&&cell(51).tombstone&&key(cell(51).deadPlantType)==='coconutcannon')continue
    // Do not wait for the second delayed bucket to join wave 9.
    if(w===9&&r===5&&t-s.since<16.45)continue
    // W10 cannot advance until both lanes clear, including the scheduled armor.
    if(w===10&&r===4&&target.k==='glitter'&&t-s.since<3.25)continue
    if(w===11&&r===4&&target.k==='basic'&&target.x>8.65)continue
    // Catch the MC and the leading dancer together while both are approaching.
    // In rap the dancer moves ~1 tile/s outside the lawn, then starts a kick at 9.85.
    if(w===15&&r===2&&lane.some(z=>z.k==='mc')&&lane.some(z=>z.k==='breakdancer')){
     const firstDancer=lane.find(z=>z.k==='breakdancer')
     if(firstDancer.x>11.13&&target.x>9.85)continue
     reason='beforeKick'
    }
    if(w===16&&r===4&&reason!=='open45'&&target.x>(p%10<=4?8.2:12.12))continue
   }
   if(q.specialPlantOnMouseDown()){
    s.shots.set(p,t);record('fire',[p,target.k,round(target.x),reason],true)
   }
  }
  if(!cards.length||belt.node?.activeInHierarchy===false)return
  const wishes=[]
  const want=(p,retry=false)=>{
   if(!alive.has(p)&&!wishes.includes(p)&&(!s.used.has(p)||retry)&&!(s.wait.get(p)>t))wishes.push(p)
  }

  const cannon=r=>{
   for(let j=1;j<=6;j++){
    const p=r*10+j
    if(key(alive.get(p)?.Plant_Type)==='coconutcannon'||key(cell(p).deadPlantType)==='coconutcannon')return p
   }
   return r*10+6
  }
  const second=cannon(2),fourth=cannon(4),fifth=cannon(5)
  const mass=(...ps)=>ps.forEach(p=>want(p))
  const at=(r,x)=>lanes[r].some(z=>z.x>=3.1&&z.x<=x)
  if(w<7){
   // Open the far speakers before the punk reaches the cannon.
   if(w===1){want(56);if(at(2,8.2))want(26)}
   if(w===2){want(16);if(at(4,8.2))want(46)}
   if(w===3)want(36)
   if(w>=5){
    // A cannon on 51 will be crushed by the next speaker. Cover lane 5 with spikes.
    if(fifth===51)want(57)
    for(const r of [5,3,1,4,2]){
     const z=lanes[r][0]
     if(z&&z.x<5.1&&z.x>3.15&&z.k!=='mc'&&!alive.has(cannon(r)))want(r*10+5)
    }
    // A late bucket may consume the cannon just as wave 5 starts. Recover it
    // while there is still enough time to fire through 13 and reload for the MC.
    const mc1=lanes[1].find(z=>z.k==='mc')
    const restore12=mc1&&!alive.has(12)&&intended(12)==='coconutcannon'&&!cell(12).tombstone
    if(restore12&&!s.used.has(12)&&(!cell(13).tombstone||mc1.x>9.6))want(12)
    else if(mc1&&!alive.has(12)&&mc1.x>8.4&&!cell(17).tombstone)want(17)
    else if(cell(13).tombstone&&!alive.has(12)&&!s.used.has(17))want(22)
    if(w===6&&lanes[2].some(z=>z.x>4)&&second===24&&intended(24)==='coconutcannon')want(24,true)
    else if(cell(25).tombstone)want(24)
   }
  }else if(w<11){
   if(w>=9&&fifth!==51&&!lanes[2].some(z=>z.k==='basic'&&z.x>4.07)&&lanes[2].some(z=>z.k==='armor4'&&z.x>5))want(second)
   if(w===7&&at(4,7))want(fourth)
   // The beet clears the speakers and both adjacent lanes. Avoid feeding the new
   // cannon to the first wave of basics as the speaker on 12 disappears.
   want(22)
   if(!cell(12).tombstone&&!lanes[1].some(z=>z.k==='basic')){
    if(intended(12)==='coconutcannon')want(12,true)
    else if(w>=9&&!alive.has(12)&&!s.used.has(12))want(15)
   }
   if(w>=8)mass(25,fourth)
   // Beet 42 clears 51 after the shot from 43. Save the carrot normally spent on 24.
   if(w>=8&&fifth===51&&!cell(42).tombstone)want(42)
   if(w>=9){want(fifth);if(fifth===51&&cell(42).tombstone&&at(5,7))want(55)}
   if(w>=8&&cell(25).tombstone)want(second)
  }else{
   // Carrot opens on frame 50 at 30 fps. Let the giant see the nut near x=3.2.
   // A metal smash can pause it before contact. Avoid pinning it in imp-throw range.
   const gumWindow=z=>{
    if(z.x<=2.7||z.x>3.8)return false
    if(z.x<=3.46)return true
    if(z.swing||z.walking===false)return false
    if(!Number.isFinite(z.smash))return z.x<=3.65
    return z.smash>(z.x-3.44)/.27+.10
   }
   const giant=(r,from)=>{
    if(w<from)return
    const z=lanes[r].find(z=>z.k.includes('gargantuar'))
    if(!z)return
    if(z.x<4.37&&z.x>2.75)want(10*r+5,true)
    const gum=10*r+3
    if(!z.gum&&gumWindow(z)&&intended(gum)==='gumnut')want(gum)
   }

   giant(3,11);giant(2,13);giant(1,16)
   if(w===11||w===12)want(fourth,true)
   // On low-card starts, open speaker 45 with the next wave's carrot instead.
   const reserve13=w===13?Number(!s.used.has(25))+Number(!s.used.has(23)):0
   if(w>=13&&cards.length>reserve13&&cell(45).tombstone){
    if(fourth<45)want(fourth,true)
    else want(44)
   }
   if(w>=13&&cards.length>reserve13&&cell(13).tombstone)want(22)
   if(w>=12&&w<14&&cards.length>reserve13&&cell(57).tombstone)want(fifth)
   if(w>=14&&lanes[5].length){
    want(fifth)
    // A trailing bucket can eat celery as it emerges behind the first zombie.
    // Hold the carrot while a cannon can pin the lead at column 3.
    const covered5=alive.has(53)&&lanes[5].length>=2
    if(at(5,covered5?4.12:6)||lanes[5].at(-1).x<=4.86)want(55)
    // One surviving armor can eat the cannon after killing celery. Reuse that
    // square while it is still in front of the muzzle; budget for lanes 1 and 4.
    if(w===16&&fifth===53&&!alive.has(53)&&!alive.has(55)&&s.used.has(55)){
     const z=lanes[5][0]
     const guard=Number(!s.used.has(13))+Number(!s.used.has(15))+
       Number(!s.used.has(45))+Number(!s.used.has(47))
     if(cards.length>guard&&lanes[5].length===1&&z.k.startsWith('armor')&&
        z.hp>0&&z.hp<=900&&z.x>=3.51)want(53,true)
    }
    if(fifth===51&&!alive.has(51)&&cell(51).tombstone&&at(5,3.85))want(53)
   }
   if(w===14&&!cell(24).tombstone&&second===24)want(second)
   if(w>=15&&lanes[2].length&&!lanes[2].some(z=>z.k.includes("gargantuar")))want(second)
   // Reserve the last three packets for 45, 15 and 13.
   if(w===15&&s.used.has(second))want(fourth,true)
   if(w===16&&lanes[4].length&&!lanes[4].some(z=>z.k.includes('gargantuar')&&z.x>5.8)){
    const reserve=Number(!s.used.has(13))+Number(!s.used.has(15))
    if(!s.shots.has(fourth)||s.shots.get(fourth)<s.since||
       (cards.length>reserve&&lanes[4].some(z=>z.x>=3.35)))want(fourth,true)
    if(!cell(45).tombstone)want(45)
    // When two survivors pile up, a fresh cannon only splashes the second.
    // Replant celery behind the group while the original cannon still holds.
    const pack4=lanes[4].filter(z=>z.x>=3.55&&z.x<=5.7&&z.k.startsWith('armor'))
    if(s.used.has(45)&&alive.has(fourth)&&pack4.length>=2&&
       pack4[0].x>=4.06&&pack4.at(-1).x<=5.34&&
       pack4.some(z=>z.hp>300)&&cards.length>reserve)want(45,true)
    // Reserve both celery plants and the giant combo before committing to spikes.
    const need55=Number(!s.used.has(55)&&!alive.has(55)&&lanes[5].length>0)
    if(cards.length>reserve+Number(!s.used.has(45))+need55&&lanes[4].some(z=>z.x>7.9))want(47)
   }

  }
  const card=cards[0],p=wishes.find(p=>legal(p,card))
  if(!p||!card.ca)return
  if(ui.currentFreeCF===card)ui.tryChangingIndex(8)
  else belt.chooseCard(card,card.ca)
  if(ui.index===8&&ui.currentFreeCF===card)s.pending={p,card,w}
 }
}
