// Offline only. Search on a local copy of the observable wave 8 state.
// Distances are expressed in simulator units (100 per tile).
function* predict({board,food,ui,dt,time},width,modeId=0){
 const tiles=board.flat(), zs=board.flatMap(row=>row[0].inLane.zombiePool())
 const groups=new Map()
 for(const z of zs){
   if(!groups.has(z.team))groups.set(z.team,[])
   groups.get(z.team).push(z)
 }
 zs.splice(0,zs.length,...Array.from(groups.values()).flatMap(g=>g.sort((a,b)=>a.worldPositionX-b.worldPositionX)))
 const n=zs.length, lane=[],team=[],speed=[],foodId=[],fast=[],rad=[],iceRad=[]
 for(const [i,z] of zs.entries()){
  lane[i]=z.r; team[i]=z.team; speed[i]=100*z.v*dt;foodId[i]=+z.havePlantfood
  fast[i]=z.Zombie_Type.startsWith("camel")?6:4.5
  rad[i]=150+(z.Zombie_Type.includes('pharaoh')?30:24)*100/68
  iceRad[i]=z.Zombie_Type.includes('pharaoh')?69:59
 }
 const steps=s=>Math.ceil((s-1e-7)/dt)
 const cooldown=name=>steps(ui.cards.CFs.find(c=>c.Type===name).CD)
 const init={t:0,cd:cooldown("cherry_bomb"),ice:cooldown("iceburg"),nut:cooldown("wallnut"),pf:food.plantFoodNum,
 cash:ui.levelTasks[0].objdata.LeftSun,
 x:Float64Array.from(zs,z=>z.worldPositionX),fr:Float64Array.from(zs,z=>z.freeze-time),
 p:Float64Array.from(tiles,o=>o.haveTomb?-2:o.p?.Plant_Type==='iceburg'?-1:o.p?.health||0),
 path:[],alive:n}
 const explode=steps(.72),duration=steps(35)+1,aux=steps(20)+1,settle=explode+steps(.8)
 const copy=s=>({...s,p:s.p.slice(),x:s.x.slice(),fr:s.fr.slice(),path:s.path.slice()})
 function forward(s,until,blast=-1){
  const {x,p,fr}=s
  for(;s.t<until;){
   ++s.t
   if(blast>=0&&s.t===s.path.at(-1)[0]+explode){
    const r=Math.floor(blast/9),c=blast%9
    for(let i=0;i<n;i++)if(x[i]<1e5&&Math.abs(lane[i]-r)<=1&&Math.abs(c*100-x[i])<=rad[i]){
      x[i]=1e6;s.alive--;s.pf+=foodId[i]
    }
    for(let j=0;j<45;j++)if(p[j]===-2&&Math.abs(Math.floor(j/9)-r)<=1&&Math.abs(j%9-c)<=1)p[j]=0
    if(!s.alive)return true
   }
   let prev=-1
   for(let i=0;i<n;i++){
    const a=x[i]
    if(a>=1e5)continue
    const row=lane[i]*9
    if(fr[i]<=s.t*dt){
     const col=Math.floor((a+42)/100),idx=row+col
     let block=-1
     for(let k=Math.max(0,col-1);k<=Math.min(8,col+1);k++)if(p[row+k]===-1&&Math.abs(a-100*k)<iceRad[i]){block=row+k;break}
     if(block>=0){p[block]=0;fr[i]=s.t*dt+10}
     else if(col>=0&&col<9&&p[idx]>0&&a>=100*col-40&&a<=100*col+58)p[idx]=Math.max(0,p[idx]-dt*100)
     else if(prev<0||team[prev]!==team[i]||a-x[prev]>(fr[prev]>s.t*dt?77:75))x[i]-=speed[i]*(a>885?fast[i]:1)
     if(x[i]<-100)return false
    }
    prev=i
   }
  }
  return true
 }
 function defend(s,until,mode){
  while(s.t<until){
   if(s.t>=s.ice||s.t>=s.nut&&s.cash%150>=50){
    let best=-1e5,chosen=-1
    for(let i=0;i<n;i++){
     const a=s.x[i],r=lane[i]
     if(a>680||a< -35||s.fr[i]>s.t*dt)continue
     const c=Math.max(0,Math.floor(a/100+.28)),j=r*9+c
     if(s.p[j]!==0||c>8)continue
     let sc=-(a+80)*dt/speed[i]
     if(mode===1)sc+=r<2?16:0
     if(mode===2)sc+=r>2?16:0
     if(mode===4)continue; if(mode===3)sc+=r===2?20:0
     if(sc>best){best=sc;chosen=j}
    }
    if(chosen>=0){
     const nut=s.t>=s.nut&&s.cash%150>=50&&(s.t<s.ice||mode%2===0)
     s.path.push([s.t,nut?"wallnut":"iceburg",chosen])
     if(nut){s.nut=s.t+aux;s.cash-=50;s.p[chosen]=4000}
     else{s.ice=s.t+aux;s.p[chosen]=-1}
    }
   }
   if(!forward(s,Math.min(until,s.t+steps(.5))))return false
  }
  return true
 }
 function score(s){
   let early=0,min=120,rows=0,dist=0
   const lo=[99,99,99,99,99],hi=[-9,-9,-9,-9,-9]
   for(let i=0;i<n;i++)if(s.x[i]<1e5){
    const pos=s.x[i]/100,r=lane[i],deadline=(s.x[i]+95)*dt/speed[i]+Math.max(0,s.fr[i]-s.t*dt)
    min=Math.min(min,deadline);early+=Math.max(0,34-deadline)
    lo[r]=Math.min(lo[r],pos);hi[r]=Math.max(hi[r],pos);rows|=1<<r
   }
   for(let i=0;i<5;i++)dist+=Math.max(0,hi[i]-lo[i]-3.55)
   const split=(rows&1)&&(rows&24)||(rows&3)&&(rows&16)
   if(modeId===1)return -s.alive*1.6-early*.16+Math.min(min,45)*1.6+s.pf*23-dist*6-(split&&s.cash<300?170:0)
   if(modeId===2)return -s.alive*2.3-early*.38+Math.min(min,46)*1.1+s.pf*60-dist*10-(split&&s.cash<300?170:0)
   return -s.alive*1.3-early*.35+Math.min(min,44)*1.7+s.pf*(s.path.filter(a=>a[1]==="cherry_bomb").length===1?70:5)-dist*5-(split&&s.cash<300?140:0)
 }
 let beam=[init],best=init
 for(let depth=0;depth<Math.floor(init.cash/150);depth++){
  const next=[]
  for(const orig of beam){yield;
   if(orig.cash<150)continue
   const start=orig.pf?orig.t:Math.max(orig.cd,orig.t)
   for(let mode=0;mode<(orig.cash<300?5:depth===0?4:3);mode++){
    const s=copy(orig)
    if(!defend(s,start,mode))continue
    const horizon=modeId===1?(orig.cash<300?36:depth===0?25:orig.pf?42:16):orig.cash<300?29:depth===0?25:orig.pf?36:11
    for(let wait=0;wait<=horizon;wait+=orig.cash<300?.5:modeId===1?(depth===0?1.5:2.5):modeId===2?(depth===0?1:2):depth===0?2:3){
     if(!defend(s,start+steps(wait),mode))break
     yield;const at=copy(s)
     if(!forward(at,s.t+explode-1))break
     const options=[]
     for(let j=0;j<45;j++)if(!s.p[j]){
      const r=Math.floor(j/9),c=j%9
      let count=0,bonus=0
      for(let i=0;i<n;i++){
       if(Math.abs(lane[i]-r)>1||Math.abs(at.x[i]-100*c)>rad[i])continue
       count++;bonus+=foodId[i]*100+Math.max(0,440-at.x[i])*.02
      }
      if(count>0&&(s.cash>=150))options.push([j,bonus+count*3,count])
     }
     options.sort((a,b)=>b[1]-a[1])
     for(const [j,,count] of options.slice(0,6)){ if(orig.cash<300&&at.alive-count>=best.alive)continue
      const q=copy(s)
      if(q.t<q.cd)q.pf--
      q.cash-=150;q.cd=q.t+duration
      q.path.push([q.t,"cherry_bomb",j])
      if(!forward(q,q.t+settle,j))continue
      if(!q.alive)return q
      if(q.alive<best.alive)best=q
      q.score=score(q)
      next.push(q)
     }
    }
   }
  }
  next.sort((a,b)=>b.score-a.score)
  const seen=new Set();beam=[]
  for(const q of next){
   const key=[Math.floor(q.t*dt/2),q.alive,q.pf,q.path.at(-1)[2]].join(',')
   if(seen.has(key))continue
   seen.add(key);beam.push(q)
   if(beam.length>=width)break
  }
  if(!beam.length)break
 }
 // Refine promising sequences by changing one placement or wait at a time.
 function evaluate(path){
   const s=copy(init)
   let last=-1
   for(const [tick,name,id] of path){
    if(tick<last||id<0||id>=45)return
    last=tick
    if(!forward(s,tick)||s.p[id])return
    if(name==='cherry_bomb'){
     if(tick<s.cd&&!s.pf||s.cash<150||tick<s.t)return
     if(tick<s.cd)s.pf--
     s.cd=tick+duration;s.cash-=150;s.path.push([tick,name,id])
     if(!forward(s,tick+settle,id))return
     if(!s.alive)break
    }else{
     if(tick<s.t)return
     if(name==='iceburg'){
      if(tick<s.ice)return
      s.ice=tick+aux;s.p[id]=-1
     }else{
      if(tick<s.nut||s.cash<50)return
      s.nut=tick+aux;s.p[id]=4000;s.cash-=50
     }
     s.path.push([tick,name,id])
    }
   }
   return s
 }
 if(best.alive>0&&best.alive<=8&&best.cash<150){
  for(let pass=0;pass<2;pass++){
   const source=best
   for(let i=source.path.length-1;i>=0;i--){
    const [t0,name,id]=source.path[i]
    const bomb=name==='cherry_bomb'
    const shifts=bomb?[0,-1,1,-2,2,-3,3,-5,5,-7,7]:[0,-1,1,-2,2,-3,3]
    for(const step of shifts){yield;
     for(const offset of (bomb?[0,1,-1,9,-9,8,-8,10,-10]:[0,-1,1,-9,9,-18,18,-10,10,-8,8])){
      if(!step&&!offset)continue
      const path=source.path.map(a=>a.slice())
      path[i][2]+=offset
      for(let j=i;j<path.length;j++)path[j][0]+=Math.round(step/dt)
      if(path[i][0]<0)continue
      const v=evaluate(path)
      if(v&&v.alive<best.alive)best=v
      if(!best.alive)return best
     }
    }
    if(best!==source)break
   }
   if(best===source)break
  }
 }

 return best
}


