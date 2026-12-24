// Beach 41, BV1ZusnzPEi1 p9. Zero-based coordinates.
const key=v=>String(v??"").toLowerCase().replace(/^rtid\(([^@)]+)@planttypes\)$/,"$1")
const layout=[[1,0],[1,1],[2,0],[2,1],[3,0],[3,1],[0,0],[0,1],[4,0],[4,1]]
const order=[2,4,0,1,3]
const liveGame=g=>g?.gameStarted&&!g.paused&&!g.gameWon&&!g.gameLost&&!g.gameOver&&
 +g.levelDefinition?.LevelNumber===41&&g.levelDefinition.Name==="[BEACH_LEVEL_NAME]"&&
 g.levelDefinition.StageModule==="RTID(BeachStage@LevelModules)"
export function setup(ctx){
 let live=true,board,game,meter,food,state,errors=0
 ctx.events.onDispose(()=>{live=false;board=game=meter=food=state=null})
 function after(className,fn,methodName="update"){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:g,args,callNext}){
   const value=callNext()
   if(live)try{fn(g,args?.[0])}catch(e){if(errors++<4)console.error("[Beach41]",e)}
   return value
  }})
 }
 after("Square",g=>board=g.inLawnLnCs)
 after("SunCount",g=>meter=g)
 after("PlantFoodCount",g=>food=g)
 for(const name of ["sun","plantFood"])after(name,d=>{
   if(liveGame(game)&&!board?.[0]?.[0]?.UIInGame?.paused&&d.ui&&d.node?.activeInHierarchy&&
      !d.collected&&!d.fadingAway&&(name==="sun"?d.mode==="Normal":!food?.full?.())&&d.collectable())d.collect()
 },"specialDroppingUpdate")
 after("levelController",tick)
 function tick(g,dt){
  game=g
  if(!liveGame(g)){if(!g.paused)state=null;return}
  if(!board?.[4]?.[8])return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||ui.indexLocked||ui.index!==-1||!ui.cards?.CFs)return
  if(state?.g!==g||state.board!==board)state={g,board,t:0,next:0,motion:new WeakMap(),shots:new WeakMap(),last:[0,0,0,0,0],gold:0}
  const s=state
  s.t+=Math.min(dt||1/60,.15)
  if(s.t<s.next)return
  s.next=s.t+.065
  const cards=ui.cards.CFs, wave=+g.currentWave||0
  const sun=()=>Number(meter?.Value??meter?.CurrentValue??(cards.find(k=>key(k?.Type)==="moonflower")?.ca?.affordable?50:0))
  const guns=[],flowers=[],occupied=[],targets=[],seen=new Set()
  const origin=board[0][0].node.worldPosition.x, pitch=board[0][1].node.worldPosition.x-origin
  let tiles=0
  function add(z,r){
   if(!z||z.dead||z.displayed||z.hypnotized||seen.has(z)||!(r>=0&&r<5))return
   const x=Number.isFinite(z.worldPositionX)&&pitch?(z.worldPositionX-origin)/pitch:z.inLnC?.cIndex
   if(!(x>=1.8&&x<=8.8))return
   seen.add(z)
   
   const fast=/veteran/i.test(z.Zombie_Type||"")||z.objdataOwn?.isVeteran||z.bdHealth>700
   const swimming=z.surfing??(x>2.5)
   const speed=swimming?(fast?1.05:.555):(fast ? .15 : .185)
   const prev=s.motion.get(z)
   let v=speed
   if(prev&&prev.r===r&&prev.x>=x&&s.t>prev.t){
    const sampled=(prev.x-x)/(s.t-prev.t)
    v=Math.max(v,Math.min(2.4,prev.v*.55+sampled*.45))
   }
   s.motion.set(z,{r,x,v,t:s.t})
   // Front edge of the footprint reaches the flowers before the centre.
   targets.push({r,z,x,fast,eta:(x-2.78)/v})
  }
  for(let r=0;r<5;r++){
   for(const z of board[r][0].inLane?.zombiePool?.()||[])add(z,r)
   for(let c=0;c<3;c++){
    const cell=board[r][c]
    if(cell.GoldTile)tiles++
    for(const p of cell.getAllPlants()){
     if(p.dead)continue
     const type=key(p.Plant_Type)
     if(type==="magnifyinggrass")guns[r]={p,cell,r,c}
     else if(type==="moonflower")flowers.push({p,cell,r,c})
     else continue
     if(!cell.GoldTile)occupied.push({p,cell,r,c})
    }
   }
  }
  for(const z of g._ZombiesInThisWave||[])add(z,z.inLnC?.lIndex??z.lIndex)
  targets.sort((a,b)=>a.eta-b.eta)
  function plant(type,cell){
   const i=cards.findIndex(k=>key(k?.Type||k?.PF?.CODENAME)===type)
   if(i<0||!cards[i].ca?.getSelectable()||cell.plantSpawning||
     !cell.putPlantTypeAvailable(true,cards[i].Type||type,true,false))return false
   ui.tryChangingIndex(i)
   if(ui.index!==i)return false
   try{
    if(key(ui.currentCF?.Type)!==type)return false
    cell.PlaceUIPlant()
    return ui.index===-1||cell.plantSpawning
   }finally{if(ui.index===i)ui.tryChangingIndex(-1)}
  }

  // A straight shot hits the first obstacle in its row. A carried board is
  // distinct from a planted surfboard. Track outstanding hits by object.
  const lines=Array.from({length:5},()=>[])
  for(const e of targets)lines[e.r].push(e)
  for(let r=0;r<5;r++){
   for(let c=3;c<9;c++){
    const z=board[r][c]?.tombstone
    if(z&&!z.dead&&z.health!==0)lines[r].push({r,z,x:c,wall:true})
   }
   lines[r].sort((a,b)=>a.x-b.x)
  }
  function needs(e){
   const hp=Number(e.z.health)||(e.wall?700:350)
   let q=s.shots.get(e.z)
   if(!q||q.r!==e.r||e.x>q.x+1)q={r:e.r,x:e.x,hp,times:[]}
   if(hp<q.hp)q.times.splice(0,Math.ceil((q.hp-hp)/550))
   q.hp=hp;q.x=e.x
   if(q.times.some(t=>t<=s.t)&&!e.wall)s.slow=true
   q.times=q.times.filter(t=>t>s.t)
   s.shots.set(e.z,q)
   return Math.max(0,Math.ceil(hp/550)-q.times.length)
  }
  const threats=lines.map((line,r)=>{
   const enemies=line.filter(e=>!e.wall)
   const eta=enemies.reduce((m,e)=>Math.min(m,e.eta),Infinity)
   const blocked=line[0]?.wall&&enemies.length>0
   return {line,r,eta:eta-(blocked ? .85 : 0),enemies}
  }).sort((a,b)=>a.eta-b.eta)

  // Only members of the current wave count. Shots already in flight also
  // commit health, even before the engine registers the hit.
  const current=new Set(g._ZombiesInThisWave||[])
  const belongs=e=>!e.wall&&(current.has(e.z)||e.z.spawnedWave===wave)
  const ratio=g.MustKillAllThisWave?0:Number(g.NextWaveZombieHealthPercentage)
  const cutoff=Number(g.WaveToughness)*ratio
  let left=Number(g.WaveLeftHealth)
  for(const e of targets)if(belongs(e)&&!needs(e))left-=Number(e.z.health)||350

  // Schedule backwards from each arrival. Only earlier impacts in that
  // lane consume firing slots. Other lanes can fire in the same tick.
  const canPace=wave>0&&wave<18&&Number.isFinite(cutoff)&&g.NextWaveCountdown>0
  const reserveTime=Math.max(.08,Math.min(.2,(dt||.016)*1.3))
  for(const lane of threats){
   let slots=0
   lane.latest=Infinity

   for(const o of lane.line){
    const count=needs(o)
    if(!o.wall&&count){
     const margin=(s.slow ? 1.19 : .83)+reserveTime+(o.fast ? .06 : 0)
     lane.latest=Math.min(lane.latest,o.eta-margin-.41*(slots+count-1))
    }

    slots+=count
   }
  }
  threats.sort((a,b)=>a.latest-b.latest||a.eta-b.eta)
  const missing=threats.find(l=>l.enemies.length&&!guns[l.r])
  for(const {line,r,enemies,latest} of threats){
   const p=guns[r]?.p
   if(!line.length||!p||p.fooding||p.shooting||p.shootCD>0||s.last[r]>s.t||sun()<50)continue
   if(!enemies.length&&sun()<150)continue
   const e=line.find(o=>needs(o)>0)
   if(!e||e.x>8.55)continue
   const hp=Number(e.z.health)||350
   if(canPace&&belongs(e)&&left>cutoff){
    // The threshold-crossing shot goes last. Keep the other shots close
    // to their own deadlines too, as fast swimmers can overtake.
    const trigger=left-Math.min(hp,550)<=cutoff
    if(latest>(trigger?0:.12))continue
   }
   if(p.specialPlantOnMouseDown()){
    if(belongs(e))left-=Math.min(hp,550)
    s.last[r]=s.t+.325
    s.shots.get(e.z).times.push(s.t+(s.slow ? .42 : .28)+(s.slow ? .12 : .097)*Math.max(0,e.x-2))
   }
  }
  if(missing&&plant("magnifyinggrass",board[missing.r][2]))return
  const cash=sun()
  if(cash<50)return
  const demand=threats.reduce((v,l)=>v+(l.enemies.length?l.line.reduce((n,e)=>n+needs(e),0):0),0)
  const reserve=50*Math.max(Math.min(8,demand),wave>=10?2:0)
  const rows=order.filter(r=>!guns[r])
  const moon=()=>{
   for(const [r,c] of layout){
    if(flowers.some(a=>a.r===r&&a.c===c))continue
    if(plant("moonflower",board[r][c]))return true
   }
   return false
  }
  function leaf(){
   if(s.t<s.gold)return false
   for(const a of occupied)if(plant("goldleaf",a.cell)){s.gold=s.t+1;return true}
   return false
  }
  // First gold tile refunds 50. Prepare rows 3,5,1 for waves 1,2,4.
  if(!tiles&&!targets.length&&leaf())return
  if(!flowers.length&&moon())return
  const goal=wave>=6?5:wave>=5?4:wave>=3?3:wave>=1?2:1
  if(flowers.length<4&&cash>=reserve+50&&(!rows.length||rows[0]!==2||s.t<5)&&moon())return
  if(wave>0&&rows.length&&5-rows.length<goal&&cash>=50+reserve&&plant("magnifyinggrass",board[rows[0]][2]))return
  if(cash>=reserve+50&&flowers.length<10&&moon())return
  if(rows.length&&flowers.length>=4&&cash>=reserve+200&&plant("magnifyinggrass",board[rows[0]][2]))return
  const cost=50+25*tiles
  if(tiles<5&&wave<9&&cash>=cost+reserve+(tiles>=4?150:50))leaf()
 }
}







