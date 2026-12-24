function assess(plants,en,rows){
 return Array.from({length:5},(_,r)=>{
  const z=en.filter(x=>x.r===r&&!x.freeze&&x.x<8).sort((a,b)=>a.x-b.x)
  const p=plants.filter(x=>x.r===r),front=z[0]?.x??10
  const guns=p.filter(x=>['bloomerang','repeater'].includes(x.type)&&x.c<front)
  const fire=z.filter(x=>x.fire&&x.x<6.8),giant=z.some(x=>x.big)
  const mass=z.reduce((n,x)=>n+(x.big?7:x.fire?3:/armor4|pharaoh/.test(x.type)?2:1),0)
  const risk=mass*(9-Math.min(front,9))/(1+.18*guns.length)+fire.length*6+(front<2?28:0)
  const urgent=front<1.15||front<3.4&&z.length>=5||front<2.6&&mass>=4||fire.some(x=>x.x<3.5&&x.hp>75)||giant&&front<3.6
  return {r,z,p,front,guns,fire,giant,mass,risk,urgent,hit:rows.has(r)}
 })
}
function chooseFood(usable,en,rows,count,boss,full,L=assess(usable,en,rows),noIce=false){
 if(!count||boss?.willRush||boss?.rushing)return
 const order=L.slice().sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.risk-a.risk)
 const flames=L.filter(l=>l.fire.length)
 const ice=usable.find(p=>p.type==='iceburg')
 const far=order.every(l=>l.front>1.25)
 if(!noIce&&count>=2&&far&&flames.length>=2&&flames.flatMap(l=>l.fire).length>=3)
  return ice?{q:ice,reason:'freeze'}:{prepare:true}
 const opts=[]
 for(const l of order){
  const targets=usable.filter(p=>p.r===l.r&&p.c<l.front+.15&&['parsnip','repeater','bloomerang'].includes(p.type))
  const focused=l.hit&&!boss?.stunningBetweenStages&&!boss?.dead
  const group=l.mass>=5&&l.z.length>=3||l.giant||l.fire.length>=2
  if(!l.urgent&&(!count||count===1||!group&&!(full&&focused)))continue
  for(const q of targets){
   const crab=q.type==='parsnip',gun=q.type==='repeater'
   if(!l.urgent&&!full&&!crab&&l.risk<25)continue
   if(!l.urgent&&!group&&!crab&&!gun)continue
   const quality=crab?55:gun?(l.z.length>=4?13:34):(l.z.length>=4?36:5)
   opts.push({q,reason:l.urgent?'breach':group?'clear':'capacity',score:1000*l.urgent+5*l.risk+quality+35*focused-q.c})
  }
  if(l.urgent&&!targets.length&&!noIce)return ice?{q:ice,reason:'rescue'}:{prepare:true}
 }
 return opts.sort((a,b)=>b.score-a.score)[0]
}
function placement(type,o,L,stage,backlog){
 const l=L[o.r],c=o.c,z=l.z,f=l.front,has=t=>l.p.filter(q=>q.type===t).length
 const rebuild=!l.guns.length,need=Math.min(125,l.risk*3.5)+45*l.hit+100*l.urgent
 if(type==='gravebuster')return o.grave?230-19*c+45*rebuild+need:0
 if(type==='iceburg'){
  const e=z.find(e=>Math.abs(e.x-c)<.75&&(e.fire||e.big||e.x<2))
  if(e)return 490+need
  return backlog&&c>=3&&c<=5&&!has(type)?65+need*.2:0
 }
 if(type==='celerystalker'){
  const rear=z.some(e=>e.x<c&&c-e.x<1.1)
  if(rear)return 300+need
  if(c<2||c>4)return 0
  return 125+need*.65-35*Math.abs(c-3)-65*has(type)
 }
 if(c>=f-.1)return 0
 if(type==='parsnip'){
  if(c>5||c<2&&!l.urgent&&backlog===false)return 0
  return 180+need-170*has(type)-32*Math.abs(c-Math.min(4,Math.floor(f-.2)))+stage*8
 }
 if(type==='sapfling'){
  if(c>3)return 0
  return 115+Math.min(60,need)-125*has(type)-22*Math.abs(c-1)+stage*15
 }
 if(c>4)return 0
 const area=type==='bloomerang'&&z.length>=3?50:0
 return 250+need+area+185*rebuild-76*l.guns.length-26*c-30*has(type)
}
const key=x=>String(x||"").toLowerCase().replace(/^rtid\(([^@]+)@planttypes\)$/,"$1")
const costs={sunflower:50,wallnut:50,iceburg:0,cherry_bomb:150,gravebuster:0}
const active=g=>g?.gameStarted&&!g.gameWon&&!g.gameLost&&!g.gameOver&&!g.paused&&
 +g.levelDefinition?.LevelNumber===35&&g.levelDefinition.Name==="[EGYPT_LEVEL_NAME]"&&g.levelDefinition.StageModule==="RTID(EgyptNightStage@LevelModules)"