function* selectPlan(state){
 let best
 for(const [width,mode] of [[24,0],[52,1],[70,2]]){
  const r=yield* predict(state,width,mode)
  if(!best||r.alive<best.alive)best=r
  if(!best.alive)return best
  yield best
 }
 return best
}
function dangerChoice(en,plants,open,cd){
 const threats=en.filter(e=>e.x>-.65&&e.x<2.65&&!plants.some(p=>p.type==="wallnut"&&p.r===e.r&&p.c<e.x+.32&&p.c>e.x-1.4))
 .map(e=>({...e,deadline:(e.x+.6)/(e.ph?.19:.12)})).sort((a,b)=>a.deadline-b.deadline)
 if(!threats.length)return
 const e=threats[0]
 const row=open.filter(o=>o.r===e.r&&o.c<=e.x+.25&&o.c>=e.x-1.6).sort((a,b)=>b.c-a.c)
 return {e,row,block:e.deadline<cd+1.6}
}

const key=x=>String(x||"").toLowerCase().replace(/^rtid\(([^@]+)@planttypes\)$/,"$1")
const costs={sunflower:50,wallnut:50,iceburg:0,cherry_bomb:150,gravebuster:0}
const active=g=>g?.gameStarted&&!g.gameWon&&!g.gameLost&&!g.gameOver&&!g.paused&&
 +g.levelDefinition?.LevelNumber===34&&g.levelDefinition.Name==="[EGYPT_LEVEL_NAME]"&&g.levelDefinition.StageModule==="RTID(EgyptStage@LevelModules)"
