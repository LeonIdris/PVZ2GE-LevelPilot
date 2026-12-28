const matches = a => {
 const l = a?.levelDefinition
 return +l?.LevelNumber === 5 && l.Name === '[EPIC_PLANT_LEVEL_NAME]' &&
  l.PlantToIntroduce === 'glaciershroom' && l.StageModule === 'RTID(EgyptStage@LevelModules)'
}
const mushroom = q => !q.dead && /^(?:RTID\()?glaciershroom(?:@[^)]+\))?$/i.test(q.Plant_Type)
const has = (scheduler,re) => scheduler.leftTime !== 0 && scheduler.Events?.some(name=>re.test(name))
const batch = v => has(v,/^RTID\(Event[012]Prop@CurrentLevel\)$/)
const repeat = v => has(v,/^RTID\(StormEvent@CurrentLevel\)$/)
const stormWaves = [1,2,3,5,7,9,10,12,13,14,15]

export function setup(ctx) {
 let live=true, board, state
 ctx.events.onDispose(()=>{live=false;state=board=null})
 function after(className,methodName,fn){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg,args,callNext}){
   const result=callNext()
   if(live)try{fn(thisArg,args?.[0],result)}catch(e){
    if(!state?.warned)console.warn('[IceShroom5]',methodName,String(e))
    if(state)state.warned=true
   }
   return result
  }})
 }
 after('Square','update',v=>{board=v.inLawnLnCs})
 function session(a){
  if(!matches(a)||!a.gameStarted||a.gameOver||a.gameLost||a.gameWon||!board?.[4]?.[8]){
   state=null
   return
  }
  const t=a.gamedTime
  if(!Number.isFinite(t))return
  if(!state||state.a!==a||state.board!==board||t<state.time){
   state={a,board,time:t,windup:.9,hit:-Infinity,seen:new WeakSet(),casts:[],due:-Infinity,used:new WeakMap()}
  }
  state.time=t
  return state
 }
 // Measure from activation to the Freeze event, in game time, including at 2x.
 after('GlacierShroomPlant','animationListener',(q,event)=>{
  const s=state
  if(event?.name!=='Freeze'||!s||s.board!==board||!matches(s.a))return
  const t=s.a.gamedTime
  const cast=s.casts.find(v=>v.q===q)
  if(cast&&t-cast.start>.45&&t-cast.start<1.45)s.windup=t-cast.start
  s.casts=s.casts.filter(v=>v.q!==q)
  s.hit=t
 })
 // Keep the original completion signal for late batches and delayed asset loads.
 after('levelController','readWave_SpawnZombiesJitteredWaveAction',(a,action,result)=>{
  if(!action?.Zombies?.some(z=>(z.Style??action.Style)==='sandstorm'))return
  const s=session(a)
  if(!s)return
  const finish=()=>{
   if(!live||s!==state||board!==s.board)return
   s.finished=a.gamedTime
  }
  if(result?.then)result.then(finish,()=>{})
  else finish()
 })
 after('levelController','update',a=>{
  const s=session(a)
  if(!s)return
  const ui=board[0][0].UIInGame
  if(!ui||a.paused||ui.paused||ui.exitNextTick||ui.restartNextTick)return
  const t=s.time
  const schedules=a.levelSchedulers||[]
  for(const v of schedules)if(batch(v)&&!s.seen.has(v)){
   s.seen.add(v)
   s.due=t+Math.max(0,v.CD)
  }
  const awake=[]
  let recovery=Infinity,threat=false,travelling=false
  for(const row of board){
   for(const z of row[0].inLane.zombiePool()){
    if(z.dead||z.hypnotized||z.displayed)continue
    if(z.sandStormTween)travelling=true
    if(!z.flying&&!z.invincible&&!z.objdataOwn?.ChillInsteadOfFreeze)threat=true
   }
   for(const tile of row)for(const q of tile.getAllPlants(false)){
    if(!mushroom(q)||q.sheepend||q.fooding||q.switching)continue
    if(q.sleeping>0)recovery=Math.min(recovery,q.sleeping)
    else if(q.Attackable?.()&&!(s.used.get(q)>t))awake.push(q)
   }
  }
  // If the animation callback is skipped, retain the expected impact as a fallback.
  for(const v of s.casts)if(t>=v.impact+.18)s.hit=Math.max(s.hit,v.impact)
  s.casts=s.casts.filter(v=>t<v.impact+.18)
  const justSpawned=t-s.finished<.3&&s.hit<s.finished
  const forecast=s.due>s.hit&&s.due>=t-.45
  const storm=travelling||justSpawned||forecast
  if(!awake.length)return
  if(storm){
   // A normal cast started too early may miss the newly arriving barrels.
   const needAt=forecast?s.due+.04:t
   if(s.casts.some(v=>v.impact>=needAt||v.storm&&t<v.impact+.14))return
   if(forecast&&!travelling&&!justSpawned&&t+s.windup<needAt)return
  }else{
   if(!threat||s.casts.length||t+s.windup<s.hit+4.82)return
   // Earliest next warning: the next wave's damage gate, or a 7s repeat.
   const wave=a.currentWave||0
   const next=stormWaves.find(n=>n>wave)
   let soon=next==null?Infinity:Math.max(0,a.WaveZombieDamageCountdown||0)+4*(next-wave-1)
   for(const v of schedules)if(repeat(v))soon=Math.min(soon,Math.max(0,v.CD))
   if(awake.length===1&&recovery+.12>=soon&&Number.isFinite(soon))return
  }
  for(const q of awake){
   if(!q.specialPlantOnMouseDown())continue
   s.used.set(q,t+2)
   s.casts.push({q,start:t,impact:t+s.windup,storm})
   break
  }
 })
}