export function setup(ctx){
 let live=true,g,board,food,s,errors=0
 ctx.events.onDispose(()=>{finish("dispose");live=false;g=board=food=s=null})
 function watch(className,fn,methodName="update"){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const ret=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(errors<10)record("error",{className,methodName,message:String(e).slice(0,180)},true);if(errors++<4)console.error("[Egypt35]",e)}
   return ret
  }})
 }
 let db,run,sunMeter
 // One-shot runner. Only arm on this launch, never auto-enter again.
 const token="EG35AUTO_"+1798037227332, resume=Number(sessionStorage.getItem(token)||0),armed=resume>0||Date.now()<1798037227332+600000&&!localStorage.getItem(token)
 let phase=armed?"boot":"idle",main,clock=0,rounds=resume,lastLevel=null,lastWave=0,delay=0,variant=resume?Number(sessionStorage.getItem(token+".mode")||0):0
 function signal(event,info=""){
  try{localStorage.setItem(token+".trace","EG35AUTO|"+1798037227332+"|"+Date.now()+"|"+rounds+"|"+event+"|"+String(info).slice(0,140)+"|END35")}catch{}
 }
 function stopTrial(reason){phase="done";signal(reason)}
 function retryGame(ui){
   if(phase!=="playing"||!lastLevel?.gameLost||lastLevel.gameWon||!ui?.gameLoseButtons?.active)return
   variant=(variant+1)%3
   phase="restarting";signal("retry",lastWave+"-"+variant)
   sessionStorage.setItem(token,String(rounds))
   sessionStorage.setItem(token+".mode",String(variant))
   setTimeout(()=>{if(phase==="restarting"&&lastLevel.gameLost&&!lastLevel.gameWon)globalThis.location.reload()},1800)
  }
  if(armed){
  sessionStorage.removeItem(token)
  try{watch("UIInGame",ui=>{if(ui?.gameLoseButtons?.active)retryGame(ui)},"showGameLoseButtons")}catch{}
  try{watch("mainScene",()=>{if(phase==="playing"||phase==="restarting")stopTrial("exit")},"start")}catch{}
  localStorage.setItem(token,"once");signal("loaded")
  try{watch("mainScene",m=>{main=m},"start")}catch(e){signal("main-hook",e)}
  try{watch("mainScene",m=>{main=m})}catch{}
  try{watch("KeyListener",(k,dt)=>{
   if(phase==="enter"&&Date.now()-(k.eg35Mark||0)>15000){k.eg35Mark=Date.now();signal("waiting",k.constructor.CurrentScene)}
   if(phase!=="boot")return
   if(!clock)signal("listener",typeof k.constructor.goToLevel)
   clock+=dt||.016
   if(!main||clock<4||main.settingsShown||main.playersShown||k.constructor.screenColorTweening)return
   phase="enter";signal("enter")
   Promise.resolve(k.constructor.goToLevel(["egypt35"],[],true,false)).then(()=>signal("entered"),e=>stopTrial("entry-error:"+e))
  })}catch(e){signal("key-hook",e)}
  try{watch("levelController",(a,dt)=>{
   if(phase==="done"||phase==="boot")return
   if(!a.levelDefinition)return
   const l=a.levelDefinition
   if(+l.LevelNumber!==35||l.Name!=="[EGYPT_LEVEL_NAME]"){
    if(a.gameStarted&&phase==="playing")stopTrial("wrong-level")
    return
   }
   if(!a.gameStarted&&!a.gameWon&&!a.gameLost){
    if(phase==="enter"){
     const tips=a.levelObjectiveShower
     if(tips?.node?.active&&!tips.faded&&!tips.playingTween&&typeof tips.continue==="function"){
       tips.continue();signal("objectives")
     }
     clock+=dt||.016
     const ui=board?.[0]?.[0]?.UIInGame
     if(!a.eg35Seen||Date.now()-a.eg35Seen>10000){
      a.eg35Seen=Date.now()
      signal("loading",[a.rocked,a.isSeedChooserMode?.(),a.viewButton?.node?.active,ui?.paused,ui?.cards?.CFs?.length,ui?.cards?.gameStartButton?.node?.active,a.alreadyReadySetPlant].join(","))
     }
     if(!a.rocked&&a.isSeedChooserMode?.()&&a.viewButton?.node?.active&&clock>10){
      signal("ready");a.letsRock()
     }
     if(ui?.paused&&ui.pauseScreen?.node?.active&&!a.eg35Resume){a.eg35Resume=true;ui.pauseMenu()}
    }
    return
   }
   if(lastLevel!==a||phase==="restarting"&&a.gameStarted&&!a.gameLost){
    lastLevel=a;phase="playing";rounds++;lastWave=-1;delay=0;signal("level",a.difficulty)
   }
   if(a.gameWon){stopTrial("won");return}
   if(phase!=="playing")return
   if(a.gameStarted&&a.currentWave===0&&board?.[0]?.[0]?.UIInGame?.paused&&!a.eg35Resume){a.eg35Resume=true;board[0][0].UIInGame.pauseMenu()}
   if(a.gameStarted&&!a.egSpeed&&board?.[0]?.[0]?.UIInGame?.normal2x){
    const ui=board[0][0].UIInGame
    a.egSpeed=true
    if(ui.s2xButton?.normalSprite===ui.normal2x&&ui.s2xButton.node.active)ui.speedUp(false)
   }
   if(a.currentWave!==lastWave){lastWave=a.currentWave;signal("wave",lastWave)}
   if(a.gameLost&&a.gameOver){
    const ui=board?.[0]?.[0]?.UIInGame
    if(!ui?.gameLoseButtons?.active)return
    if((delay+=dt||.016)<1)return
    variant=lastWave<8?1:(variant+1)%3
    phase="restarting";signal("retry",lastWave+"-"+variant)
    sessionStorage.setItem(token,String(rounds))
   sessionStorage.setItem(token+".mode",String(variant))
   setTimeout(()=>{if(phase==="restarting"&&lastLevel.gameLost&&!lastLevel.gameWon)globalThis.location.reload()},1800)
   }
  })}catch(e){signal("level-hook",e)}
 }

 const prefix="EgyptPilot35.v1."
 const round=n=>Number.isFinite(n)?Math.round(n*100)/100:null
 function begin(a){
  if(run)return
  try{
   db=globalThis.localStorage
   if(!db?.setItem)return
   const id=Date.now()+"-"+Math.floor(1e6*Math.random())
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
   record("start",{version:"2.0.0",variant,difficulty:a.difficulty??null,refresh:a.constructor?.PlantfoodRefresh??null},true)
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
   const entry="EG35BEGIN|"+run.id+"|"+run.seq+"|"+json.length+"|"+json+"|EG35END"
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
 function finish(reason){
  if(!run)return
  record("end",{reason,sun:sunMeter?.CurrentValue,food:food?.plantFoodNum,left:s?.left,plants:s?.plants,hp:run.a.bossZombie?.health},true)
  run=null
 }
 function life(a,dt){
  if(run&&a!==run.a)finish("restart")
  if(run&&(a.gameWon||a.gameLost||a.gameOver||!a.gameStarted)){
   finish(a.gameWon?"won":a.gameLost?"lost":a.gameOver?"gameOver":"exit")
  }
  if(active(a)){
   if(run&&a.currentWave<run.wave)finish("restart")
   begin(a)
   if(!run)return
   run.time+=Math.min(.5,dt||1/60)
   if(run.wave!==a.currentWave){
    run.wave=a.currentWave
    record("wave",{next:round(a.NextWaveCountdown),threshold:round(a.NextWaveZombieHealthPercentage)},true)
   }
   if(run.paused){run.paused=false;record("resume")}
   if(run.time-run.saved>=2)record("pulse",{index:board?.[0]?.[0]?.UIInGame?.index},true)
  }else if(run&&a.paused&&!run.paused){run.paused=true;record("pause",{},true)}
 }
 try{watch("SunCount",a=>sunMeter=a)}catch{}
 try{watch("levelController",a=>{if(run?.a===a)finish(a.gameWon?"won":a.gameLost?"lost":"exit")},"onDisable")}catch{}
 let collision=null,guardReady=false
 try{
  ctx.unsafe.hooks.wrapMethod({className:'ZombossMechZombie',methodName:'killInRange',handler({thisArg:b,callNext}){
   if(!live||!b.rushing||g?.bossZombie!==b||!active(g)||!s||s.g!==g)return callNext()
   collision=b
   try{return callNext()}finally{collision=null}
  }})
  ctx.unsafe.hooks.wrapMethod({className:'Plant',methodName:'kill',handler({thisArg:p,callNext}){
   const b=collision
   if(!b?.rushing||!live||!s||p.dead||p.invincible||p.fooding||!p.foodable||key(p.Plant_Type)==='celerystalker'&&board.some((row,r)=>[b.lIndex,b.lIndex-1].includes(r)&&row.some(cell=>cell.getAllPlants().some(x=>x&&!x.dead&&x.foodable&&['parsnip','repeater','bloomerang'].includes(key(x.Plant_Type)))))||p.leapTween||p.sheepend||!food?.plantFoodNum||s.charge?.spent)return callNext()
   try{
    const cell=p.inLnC
    if(cell&&cell.getAllPlants(false).includes(p)&&!cell.UIInGame?.paused){
     const before=food.plantFoodNum
     cell.plantfood()
     if(p.fooding||food.plantFoodNum<before){
      s.charge??={at:s.t}
      s.charge.spent=true;s.charge.saved=p;s.boost=s.t+4.5
      record('boost',{name:key(p.Plant_Type),r:cell.lIndex+1,c:cell.cIndex+1,before,after:food.plantFoodNum,reason:'interrupt',fooding:p.fooding},true)
     }
    }
   }catch(e){if(errors++<5)record('error',{message:String(e)},true)}
   return callNext()
  }})
  guardReady=true
 }catch{}
 let belt,npc
 watch("Conveyor",a=>belt=a)
 try{watch("NPC_Controller",a=>npc=a,"onLoad")}catch{}
 watch("Square",a=>board=a.inLawnLnCs)
 watch("PlantFoodCount",a=>food=a)
 watch("plantFood",d=>{
  if(active(g)&&!board?.[0]?.[0]?.UIInGame?.paused&&d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&!food?.full?.()&&d.collectable())d.collect()
 },"specialDroppingUpdate")
 let dialog=0
 watch("levelController",(a,dt)=>{
  if(a.levelDefinition?.StageModule!=="RTID(EgyptNightStage@LevelModules)"||+a.levelDefinition.LevelNumber!==35)return
  if(a.isIntroNarrating&&npc?.CurrentFlow?.length&&Date.now()>dialog){
    dialog=Date.now()+1100;npc.RunFlow()
  }
  tick(a,dt)
 })
 function tick(a,dt){
  g=a
  try{life(a,dt)}catch{}
  if(!active(a)){if(!a.paused)s=null;return}
  if(!board?.[4]?.[8]||!belt||belt.node?.activeInHierarchy===false)return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||ui.indexLocked)return
  if(!s||s.g!==g||s.board!==board)s={g,board,t:0,next:0,boost:0,plants:0,pending:null,last:-2}
  s.t+=Math.min(dt||.016,.15)
  if(s.t<s.next)return
  s.next=s.t+.09
  if(s.pending){
   const {o,card,type}=s.pending;s.pending=null
   if(ui.index===8&&ui.currentCF===card&&ui.currentFreeCF===card){
    try{o.cell.PlaceUIPlant()
     record('plant',{name:type,r:o.r+1,c:o.c+1},true);s.plants++
    }finally{if(ui.index===8&&ui.currentCF===card)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
  const cards=belt.getCards(),plants=[],en=[],cells=[],rows=new Set(),seen=new Set()
  const boss=g.bossZombie,x0=board[0][0].node.worldPosition.x,pitch=board[0][1].node.worldPosition.x-x0
  const name=k=>key(k?.Type||k?.ca?.Type||k?.PF?.CODENAME)
  for(let r=0;r<5;r++){
   for(const z of board[r][0].inLane?.zombiePool?.()||[]){
    if(!z||z.dead||z.hypnotized||z.displayed)continue
    if(z===boss||z.isBoss||/zomboss/.test(z.Zombie_Type||'')){rows.add(r);continue}
    if(seen.has(z))continue
    seen.add(z)
    const x=(z.worldPositionX-x0)/pitch
    if(x< -1||x>11)continue
    const type=z.Zombie_Type||'',big=/gargantuar/.test(type),fire=/explorer/.test(type)
    en.push({r,x,type,big,fire,hp:z.health,freeze:z.freeze>0})
   }
   for(let c=0;c<7;c++){
    const cell=board[r][c],o={r,c,cell,grave:!!(cell.haveTomb||cell.tombstone)}
    cells.push(o)
    for(const p of cell.getAllPlants())if(p&&!p.dead)plants.push({...o,p,type:key(p.Plant_Type)})
   }
  }
  const center=Number(boss?.lIndex??boss?.inLnC?.lIndex??2)
  if(!rows.size)rows.add(center)
  const count=food?.plantFoodNum||0
  if(s.t>s.last+1){
   s.last=s.t
   record("board",{guardReady,hp:boss?.health,stage:boss?.currentStage,center,rows:[...rows],rush:!!boss?.rushing,food:count,cards:cards.map(name),plants:plants.map(p=>[p.type,p.r+1,p.c+1]),zombies:en.map(e=>[e.type,e.r+1,round(e.x+1),round(e.hp)])})
  }
  const available=type=>cards.find(k=>name(k)===type&&k.ca&&!k.ca.locked&&!k.ca.cooling&&k.ca.getSelectable?.()!==false)
  function put(type,score){
   const card=available(type)
   if(!card)return false
   const list=cells.map(o=>[o,score(o)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])
   for(const [o] of list){
    if(o.cell.plantSpawning||!o.cell.putPlantTypeAvailable(true,card.Type||card.ca?.Type||type,true,false))continue
    if(ui.currentFreeCF===card)ui.tryChangingIndex(8)
    else belt.chooseCard(card,card.ca)
    if(ui.index!==8)return false
    s.pending={o,card,type};return true
   }
   return false
  }
  const rushing=!!boss?.rushing
  const usable=plants.filter(q=>q.p.foodable&&!q.p.fooding)
  function spend(q,reason){
   const before=food.plantFoodNum
   q.cell.plantfood()
   record('boost',{name:q.type,r:q.r+1,c:q.c+1,before,after:food.plantFoodNum,reason,rows:[...rows],hp:boss?.health},true)
   s.boost=s.t+4.5
  }
  if(rushing){
   if(!s.charge){
    s.charge={at:s.t,spent:false}
    record('charge',{rows:[...rows],count},true)
   }
   return
  }
  if(s.charge){
   record('chargeEnd',{spent:s.charge.spent,alive:s.charge.saved&&!s.charge.saved.dead,stun:boss?.mechStunningCD,duration:round(s.t-s.charge.at)},true)
   s.charge=null
  }
  const L=assess(plants,en,rows)
  if(count&&s.t>=s.boost){
   const full=count>=5||food.full?.()
   let pick=chooseFood(usable,en,rows,count,boss,full,L)
   if(pick?.prepare){
    if(put('iceburg',o=>L[o.r].front>o.c+1?140-o.c:0))return
    pick=chooseFood(usable,en,rows,count,boss,full,L,true)
   }
   if(pick?.q){spend(pick.q,pick.reason);return}
  }
  if(!cards.length)return
  const choices=[]
  for(const type of new Set(cards.map(name))){
   if(!available(type))continue
   const backlog=cards.length>=3||cards.filter(k=>name(k)===type).length>1
   for(const o of cells){
    const score=placement(type,o,L,boss?.currentStage||0,backlog)
    if(score>0)choices.push({o,score,type})
   }
  }
  for(const v of choices.sort((a,b)=>b.score-a.score)){
   const {o,type}=v,card=available(type)
   if(!card||o.cell.plantSpawning||!o.cell.putPlantTypeAvailable(true,card.Type||card.ca?.Type||type,true,false))continue
   if(ui.currentFreeCF===card)ui.tryChangingIndex(8)
   else belt.chooseCard(card,card.ca)
   if(ui.index===8)s.pending={o,card,type}
   return
  }
 }
}