export function setup(ctx){
 let live=true,g,board,food,s,errors=0
 ctx.events.onDispose(()=>{finish("dispose");live=false;g=board=food=s=null})
 function watch(className,fn,methodName="update"){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const ret=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(errors<10)record("error",{className,methodName,message:String(e).slice(0,180)},true);if(errors++<4)console.error("[Egypt34]",e)}
   return ret
  }})
 }
 let db,run,sunMeter
 // One-shot runner. Only arm on this launch, never auto-enter again.
 const token="EG34AUTO_"+1798033882901, resume=Number(sessionStorage.getItem(token)||0),armed=resume>0||Date.now()<1798033882901+600000&&!localStorage.getItem(token)
 let phase=armed?"boot":"idle",main,clock=0,rounds=resume,lastLevel=null,lastWave=0,delay=0,variant=resume?Number(sessionStorage.getItem(token+".mode")||0):0
 function signal(event,info=""){
  try{localStorage.setItem(token+".trace","EG34AUTO|"+1798033882901+"|"+Date.now()+"|"+rounds+"|"+event+"|"+String(info).slice(0,140)+"|END34")}catch{}
 }
 function stopTrial(reason){phase="done";signal(reason)}
 function retryGame(ui){
   if(phase!=="playing"||!lastLevel?.gameLost||lastLevel.gameWon||!ui?.gameLoseButtons?.active)return
   variant=lastWave<8?1:(variant+1)%3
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
   if(phase==="enter"&&Date.now()-(k.eg34Mark||0)>15000){k.eg34Mark=Date.now();signal("waiting",k.constructor.CurrentScene)}
   if(phase!=="boot")return
   if(!clock)signal("listener",typeof k.constructor.goToLevel)
   clock+=dt||.016
   if(!main||clock<4||main.settingsShown||main.playersShown||k.constructor.screenColorTweening)return
   phase="enter";signal("enter")
   Promise.resolve(k.constructor.goToLevel(["egypt34"],[],true,false)).then(()=>signal("entered"),e=>stopTrial("entry-error:"+e))
  })}catch(e){signal("key-hook",e)}
  try{watch("levelController",(a,dt)=>{
   if(phase==="done"||phase==="boot")return
   if(!a.levelDefinition)return
   const l=a.levelDefinition
   if(+l.LevelNumber!==34||l.Name!=="[EGYPT_LEVEL_NAME]"){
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
     if(!a.eg34Seen||Date.now()-a.eg34Seen>10000){
      a.eg34Seen=Date.now()
      signal("loading",[a.rocked,a.isSeedChooserMode?.(),a.viewButton?.node?.active,ui?.paused,ui?.cards?.CFs?.length,ui?.cards?.gameStartButton?.node?.active,a.alreadyReadySetPlant].join(","))
     }
     if(!a.rocked&&a.isSeedChooserMode?.()&&a.viewButton?.node?.active&&clock>10){
      signal("ready");a.letsRock()
     }
     if(ui?.paused&&ui.pauseScreen?.node?.active&&!a.eg34Resume){a.eg34Resume=true;ui.pauseMenu()}
    }
    return
   }
   if(lastLevel!==a||phase==="restarting"&&a.gameStarted&&!a.gameLost){
    lastLevel=a;phase="playing";rounds++;lastWave=-1;delay=0;signal("level",a.difficulty)
   }
   if(a.gameWon){stopTrial("won");return}
   if(phase!=="playing")return
   if(a.gameStarted&&a.currentWave===0&&board?.[0]?.[0]?.UIInGame?.paused&&!a.eg34Resume){a.eg34Resume=true;board[0][0].UIInGame.pauseMenu()}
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

 const prefix="EgyptPilot34.v1."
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
   record("start",{version:"2.0.1",variant,difficulty:a.difficulty??null,refresh:a.constructor?.PlantfoodRefresh??null},true)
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
   const entry="EG34BEGIN|"+run.id+"|"+run.seq+"|"+json.length+"|"+json+"|EG34END"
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
  record("end",{reason,sun:sunMeter?.CurrentValue,food:food?.plantFoodNum,left:s?.left,bombs:s?.bombs},true)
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
 function snapshot(en,plants,graves,cards,cd){
  if(!run||run.time-run.last<.95)return
  run.last=run.time
  const zombies=en.map(e=>{
   if(!run.birth)run.birth=new WeakMap()
   if(!run.ids.has(e.z)||run.birth.get(e.z)!==e.z.spawnedWave){run.ids.set(e.z,++run.n);run.birth.set(e.z,e.z.spawnedWave)}
   const id=run.ids.get(e.z)
   if(!run.known)run.known=new Set()
   if(!run.known.has(id)){run.known.add(id);record("spawn",{id,type:e.z.Zombie_Type,wave:e.z.spawnedWave??e.born,row:e.r+1,food:!!e.z.havePlantfood})}
   return [id,e.r+1,round(e.x+1),round(e.v),round(e.z.health),+!!e.z.havePlantfood]
  })
  record("board",{sun:sunMeter?.CurrentValue,left:s.left,food:food?.plantFoodNum,cd:round(cd),refresh:!s.noRefresh,
   next:round(g.NextWaveCountdown),threshold:round(g.NextWaveZombieHealthPercentage),waveHP:round(g.WaveLeftHealth/g.WaveToughness),
   ready:cards.filter(c=>c?.ca?.getSelectable?.()).map(c=>c.Type),graves:graves.map(o=>10*(o.r+1)+o.c+1),
   plants:plants.map(p=>[p.type,p.r+1,p.c+1,round(p.p.health)]),zombies})
 }

 watch("Square",a=>board=a.inLawnLnCs)
 watch("PlantFoodCount",a=>food=a)
 for(const name of ["sun","plantFood"])watch(name,d=>{
  if(active(g)&&!board?.[0]?.[0]?.UIInGame?.paused&&d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&
    (name==="sun"?d.mode==="Normal":!food?.full?.())&&d.collectable())d.collect()
 },"specialDroppingUpdate")
 watch("levelController",tick)

 let listener,notice
 function hint(msg,seconds=2){
  try{
   if(!live||!active(g)||!listener?.gameTipString)return
   if(listener.gameTipTime>0||listener.gameTipStringSchedules?.length){notice={g,s,msg,seconds,until:s.t+3};return}
   notice=null
   listener.gameTipString(msg,seconds)
  }catch{}
 }
 // Read the engine's target rectangles before the blast changes the zombie pool.
 try{watch("KeyListener",a=>{listener=a;if(notice&&notice.s===s&&s&&notice.g===g&&s.t<notice.until&&!(a.gameTipTime>0)&&!a.gameTipStringSchedules?.length)hint(notice.msg,notice.seconds)})}catch{}
 try{ctx.unsafe.hooks.wrapMethod({className:"LnC",methodName:"explodeCherry3x3",handler({thisArg:tile,callNext}){
  let pending,actual
  try{
   if(live&&active(g)&&s?.shot?.cell===tile){
    pending=s.shot;s.shot=null
    const lane=tile.inLane
    const targets=new Set([lane,lane.UpperLane,lane.LowerLane].flatMap(l=>l?.zombiePool?.()||[]))
    const rect=[...targets][0]?.bodyRecReal?.constructor
    if(!targets.size)actual=0
    else if(rect?.createRectangleNodeCenter){
     const box=rect.createRectangleNodeCenter(tile.node,3*pending.w,3*pending.h)
     actual=[...targets].filter(z=>box.judgeCrossRec(z.bodyRecReal)).length
    }
   }
  }catch{}
  const ret=callNext()
  if(pending)record("blast",{tile:pending.label,expected:pending.expected,actual:actual??null},true)
  if(pending)hint("第"+pending.wave+"波  樱桃 "+pending.label+"  预计"+pending.expected+(actual==null?"":"  覆盖"+actual),2.4)
  return ret
 }})}catch{}
 function tick(a,dt){
  try{life(a,dt)}catch{}
  g=a
  if(!active(g)){if(!g.paused)s=null;return}
  if(!board?.[4]?.[8])return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||ui.indexLocked||ui.index!==-1||!ui.cards?.CFs)return
  if(s?.g!==g||s.board!==board)s={g,board,t:0,next:0,nuts:0,left:1800,blast:0,pf:0,slow:new WeakMap(),seenIce:new Set(),bombs:0,wall:0}
  s.t+=Math.min(dt||1/60,.25)
  if(s.t<s.next&&!(g.currentWave===8&&s.endgame&&!s.disabled))return
  s.next=s.t+.12
  const cards=ui.cards.CFs,idx=name=>cards.findIndex(k=>key(k?.Type||k?.PF?.CODENAME)===name)
  const wave=Number(g.currentWave)||0
  const remaining=ui.levelTasks?.find(t=>Number.isFinite(t?.objdata?.LeftSun))?.objdata.LeftSun
  if(Number.isFinite(remaining))s.left=Math.min(s.left,remaining)
  const en=[],seen=new Set(),plants=[],open=[],graves=[],cells=[]
  const x0=board[0][0].node.worldPosition.x,pitch=board[0][1].node.worldPosition.x-x0
  const height=Math.abs(board[1][0].node.worldPosition.y-board[0][0].node.worldPosition.y)
  // Project each target's horizontal hitbox, keeping lane selection identical to the game.
  function interval(z,x){
   try{
    const b=z.bodyRecReal?.prjX?.()
    if(b&&pitch>0&&b.y>b.x&&Number.isFinite(b.x+b.y)){
     const lo=(b.x-x0)/pitch,hi=(b.y-x0)/pitch
     if(lo<x+1&&hi>x-1)return [lo,hi]
    }
   }catch{}
   return [x-.23,x+.23]
  }
  const reaches=(e,c,shift)=>e.lo-shift<=c+1.5&&e.hi-shift>=c-1.5
  function add(z,r){
   if(!z||z.dead||z.displayed||z.hypnotized||seen.has(z)||!Number.isInteger(r)||r<0||r>4)return
   const x=pitch&&Number.isFinite(z.worldPositionX)?(z.worldPositionX-x0)/pitch:z.inLnC?.cIndex
   if(!(x>=-1&&x<=11))return
   seen.add(z)
   const prev=s.slow.get(z),ph=/pharaoh/.test(z.Zombie_Type||"")
   let v=ph ? .185 : .12
   if(prev&&prev.r===r&&prev.x>=x&&s.t>prev.t)v=Math.min(.65,.7*prev.v+.3*(prev.x-x)/(s.t-prev.t))
   const born=z.spawnedWave>0?z.spawnedWave:prev?.born??wave
   const measured=prev&&s.t>prev.t?(prev.x-x)/(s.t-prev.t):0
   const walk=measured>.08&&measured<.28?measured:prev?.walk
   s.slow.set(z,{x,r,v,t:s.t,born,walk})
   const [lo,hi]=interval(z,x)
   en.push({lo,hi,born,r,x,z,ph,v,eta:(x+.35)/Math.max(.09,v)})
  }
  for(let r=0;r<5;r++){
   for(const z of board[r][0].inLane?.zombiePool?.()||[])add(z,r)
   for(let c=0;c<9;c++){
    const cell=board[r][c],list=cell.getAllPlants().filter(p=>p&&!p.dead)
    const o={r,c,cell};cells.push(o)

    for(const p of list)plants.push({...o,p,type:key(p.Plant_Type)})
    if(!list.length&&!cell.plantSpawning)(cell.haveTomb||cell.tombstone?graves:open).push(o)
   }
  }
  for(const z of g._ZombiesInThisWave||[])add(z,z?.inLnC?.lIndex??z?.lIndex)
  en.sort((a,b)=>a.x-b.x)
  const first=en[0],eta=first?.eta??Infinity
  
  const left=s.left
  function legal(name,o){
   return o&&o.cell.putPlantTypeAvailable(true,cards[idx(name)]?.Type||name,true,false)
  }
  function plant(name,o){
   const i=idx(name),card=cards[i],cost=Number.isFinite(card?.SUNCOST)?Math.max(costs[name],card.SUNCOST):costs[name]
   if(!o||left<cost||!card?.ca?.getSelectable()||!legal(name,o))return false
   ui.tryChangingIndex(i)
   if(ui.index!==i){record("reject",{name,phase:"select"});return false}
   try{
    if(key(ui.currentCF?.Type)!==name)return false
    o.cell.PlaceUIPlant()
    if(ui.index!==-1&&!o.cell.plantSpawning){record("reject",{name,phase:"place",r:o.r+1,c:o.c+1});return false}
    if(name==="wallnut")s.nuts++
    s.left-=cost
    record("plant",{name,r:o.r+1,c:o.c+1,cost,left:s.left,sun:sunMeter?.CurrentValue,food:food?.plantFoodNum},true)
    return true
   }finally{if(ui.index===i)ui.tryChangingIndex(-1)}
  }
  const best=(arr,score)=>arr.map(o=>({o,n:score(o)})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n)[0]?.o

  // DazzyPair BV1VZQiYhEVd p9. Coordinates below use row/column starting at 1.
  const at=(r,c)=>cells.find(o=>o.r===r-1&&o.c===c-1)
  const slot=(type,r,c)=>plant(type,at(r,c))
  const ci=idx("cherry_bomb"),upper=cards[ci]?.ca?.clearCool?cards[ci].ca:ui.cards.cardsUIUpper?.[ci],cd=upper?.CD??(cards[ci]?.ca?.cooling?20:0)
  if(!upper?.clearCool||g.constructor?.PlantfoodRefresh===false)s.noRefresh=true
  try{snapshot(en,plants,graves,cards,cd)}catch{}
  if(!s.intro&&s.t>1&&ci>=0){
   s.intro=true
   hint((run?.seq?"日志已开启  ":"日志不可用  ")+(s.noRefresh?"埃及34  无刷新：坚果拖波，叶绿素全场冰冻":"埃及34  前两波合炸，叶绿素刷新樱桃"),3)
  }
  const hard=!s.noRefresh
  const wallPlan=s.noRefresh?[[2,6],[1,6],[4,6],[5,6],[3,6]]:[[2,6],[4,6],[1,6],[5,6],[3,6]]
  const digPlan=[[1,6],[1,7],[5,6],[5,7],[3,6],[5,2],[1,2],[2,3],[4,3],[3,5],[3,3],[2,5],[4,5],[1,4],[5,4]]
  const icePlan=[[3,8],[1,7],[5,7],[4,2],[2,2]]
  const occupied=(r,c,type)=>plants.find(p=>p.r===r-1&&p.c===c-1&&p.type===type)
  const ready=type=>cards[idx(type)]?.ca?.getSelectable()
  const reserve=plants.filter(p=>p.type==="iceburg"&&p.c<=2&&p.p.foodable&&!p.p.fooding)
  const critical=en.some(e=>e.x<1.6&&e.v>.035)
  const push=en.filter(e=>e.x<6.6&&e.v>.04)
  function blast(o){
   if(s.t<s.blast||!plant("cherry_bomb",o))return false
   s.shot={cell:o.cell,w:Math.abs(pitch),h:height,wave,label:(o.r+1)+"行"+(o.c+1)+"列",expected:en.filter(e=>Math.abs(e.r-o.r)<=1&&reaches(e,o.c,.8*e.v)).length}
   s.blast=s.t+1.6;s.bombs++;s.lastRow=o.r;return true
  }
  if(s.waveMark!==wave){s.waveMark=wave;s.waveAt=s.t}
  const age=s.t-s.waveAt
  if(wave<8){
   const B="cherry_bomb",N="wallnut",I="iceburg",G="gravebuster",H="sunflower"
   const cell=j=>at(Math.floor(j/10),j%10)
   const put=(k,j)=>plant(k,cell(j))
   const firstDig=[36,16,56,17,57,26,46,15,55,25,45,35,14,54,24,44,34,23,43,33,13,53,21,41,31,32,11,51,12,52]
   const schedule=s.queue??=[[0,H,22],[15,N,36],[15,I,38],[35,N,16],[55,N,56],[75,N,26],[95,N,46]]
   if(ready(G))for(const j of firstDig)if(put(G,j))return
   while(schedule.length&&s.t>=schedule[0][0]){
    const [time,type,j]=schedule[0]
    if(put(type,j)){schedule.shift();return}
    if(s.t-time<9)break
    record('skipped',{type,j},true);schedule.shift()
   }
   if(wave<2||!en.length)return
   if(!s.bombs){
    const group=en.filter(e=>e.r>=1&&e.r<=3)
    if(group.length>=11&&group.every(e=>Math.abs(e.x-e.v*.75-7)<1.78&&reaches(e,7,.75*e.v))||wave>=3&&age>4||first.x<4.9)blast(at(3,8))
    return
   }
   if(wave===3&&age>18&&ready(I))put(I,17)
   if(wave<4||s.t<s.blast)return
   if(s.bombs<3){
    if(s.bombs===1&&wave===4&&age<9+variant*.5)return
    const spot=at(s.bombs===1?2:4,8)
    if(cd>1&&food?.plantFoodNum&&legal(B,spot)&&upper?.clearCool&&cards[ci].ca.affordable!==false){
     upper.clearCool({getButton:()=>1});record('refresh',{before:cd,after:upper.CD},true)
    }
    blast(spot);return
   }
   if(wave===5&&ready(I)){
    const e=en.find(e=>e.ph&&e.x<7.4&&e.x>5.4&&e.r!==2)
    if(e)slot(I,e.r+1,7)
   }
   if(wave<6)return
   if(s.bombs===3&&ready(B)){
    const options=open.filter(o=>[1,3].includes(o.r)&&o.c>0&&legal(B,o))
    const carrier=en.find(e=>e.z.havePlantfood)
    const hit=(o,e)=>Math.abs(e.r-o.r)<=1&&reaches(e,o.c,.75*e.v)
    if(!food?.plantFoodNum&&(!carrier||!options.some(o=>hit(o,carrier)))&&age<19&&first.x>3.1)return
    const choice=best(options,o=>en.filter(e=>hit(o,e)).reduce((sum,e)=>sum+1+(e.z.havePlantfood?45:0)+(e.ph?1:0)+Math.max(0,5.7-e.x)*1.2,0)-(o.c===8?12:0))
    if(choice)blast(choice)
    return
   }
   if(s.bombs===4){
    if(ready(N)&&left>750){
     const hp=r=>plants.find(p=>p.r===r-1&&p.c===5&&p.type===N)?.p.health||0
     const rows=[1,5,2,4,3].filter(r=>en.some(e=>e.r===r-1&&e.x<6.2)&&legal(N,at(r,5)))
     rows.sort((a,b)=>hp(a)-hp(b))
     if(rows.length&&slot(N,rows[0],5))return
    }
    if(ready(I)){
     const target=en.find(e=>e.x<5.3&&e.x>=2&&!(e.z.freeze>0))
     if(target)slot(I,target.r+1,Math.min(6,Math.floor(target.x+1.3)))
    }
   }
   return
  }
  if(wave===8&&age<4.7&&first?.x>2.3)return

  if(hard&&wave>=6&&first?.x<1.55&&cd>11&&!food?.plantFoodNum&&s.t>=s.blast-.75){
   const d=dangerChoice(en,plants,open,cd)
   if(d?.block&&d.row.length&&d.e.v>.055){
    for(const type of (left%150>=50&&d.e.ph?["wallnut","iceburg"]:["iceburg","wallnut"])){
     if(!ready(type)||type==="wallnut"&&left%150<50&&d.e.deadline>5)continue
     const q=d.row.find(o=>legal(type,o))
     if(q&&plant(type,q)){
      record("intercept",{r:q.r+1,c:q.c+1,cd},true)
      if(s.endgame){s.endgame=null;s.replans=1}
      return
     }
    }
   }
  }
  if(hard&&wave===8&&food&&left>=150&&!s.disabled){
   try{
    if(!s.endgame&&s.t>=s.blast&&pitch>0){
     const seen=new Set(), units=[]
     for(let r=0;r<5;r++){
      let group
      for(const z of board[r][0].inLane.zombiePool()){
       if(!z||z.dead||z.displayed||z.hypnotized||seen.has(z))continue
       const x=100*(z.worldPositionX-x0)/pitch
       if(!Number.isFinite(x)||x< -100)continue
       seen.add(z)
       const type=key(z.Zombie_Type).replace(/^rtid\(([^@]+)@zombietypes\)$/,'$1')
       if(!group||!type.includes("segment"))group={}
       const v=type.includes('pharaoh')?.185:type.includes('flag')?.24:.12
       units.push({r,team:z.team?.[0]||group,Zombie_Type:type,worldPositionX:x,havePlantfood:!!z.havePlantfood,
        v:type.includes("camel")?.12:(z.v>.06&&z.v<.3?z.v:s.slow.get(z)?.walk??v),freeze:Number.isFinite(z.freeze)?(z.enter===undefined?s.t+z.freeze:z.freeze):0})
      }
     }
     if(units.length){
      const proxy=board.map((row,r)=>row.map((cell,c)=>{
       const a=plants.find(p=>p.cell===cell)
       return {haveTomb:cell.haveTomb||cell.tombstone,p:a?{Plant_Type:a.type,health:a.p.health??(a.type==='wallnut'?4000:300)}:null,
        inLane:{zombiePool:()=>units.filter(z=>z.r===r)}}
      }))
      const CFs=cards.map((k,i)=>({Type:key(k.Type||k.PF?.CODENAME),CD:Number(ui.cards.cardsUIUpper?.[i]?.CD??k.CD??0)}))
      const state={board:proxy,food:{plantFoodNum:food.plantFoodNum},ui:{cards:{CFs},levelTasks:[{objdata:{LeftSun:left}}]},time:s.t-(dt||.05),dt:.05}
      s.endgame={start:s.t,job:selectPlan(state)}
     }
    }
    const eg=s.endgame
    if(eg){
     if(eg.job){
      const stop=Date.now()+Math.max(9,Math.min(26,dt*500))
      do{
       const v=eg.job.next()
       if(v.value&&!v.done)eg.reserve=v.value
       if(v.done){
        eg.job=null;eg.path=v.value.path
        record('forecast',{alive:v.value.alive,actions:eg.path,elapsed:s.t-eg.start},true)
        break
       }
      }while(Date.now()<stop)
      if(eg.job&&eg.reserve&&(s.t-eg.start>=Math.min(5,(eg.reserve.path[0]?.[0]??100)*.05)||first?.x<1.5)){eg.path=eg.reserve.path;eg.job=null}
      if(eg.job&&s.t-eg.start<7&&(!first||first.x>1))return
      if(eg.job){eg.job=null;s.disabled=true;record('timeout-plan',{},true)}
     }
     if(!s.disabled&&eg.path.length){
      if(left<300&&s.t>=s.blast&&en.length&&ready("cherry_bomb")&&unitsClear()){
       s.disabled=true
       return
      }
      function unitsClear(){
       const liveUnits=new Set(board.flatMap(row=>row[0].inLane.zombiePool()).filter(z=>z&&!z.dead&&!z.hypnotized&&!z.displayed))
       if(liveUnits.size!==en.length)return false
       const spot=open.find(o=>legal("cherry_bomb",o)&&en.every(e=>Math.abs(o.r-e.r)<=1&&reaches(e,o.c,.55*e.v)&&reaches(e,o.c,.95*e.v)))
       return spot&&blast(spot)
      }
      const [tick,type,id]=eg.path[0],due=eg.start+tick*.05
      if(s.t+.00001<due&&(!first||first.x>-.35))return
      let o=cells[id]
      if(type==="iceburg"||type==="wallnut"){
       const incoming=en.filter(e=>e.v>.06&&e.x>=-.1&&e.x<1.65&&!plants.some(p=>p.type==="wallnut"&&p.r===e.r&&p.c<e.x+.35&&p.c>=e.x-1.1))
       const imminent=incoming.find(e=>((e.x+.6)/(e.ph?.19:.12))<cd+1&&!food.plantFoodNum)
       if(imminent&&imminent.r!==o.r){
        const rescue=best(open.filter(q=>q.r===imminent.r&&q.c<=imminent.x+.23&&q.c>=imminent.x-1.45&&legal(type,q)),q=>1+q.c)
        if(rescue){o=rescue;record("intercept",{r:o.r+1,c:o.c+1,cd},true)}
       }
      }
      if(type==="iceburg"&&left<=300&&en.some(e=>e.r===o.r&&e.x<o.c-.5)){eg.path.shift();return}
      const bomb=type==='cherry_bomb'
      if(bomb&&left>=300&&en.length){
       const next=eg.path.slice(1).find(a=>a[1]==="cherry_bomb")
       const needFood=next&&next[0]-tick<690&&food.plantFoodNum<=(cd>1?1:0)
       const carrier=needFood&&en.find(e=>e.z.havePlantfood)
       const must=en.filter(e=>e.x<1.6&&e.v>.06&&Math.abs(e.r-o.r)<=1)
       const hits=(q,e)=>Math.abs(e.r-q.r)<=1&&reaches(e,q.c,.75*e.v)
       if(carrier&&!hits(o,carrier)||must.some(e=>!hits(o,e))){
        const alt=best(open.filter(q=>legal(type,q)&&(!carrier||hits(q,carrier))&&must.every(e=>hits(q,e))),q=>1+en.filter(e=>hits(q,e)).length)
        if(alt)o=alt
       }
      }
      if(bomb&&left<300&&en.length){
       if(first.x>.25&&s.t<due+5&&en.some(e=>e.x>o.c+1.85)&&en.every(e=>Math.abs(e.r-o.r)<=1&&e.x>o.c-1.6))return
       const score=q=>en.filter(e=>Math.abs(e.r-q.r)<=1&&reaches(e,q.c,.75*e.v)).length
       const choice=best(open.filter(q=>legal(type,q)),score)
       if(choice&&(!legal(type,o)||score(choice)>score(o)))o=choice
      }
      if(bomb&&cards[ci].ca.affordable===false&&s.t<due+4&&first?.x>1.3)return
      if(bomb&&s.t>=s.blast&&legal(type,o)&&cd>1&&food.plantFoodNum>0&&cards[ci].ca.affordable!==false){
       upper.clearCool({getButton:()=>1});record('refresh',{before:cd,after:upper.CD},true)
      }
      if(bomb&&left>=300&&left<450&&first.x>.45&&en.length&&s.t<due+8){
       const clean=open.filter(q=>legal(type,q)).map(q=>{
        const tail=en.filter(e=>Math.abs(q.r-e.r)>1||!reaches(e,q.c,.75*e.v))
        const spread=tail.length?Math.max(...tail.map(e=>e.r))-Math.min(...tail.map(e=>e.r)):0
        return {q,tail,spread}
       }).filter(x=>x.spread<=2).sort((a,b)=>a.tail.length-b.tail.length)
       if(!clean.length)return
       if(en.some(e=>Math.abs(o.r-e.r)>1||!reaches(e,o.c,.75*e.v))){
        const same=clean.find(a=>a.q===o)
        if(!same)o=clean[0].q
       }
      }
      if(bomb?blast(o):plant(type,o)){
       eg.path.shift()
       if(bomb&&left>=300&&left<=650&&!eg.path.some(([tick2,k])=>k==="cherry_bomb"&&tick2-tick<110)){
        s.endgame=null;s.replans=1
       }
       if(!eg.path.length&&bomb&&left<300)s.disabled=true
       return
      }
      if(s.t<due+.55&&legal(type,o))return
      record('miss-plan',{type,id,cd},true)
     }
     s.replans=(s.replans||0)+1;s.endgame=null
     if(s.replans<=2&&!s.disabled)return
     s.disabled=true
    }else if(s.t<s.blast||!s.replans&&(!first||first.x>1.5)&&s.t-(s.enter8??=s.t)<2)return
   }catch(err){s.disabled=true;record('plan-error',{message:String(err)},true)}
  }

  if(!s.bombs&&en.length&&ready("cherry_bomb")){
   const middle=en.filter(e=>e.r===2)
   const fits=middle.filter(e=>reaches(e,7,.75*e.v)&&Math.abs(e.x-.75*e.v-7)<1.62)
   if(fits.length&&(fits.length>=3||fits.length===middle.length||middle[0].x<6.2)&&blast(at(3,8)))return
  }
  if(en.length&&s.t>=s.blast&&left>=150&&(s.bombs||first.x<5)){
   // Select a real empty tile between ranks. Wait for the outside lanes to join.
   const urgent=first.x<1.7||eta<10
   // Flag announcements precede the actual arrivals. Keep the old packs at the nuts.
   if(wave===4&&s.lateEntry===undefined)s.lateEntry=!en.some(e=>e.born===4&&e.x<=8.9)
   const join=wave===4&&s.bombs>=1&&s.bombs<=2&&first.x>3.7
   const options=[]
   for(const o of open){
    let fresh=0,edge=false,inner=false,n=0,rows=0,value=0,front=false
    for(const e of en){
     if(Math.abs(e.r-o.r)>1)continue
     const d=Math.abs(e.x-.8*e.v-o.c)
     if(d>1.73&&!(hard&&wave>=5&&d<1.84&&reaches(e,o.c,.72*e.v)&&reaches(e,o.c,.9*e.v)))continue
     if(join&&e.born===4&&(s.lateEntry?e.x<=(hard?8.70:8.55):e.x-.7*e.v<=8.73)&&reaches(e,o.c,.65*e.v)&&reaches(e,o.c,.9*e.v)){
      fresh++
      if(e.ph&&e.r===(o.r===1?0:4))edge=true
      if(e.r===o.r)inner=true
     }
     n++;rows|=1<<e.r
     value+=(d<1.42?11:7)+(e.ph?10:0)+Math.max(0,5-e.x)*3
      if(e.x<2)value+=60; if(e.x<first.x+1)value+=30
     if(e===first)front=true
     if(!s.noRefresh&&!urgent&&e.z.havePlantfood&&food?.plantFoodNum<=(cd>0?1:0))value+=hard?9000:2500
    }
    if(!n||!urgent&&o.r%2===0&&(!hard||wave<8))continue
    if(join&&s.bombs===1&&!food?.plantFoodNum&&en.some(e=>e.z.havePlantfood&&e.x<8.6)&&!en.some(e=>e.z.havePlantfood&&Math.abs(e.r-o.r)<=1&&reaches(e,o.c,.8*e.v)))continue
    if(join&&(!hard||s.bombs===1)&&(!edge||!inner||fresh<2||o.c>7||s.bombs===2&&o.r===s.lastRow))continue
    if(hard&&wave===8){value+=n*8;if(front&&first.x<3.9)value+=500}
    if(hard&&s.bombs===2&&o.r===s.lastRow)value-=20000
    if(front)value+=urgent?(hard?9000:900):s.bombs>=3&&s.bombs<=7&&first.x<(hard?2.6:5.18)?4000:200; if(s.t<s.blast+10&&Math.abs(o.r-s.lastRow)>=2)value+=80
    if(o.r===1||o.r===3)value+=6
    if(s.bombs===1&&o.r===1)value+=12
    if(s.bombs===2&&o.r===3)value+=12
    const multi=(rows&(rows-1))!==0
    if(multi)value+=18
    options.push({o,n,value,multi,front,fresh})
   }
   if(join&&!options.length&&!s.waitEntry){
    s.waitEntry=true
    record("wait-entry",{front:round(first.x+1)},true)
    hint("等第四波法老和骆驼进场，再炸坚果前的队伍")
   }
   // With two blasts left, prefer a split that leaves a single compact group.
   if(wave===8&&left<=300&&left>=150){
    for(const a of options){
     const rest=en.filter(e=>Math.abs(e.r-a.o.r)>1||Math.abs(e.x-.8*e.v-a.o.c)>1.73)
     if(!rest.length){a.value+=5000;continue}
     if(left<300)continue
     const span=Math.max(...rest.map(e=>e.r))-Math.min(...rest.map(e=>e.r))
     const width=Math.max(...rest.map(e=>e.x))-Math.min(...rest.map(e=>e.x))
     const rear=Math.min(...rest.map(e=>e.x))
     a.value-=Math.max(0,span-2)*500+Math.max(0,width-3.2)*130
     if(!food?.plantFoodNum)a.value-=Math.max(0,4.3-rear)*180
    }
   }
   if(!hard&&!s.noRefresh&&wave===8&&s.bombs===7&&!urgent)for(const a of options)if(a.o.r===3)a.value+=1000+(a.o.c===8&&first.x>6.38?500:0)
   let aim=options.sort((a,b)=>b.value-a.value).find(a=>legal("cherry_bomb",a.o))
   let wait=false,planned=false
   if(wave===8&&left===300&&!s.noRefresh&&!food?.plantFoodNum&&cd<=0&&first.x>3.05){
    // Search both orders and forecast which ranks can still be covered after one cooldown.
    let top=-Infinity
    for(const r of [1,3]){
     if(!en.some(e=>Math.abs(e.r-r)<=1))continue
     for(const o of open){
      if(o.r!==r)continue
      for(let delay=0;delay<=8;delay+=.4){
       const pos=e=>e.x-(delay+.8)*Math.max(.09,e.v)
       if(pos(first)<2.95)break
       const rest=en.filter(e=>Math.abs(e.r-r)>1||Math.abs(pos(e)-o.c)>1.72)
       if(!rest.length||rest.some(e=>e.r!==2&&Math.abs(e.r-r)<=1))continue
       const lo=Math.min(...rest.map(pos)),hi=Math.max(...rest.map(pos))
       if(lo<3.22)continue
       const score=200-120*Math.max(0,hi-lo-3.25)+8*lo-rest.length-delay-55*Math.max(0,4.12-lo)
       if(score>top&&legal('cherry_bomb',o)){
        top=score;wait=delay>.15;planned=true
        aim={o,n:en.length-rest.length,multi:true,front:true}
       }
      }
     }
    }
   }
   if(!planned&&left===300&&wave===8&&cd<=0&&first.x>3.38&&!s.noRefresh&&!food?.plantFoodNum){planned=true;wait=true}
   if(aim){
    // Leave room behind the front ranks for the final two blasts.
    const limit=wave===8&&s.bombs===7?6.55:wave===8&&s.bombs===8?5.48:6.2
    const grouped=aim.multi&&aim.n>=5&&first.x<limit
    const nearEdge=wave===7&&s.bombs===6&&first.x>4.85&&aim.o.c===6&&
     en.some(e=>Math.abs(e.r-aim.o.r)<=1&&e.x>7.83&&e.x<8.16&&e.v>.08)
    const edgeTail=wave===6&&s.bombs===3&&aim.o.c===6&&first.x>4.65&&
     en.some(e=>e.r===(aim.o.r===1?0:4)&&e.x>7.81&&e.x<8.25)
    const hold=!s.noRefresh&&(edgeTail||nearEdge||wave===4&&s.bombs===2&&g.NextWaveZombieHealthPercentage<.706&&en.some(e=>(e.ph&&e.x>7.5||e.r%2===1&&e.x>8.78&&e.x<9.24))||s.bombs===3&&wave<6||s.bombs===5&&cd>0||s.bombs===7&&wave<8)
    const align=!s.noRefresh&&wave===8&&left===150&&aim.n<en.length&&first.x>.12
    const fire=hard&&s.bombs===4&&wave<=6&&aim.n<9&&first.x>4.25?false:hard&&s.bombs===2?first.x<5.8:
     hard&&s.bombs>=3?!align&&(urgent||first.x<(s.bombs<=4?(variant===1?5.5:6):5.5)||wave===8&&aim.n===en.length):
     planned?!wait:!align&&(urgent||!hold&&(first.x<1.8||wave>=4&&grouped&&(s.bombs<5||wave>=7)||wave>=8&&aim.n===en.length))
    if(run&&(fire&&ready("cherry_bomb")||run.time-(run.aim??-2)>=1)){
     run.aim=run.time
     record("aim",{r:aim.o.r+1,c:aim.o.c+1,n:aim.n,fresh:aim.fresh,front:round(first.x+1),cd:round(cd),decision:fire?"fire":align?"tail":wait?"split":hold?"hold":"group",urgent})
    }
    if(!fire&&s.t>s.blast+2&&(cd<=0||s.bombs===5&&cd>0)&&(hold||align||wait)&&s.hinted!==s.bombs){
     s.hinted=s.bombs
     hint(s.bombs===5&&cd>0?"等樱桃自然冷却，保留叶绿素":align?"最后一颗樱桃：等队尾进入范围":wait?"还剩两颗樱桃：等上下两组靠拢":nearEdge||edgeTail?"等下一节骆驼进入范围":"第"+wave+"波  暂缓爆破，保留樱桃等下一批")
    }
    if(fire&&wave===8&&left===150&&aim.n<en.length){
     const covers=o=>en.every(e=>Math.abs(e.r-o.r)<=1&&reaches(e,o.c,.65*e.v)&&reaches(e,o.c,.95*Math.max(.12,e.v)))
     const clear=open.find(o=>covers(o)&&legal("cherry_bomb",o))
     if(clear)aim={o:clear,n:en.length,front:true,multi:true}
    }
    if(fire&&blast(aim.o))return
    const need=hard&&s.bombs>=2?(wave===8?first.x<2||aim.n===en.length:
     s.bombs===2||first.x<(s.bombs===4?6:2)):wave===8&&left<=300&&aim.n===en.length||first.x<2.1||wave>=4&&aim.n>=5&&first.x<limit&&cd>(wave===8?5:16)
    if(fire&&need&&(aim.front||!urgent)&&cd>4&&food?.plantFoodNum>0&&s.t>=s.pf&&!s.noRefresh&&upper?.clearCool&&cards[ci].ca.affordable!==false){
     upper.clearCool({getButton:()=>1})
     record("refresh",{before:round(cd),after:round(upper.CD),food:food?.plantFoodNum},true)
     if(upper.CD<=0){s.pf=s.t+.8;blast(aim.o);return}
     s.noRefresh=true
    }
   }
  }
  const freeze=(!hard||left<150)&&first&&food?.plantFoodNum>0&&s.t>=s.pf&&s.t>=s.blast&&
   (critical||wave>=4&&cd>5&&first.x<4.8&&push.length>=3&&(s.noRefresh||!upper?.clearCool))
  if(freeze&&reserve.length){
   reserve[0].cell.plantfood();record("freeze",{r:reserve[0].r+1,c:reserve[0].c+1,food:food?.plantFoodNum},true);s.pf=s.t+10;return
  }
  // The planned wall budget must never veto an emergency block.
  if(wave>=4&&left>=200&&s.t>=s.blast&&cd>3&&!food?.plantFoodNum&&!ready("iceburg")&&ready("wallnut")){
   const threatened=en.filter((e,i)=>e.x<(hard?4.8:3.6)&&e.x>.05&&e.v>.03&&en.find(q=>q.r===e.r)===e&&
    (e.x+.1)/Math.max(e.v,e.ph ? .185 : .12)<cd+2&&
    !plants.some(p=>p.r===e.r&&p.type==="wallnut"&&p.c<=e.x+.1))
   for(const e of threatened){
    const stop=best(open,o=>o.r===e.r&&o.c<=e.x+.05&&e.x-o.c<2.5?1+o.c:0)
    if(plant("wallnut",stop)){
     record("rescue",{row:e.r+1,col:stop.c+1,cd:round(cd),front:round(e.x+1)},true)
     hint("樱桃冷却，坚果补防第"+(e.r+1)+"路")
     return
    }
   }
   if(ready("gravebuster"))for(const e of threatened){
    const clear=best(graves,o=>o.r===e.r&&o.c<=e.x-.6?1+o.c:0)
    if(plant("gravebuster",clear))return
   }
  }
  if(hard&&wave>=5&&s.nuts<8&&ready("wallnut")&&left>=200){
   for(const r of [2,4,0,3,1]){
    const e=en.find(e=>e.r===r)
    if(!e||e.x<2||e.x>7||plants.some(p=>p.r===r&&p.type==='wallnut'))continue
    const tile=best(open,o=>o.r===r&&o.c<=e.x&&o.c<=5&&o.c>e.x-2?1+o.c:0)
    if(plant("wallnut",tile))return
   }
  }
  if(ready("gravebuster")){
   for(const [r,c] of digPlan){
    const o=at(r,c)
    if(graves.includes(o)&&plant("gravebuster",o))return
   }
   const grave=best(graves,o=>10-Math.abs(o.c-3)+(o.r%2?2:0))
   if(grave&&plant("gravebuster",grave))return
  }
  if(ready("iceburg")){
   if(freeze&&!reserve.length){
    const safe=best(open,o=>o.c<=2&&!en.some(e=>e.r===o.r&&Math.abs(e.x-o.c)<1)?5-o.c:0)
    if(plant("iceburg",safe))return
   }
   for(const [r,c] of icePlan){
    if(c===8&&(s.bombs||wave>1)||c===7&&wave>=4)continue
    if(!s.seenIce.has(r*10+c)&&slot("iceburg",r,c)){s.seenIce.add(r*10+c);return}
   }
   if(!s.noRefresh&&s.bombs===3&&wave===5&&first&&first.x<6.25){
    const edge=en.find(e=>(e.r===0||e.r===4)&&e.x<6.6)
    if(edge&&slot("iceburg",edge.r+1,7))return
   }
   if(!s.noRefresh&&wave===8&&left===150&&s.t>=s.blast&&first&&cd>7&&en.at(-1).x-first.x>2.4){
    const slow=best(open,o=>o.r===first.r&&o.c<first.x+.2&&o.c>first.x-1.4?o.c+1:0)
    if(first.v>.07&&plant('iceburg',slow))return
   }
   if(critical||wave>=4&&(hard||s.noRefresh||wave<8)&&first&&first.x<6&&cd>4){
    for(const e of en){
     if(e.v<.035||e.x>6)continue
     const block=best(open,o=>o.r===e.r&&o.c<=e.x+.2&&o.c>e.x-1.7?5+o.c:0)
     if(plant("iceburg",block))return
    }
   }
   if(wave>=3&&reserve.length<2){
    for(const r of [4,2,3,1,5])if(!occupied(r,2,"iceburg")&&slot("iceburg",r,2))return
   }
  }
  if(!s.noRefresh&&wave===1&&!s.flower&&ready("sunflower")&&left>=450&&plant("sunflower",best(open,o=>o.c<=1?5-o.c:0))){s.flower=true;return}
  if(ready("wallnut")&&left>=200&&s.nuts<(s.noRefresh?9:2)){
   if(s.wall<wallPlan.length&&wave<=5){
    for(let j=0;j<wallPlan.length;j++){
     const [r,c]=wallPlan[j],id="wall"+r
     if(s[id])continue
     if(!en.some(e=>e.r===r-1&&e.x<c-1)&&slot("wallnut",r,c)){s[id]=true;s.wall++;return}
    }
   }
   if(wave>=4&&cd>2&&left>=(wave>=7?200:500)){
    for(const e of en){
     if(en.find(q=>q.r===e.r)!==e||e.x>7||e.v<.04||plants.some(p=>p.type==="wallnut"&&p.r===e.r&&p.c<=e.x&&e.x-p.c<2))continue
     const stop=best(open,o=>o.r===e.r&&o.c>=0&&o.c<=e.x-.12&&e.x-o.c<2?10+o.c:0)
     if(plant("wallnut",stop))return
    }
   }
  }
 }
}

