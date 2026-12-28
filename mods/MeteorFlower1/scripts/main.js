const flower = 'meteorflower'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===1 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===flower &&
    l.StageModule==="RTID(DinoTutorialStage@LevelModules)" ? n : 0
}
function pilot(ctx,report) {
 let live=true, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){report('error',[className,String(e).slice(0,120)])}
   return result
  }})
 }
 watch('Square',a=>board=a.inLawnLnCs)
 watch('SunCount',a=>sun=+a.CurrentValue)
 watch('PlantFoodCount',a=>food=a)
 watch('NPC_Controller',a=>npc=a,'onLoad')
 for(const name of ['plantFood','sun'])watch(name,d=>{
  if(s?.a.gameStarted&&!s.done&&!s.a.paused&&!d.ui?.paused&&d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&
     (name==='plantFood'?!food?.full?.():!d.redSun)&&d.collectable())d.collect()
 },'specialDroppingUpdate')
 // Follow the normal reward animation and let the map apply the unlock.
 watch('levelPrize',d=>{
  if(!s?.a.gameWon||!s.done||s.a.paused||d.collected||!d.node?.activeInHierarchy)return
  if(!s.prizeAt)s.prizeAt=Date.now()+1700
  if(Date.now()<s.prizeAt)return
  d.collected=true
  d.collect()
  d.playCollectSounds()
  d.stopLeap()
  report('reward',[s.n])
 },'characterUpdate')
 watch('levelController',a=>{
  const n=match(a.levelDefinition)
  if(!n){s=null;return}
  const now=Date.now()
  if(!s||s.a!==a||s.board!==board||s.n!==n)s={a,n,board,at:0,dialog:0,ready:0,speed:0,boost:0,until:{},next:0}
  if(now<s.at)return
  s.at=now+65
  const ui=board?.[0]?.[0]?.UIInGame
  if(a.gameLost||a.gameWon||a.gameOver){
   if(!s.done)report(a.gameWon?'won':a.gameLost?'lost':'over',[a.currentWave,a.gamedTime])
   s.done=true
   if(a.gameWon&&a.isOutroNarrating&&!a.paused&&npc?.CurrentFlow?.length&&now>s.dialog){
    s.dialog=now+1000
    npc.RunFlow()
   }
   return
  }
  if(a.paused||ui?.paused)return
  if(a.isIntroNarrating&&npc?.CurrentFlow?.length&&now>s.dialog){
   s.dialog=now+1000
   npc.RunFlow()
  }
  if(!a.gameStarted){
   const tips=a.levelObjectiveShower
   if(tips?.node?.active&&!tips.faded&&!tips.playingTween)tips.continue?.()

   return
  }
  if(!ui||!board?.[4]?.[8]||ui.indexLocked||ui.exitNextTick||ui.restartNextTick)return
  if(now>s.speed&&ui.gameStarted&&ui.s2xButton?.node?.activeInHierarchy&&ui.normal2x&&ui.s2xButton.normalSprite===ui.normal2x){
   s.speed=now+1600
   ui.speedUp(false)
   report('fast',a.difficulty)
  }
  const cell=p=>board[Math.floor(p/10)-1]?.[p%10-1]
  function open(p,k){
   const o=cell(p)
   if(!o||o.occupied||o.plantSpawning||o.tombstone||o.sheep)return false
   const existing=o.getAllPlants()
   // The game checks replanting separately from planting in a vacant cell.
   if(existing.length)return k==='chardguard'&&existing.some(q=>
    type(q.Plant_Type)===k&&q.leftBounceTime===0&&o.replantable?.(q.ID)===q)
   return o.putPlantTypeAvailable(true,k,true,false)
  }
  if(s.pending){
   const {p,cf,i,k}=s.pending
   s.pending=null
   if(ui.index===i&&ui.currentCF===cf){
    try{
     if(open(p,k)){cell(p).PlaceUIPlant();report('put',[k,p,ui.index])}
    }finally{if(ui.index===i&&ui.currentCF===cf)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
  const cards=ui.cards?.CFs||[], plants=[], zombies=[], ready={}
  cards.forEach((cf,i)=>{if(cf?.ca?.getSelectable())ready[type(cf.Type)]={cf,i}})
  const x0=cell(11).node.worldPosition.x, dx=cell(12).node.worldPosition.x-x0
  for(let r=1;r<=5;r++){
   for(let c=1;c<=9;c++){
    const p=10*r+c
    for(const q of cell(p).getAllPlants(false))plants.push({r,c,p,k:type(q.Plant_Type),q})
   }
   for(const z of cell(10*r+1).inLane.zombiePool()){
    if(z.dead||z.hypnotized||z.displayed)continue
    const x=1+(z.worldPositionX-x0)/dx,k=type(z.Zombie_Type)
    if(x<-.5||x>12)continue
    const hp=z.totalHealth?.()??z.health??300
    const giant=/gargantuar/.test(k), danger=giant||/wizard|torch|bull|hunter|king|bully/.test(k)
    zombies.push({r,x,k,hp,giant,danger,score:(danger?3:1)+(giant?2:0)+Math.max(0,6-x)*1.55})
   }
  }
  zombies.sort((a,b)=>b.score-a.score)
  const pf=food?.plantFoodNum||0

  function use(k,ps){
   if(!ready[k])return false
   for(const p of ps){
    if(s.until[p]>now||!open(p,k))continue
    const {cf,i}=ready[k]
    s.until[p]=now+450
    ui.tryChangingIndex(i)
    if(ui.index!==i)continue
    s.pending={p,k,i,cf}
    return true
   }
   return false
  }
  function feed(k){
   if(!pf||now<s.boost)return false
   // Prefer plants that have just finished a volley or are still growing.
   const rank=q=>k===flower?Math.min(7,q.resting||0):2-(q.growthStage||0)
   const target=plants.filter(({p,q,k:t})=>t===k&&q.foodable&&!q.fooding&&!q.sheepend&&cell(p).foodable?.()&&cell(p).getAllPlants(false).length===1)
    .sort((a,b)=>rank(b.q)-rank(a.q))[0]
   if(!target)return false
   s.boost=now+2450
   cell(target.p).plantfood()
   report('boost',[k,target.p,pf])
   return true
  }
  play(n,plants,zombies,use,feed,sun,pf,a.currentWave)
 })
}
function play(n,plants,zombies,use,feed,sun,pf,wave){
 const count=k=>plants.filter(v=>v.k===k).length
 const producers=count('sunshroom'),flowers=count(flower)
 const top=zombies[0], size=zombies.length
 const front=(z,limit=8)=>{
  const c=Math.min(limit,Math.max(1,Math.floor(z.x-.35)))
  return [c,c+1,c-1].filter(i=>i>0&&i<=limit).map(i=>z.r*10+i)
 }
 const blocked=z=>plants.some(v=>v.r===z.r&&v.c<=z.x+.4&&v.c>=z.x-2.4&&/nut|chardguard|stunion|chilibean/.test(v.k))
 if(n===1){
  // The outside rows have a mower. Keep the two exposed flowers covered first.
  const guards=plants.filter(v=>v.k==='chardguard'&&v.q.leftBounceTime>0)
  const priority=zombies.filter(z=>z.r>=2&&z.r<=4&&z.x>=.5).sort((a,b)=>
    (a.x-(a.r===3?1:3))-(b.x-(b.r===3?1:3)))
  const hit=priority[0]
  const danger=hit&&hit.x<(hit.r===3?3.6:5.1)
  const torch=priority.find(z=>z.k.includes('torch')&&z.x<8.2)
  if(torch&&use('stunion',front(torch,7)))return
  if(top&&(pf>=5||wave>=12&&size>=2||danger&&pf>=2||torch&&torch.x<6.5||wave>=10&&pf>=3)&&feed(flower))return
  for(const z of priority){
   const line=z.r===3?2:4
   if(z.x>8.6)continue
   const row=z.r*10
   const covered=guards.some(t=>t.r===z.r&&t.c<=z.x+.5&&t.c>=line)
   const points=[line,line+1,line+2].filter(c=>c<=z.x+.65).map(c=>row+c)
   if(!covered&&use('chardguard',points))return
   if(z.x<line+1.4&&!covered&&use('stunion',front(z,7)))return
   if(z.x<line+2.3&&!covered&&(use('wallnut',points)||use('sunshroom',points)))return
  }
  if(producers<6&&(sun>=100||producers<3||!top||top.x>7)&&use('sunshroom',[21,41,22,42,11,51,12,52]))return
  if(sun>=100){
   for(const p of [24,44,33,25,45,34]){
    if(!guards.some(t=>t.p===p)&&use('chardguard',[p]))return
   }
  }
  for(const z of priority){
   if(z.x>8.5)continue
   const points=front(z,7).filter(p=>p%10>=(z.r===3?4:6))
   if(!blocked(z)&&(use('wallnut',points)||use('sunshroom',points)))return
  }
  if(sun>=125&&use('wallnut',[26,46,35,27,47]))return
  if(top&&sun>=100&&wave<9){
   for(const z of zombies){
    if(z.x<5.5&&!blocked(z)&&use('sunshroom',front(z,7)))return
   }
  }
  return
 }
}
export function setup(ctx){pilot(ctx,()=>{})}
