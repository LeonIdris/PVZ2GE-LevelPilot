// Sky 32. Board coordinates start at zero. The ship ends after column 2.
const key=v=>String(v??"").trim().toLowerCase().replace(/^rtid\(([^@)]+)@planttypes\)$/,"$1")
const cardType=k=>key(k?.Type||k?.ca?.Type||k?.PF?.CODENAME)
const types=["asparagus","peacommando","anthurium","skyshooter","pineapple","loquat","moonbean"]
const active=g=>g?.gameStarted&&!g.paused&&!g.gameOver&&!g.gameWon&&!g.gameLost&&
 +g.levelDefinition?.LevelNumber===32&&g.levelDefinition.Name==="[SKYCITY_LEVEL_NAME]"&&
 g.levelDefinition.StageModule==="RTID(SkyStage@LevelModules)"
export function setup(ctx){
 let live=true,board,belt,state,food,errors=0
 ctx.events.onDispose(()=>{live=false;board=belt=food=state=null})
 function after(className,fn,methodName="update"){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:g,args,callNext}){
   const result=callNext()
   if(live)try{fn(g,args?.[0])}catch(e){if(errors++<4)console.error("[Sky32]",e)}
   return result
  }})
 }
 after("Square",g=>board=g.inLawnLnCs)
 after("Conveyor",g=>belt=g)
 after("levelController",tick)
 after("PlantFoodCount",g=>food=g)
 after("plantFood",d=>{
  if(state&&active(state.g)&&state.board===board&&!board[0][0].UIInGame?.paused&&
    d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&!food?.full?.()&&d.collectable())d.collect()
 },"specialDroppingUpdate")
 // An airborne sun bomb is only useful while an enemy is still within range.
 // Let it turn into sun if friendly plants are in the blast area.
 after("sunbomb",d=>{
  const s=state
  if(!s||!active(s.g)||s.board!==board||d.collected||d.fadingAway||!d.node?.activeInHierarchy||
     !d.sunbombProps||!(d.height>0)||d.bodyLinearVelocity>=0||!d.rayPsd)return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||ui.indexLocked||ui.index!==-1)return
  const r=board.findIndex(row=>row[0].inLane===d.inLane)
  if(r<0)return
  const row=board[r],pitch=row[1].node.worldPosition.x-row[0].node.worldPosition.x
  const x=(d.worldPositionX-row[0].node.worldPosition.x)/pitch
  if(!Number.isFinite(x)||x<1.5||x>5.5)return
  if(row.some((cell,c)=>Math.abs(c-x)<1.1&&cell.getAllPlants().some(p=>!p.dead)))return
  if(!(d.inLane.zombiePool?.()||[]).some(z=>z&&!z.dead&&!z.hypnotized&&!z.displayed&&Math.abs((z.worldPositionX-d.worldPositionX)/pitch)<.8))return
  d.explode()
  d.collected=true
 },"specialDroppingUpdate")
 function tick(g,dt){
  if(!active(g)){if(!g.paused)state=null;return}
  if(!board?.[4]?.[8]||!belt||belt.node?.activeInHierarchy===false)return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||ui.indexLocked)return
  if(state?.g!==g||state.board!==board||state.belt!==belt)
   state={g,board,belt,t:0,next:0,pending:null,blocked:new WeakMap(),vortex:0,boost:0}
  const s=state
  s.t+=Math.min(dt||1/60,.15)
  if(s.t<s.next)return
  s.next=s.t+.1
  const cards=belt.getCards().filter(Boolean)
  function legal(cell,card){
   return cell&&!cell.occupied&&!cell.plantSpawning&&!(s.blocked.get(cell)>s.t)&&
    cell.putPlantTypeAvailable(true,card.Type||card.ca?.Type||cardType(card),true,false)
  }
  if(s.pending){
   const {cell,card,type}=s.pending
   s.pending=null
   if(ui.index===8&&ui.currentFreeCF===card&&cardType(ui.currentCF)===type){
    try{
     if(cards.includes(card)&&legal(cell,card)){
      cell.PlaceUIPlant()
      if(type==="loquat"&&ui.index===-1)s.vortex=s.t+3.4
     }
    }finally{
     if(ui.index===8&&ui.currentFreeCF===card){s.blocked.set(cell,s.t+1.5);ui.tryChangingIndex(-1)}
    }
    return
   }
  }
  if(ui.index!==-1||(!cards.length&&!(food?.plantFoodNum>0)))return
  const x0=board[0][0].node.worldPosition.x,dx=board[0][1].node.worldPosition.x-x0
  const seen=new Set(),en=[],plants=[],spots=[]
  const lanes=Array.from({length:5},()=>({risk:0,fire:0,shield:0,nearest:10,shots:0}))
  let boss,aim
  function add(z,r){
   if(!z||seen.has(z)||z.dead||z.hypnotized||z.displayed||!lanes[r])return
   seen.add(z)
   const type=String(z.Zombie_Type||"").toLowerCase()
   const x=dx&&Number.isFinite(z.worldPositionX)?(z.worldPositionX-x0)/dx:z.inLnC?.cIndex
   if(/zomboss/.test(type)||z.shootTargetLnC!==undefined){
    boss={r,x,z}
    if(z.aiming||z.moveTween)aim=z.shootTargetLnC
    return
   }
   if(!(x>=-.5&&x<=10))return
   const weight=/gargantuar|arbiter|battery|maker|twin/.test(type)?2:1
   const risk=weight*(1+Math.max(0,7-x)*.8+(x<3.3?5:0))
   en.push({x,r,risk,z})
   lanes[r].risk+=risk;lanes[r].nearest=Math.min(lanes[r].nearest,x)
  }
  for(let r=0;r<5;r++){
   const lane=board[r][0].inLane
   for(const z of lane?.zombiePool?.()||[])add(z,r)
   for(const p of lane?.prjPool?.()||[])if(p?.linearVelocity?.x<0&&p.canbeJesterReversed)lanes[r].shots++
   for(let c=0;c<9;c++){
    const cell=board[r][c],occupants=cell.getAllPlants().filter(p=>p&&!p.dead)
    if(c<6&&!occupants.length)spots.push({r,c,cell})
    for(const p of occupants){
     const type=key(p.Plant_Type)
     plants.push({r,c,type,p,cell})
     if(type==="pineapple")lanes[r].shield++
     if(type==="skyshooter"||type==="anthurium")lanes[r].fire++
     if(type==="asparagus")for(let j=Math.max(0,r-1);j<=Math.min(4,r+1);j++)lanes[j].fire+=.55
    }
   }
  }
  for(const z of g._ZombiesInThisWave||[])add(z,z?.inLnC?.lIndex??z?.lIndex)
  if(boss)for(let r=0;r<5;r++)if(Math.abs(r-boss.r)<=1)lanes[r].risk+=boss.z.shipped?4:2
  if(food?.plantFoodNum>0&&s.t>=s.boost){
   const full=food.full?.()||food.plantFoodNum>=3
   const urgent=en.filter(e=>e.x<3.6)
   const target=boss?.z
   const exposed=target&&!target.invincible&&!target.exploded&&!target.moveTween&&
      !(target.bodyRecHiddenCD>0)&&target.damagable!==false&&boss.x<=9.5
   let best=0,pick
   for(const a of plants){
    const {r,c,p,cell,type}=a
    if(!p.foodable||p.fooding||p.sheepend||cell===aim||cell.octopus||cell.iceblock)continue
    const close=urgent.filter(e=>Math.abs(e.r-r)<=1&&e.x>=c-.45).length
    const same=urgent.filter(e=>e.r===r&&e.x>=c-.45).length
    const aligned=exposed&&boss.x>c&&r===boss.r
    let value=0
    if(type==="skyshooter"){
     if(same)value=140+10*same
     else if(aligned&&!target.rushing)value=100+(target.shipped?10:0)-c
    }else if(type==="asparagus"){
     if(close)value=150+close*15-c
     else if(exposed&&Math.abs(boss.r-r)<=1&&boss.x>c&&(full||target.shipped))value=76-c
     else if(full&&en.filter(e=>Math.abs(e.r-r)<=1).length>=3)value=66
    }else if(type==="anthurium"&&(urgent.length||en.length>=5&&full))value=120+urgent.length
    else if(type==="peacommando"&&en.length&&(urgent.length||full&&en.length>=3))value=urgent.length?95:52
    else if(type==="pineapple"&&lanes[r].shots>=2)value=105
    if(value>best){best=value;pick=a}
   }
   if(pick){
    const before=food.plantFoodNum
    pick.cell.plantfood()
    s.boost=s.t+(food.plantFoodNum<before?3.2:.6)
    return
   }
  }
  if(!cards.length)return
  const values=[]
  for(const card of cards){
   const type=cardType(card),ca=card.ca
   if(!types.includes(type)||!ca||ca.locked||ca.cooling||ca.getSelectable?.()===false)continue
   for(const {r,c,cell} of spots){
    if(cell===aim||cell.occupied)continue
    const lane=lanes[r],need=Math.min(16,lane.risk)/(1+lane.fire)
    const deck=c<3,front=lane.nearest
    let v=0
    switch(type){
     case "asparagus":{
      if(!deck)continue
      const cover=lanes.slice(Math.max(0,r-1),r+2).reduce((a,l)=>a+(l.risk+3)/(1+l.fire),0)
      v=68+cover*1.5-17*c-(plants.some(p=>p.type===type&&p.r===r)?18:0)
      break
     }
     case "peacommando":
      if(!deck)continue
      v=80-13*Math.abs(1-c)-3*Math.abs(2-r)-lane.risk*.4
      break
     case "anthurium":{
      if(!deck)continue
      const overlaps=plants.filter(p=>p.type===type&&Math.abs(r-p.r)<2).length
      const charges=cell.get3x3?.()?.filter(p=>p?.SkyChargePSD).length||0
      v=65+need+12*charges-16*overlaps-10*Math.abs(c-1)+(r===1||r===3?6:0)
      break
     }
     case "skyshooter":
      if(c>5||c>front+.25)continue
      v=78+need*3-8*lane.fire-Math.abs(c-3)*9+(deck?-15:0)
      break
     case "pineapple":
      if(c<2||c>front+.5)continue
      v=53+lane.shots*15+Math.min(22,lane.risk*2)-lane.shield*20-Math.abs(c-4)*10-(deck?21:0)
      break
     case "loquat":{
      if(s.t<s.vortex||c<3)continue
      // Pull a group outward, away from the deck, over three lanes.
      const group=en.filter(e=>Math.abs(e.r-r)<=1&&e.x<=c+.65&&e.x>=c-1.45&&e.z.knockBackable!==false)
      if(!group.length||group.length<2&&group[0].x>4.6&&cards.length<4)continue
      v=48+group.length*14+group.reduce((a,e)=>a+e.risk,0)+c
      break
     }
     case "moonbean":{
      // Use an isolated contact square. Do not detonate near allied plants.
      if(c<2||front-c<-.2||front-c>1.4||plants.some(p=>p.r===r&&Math.abs(p.c-c)<=1))continue
      v=42+need*2+c
      break
     }
    }
    if(boss?.z.rushing&&boss.r===r&&type!=="pineapple"&&type!=="loquat")v-=42
    if(v>0||!deck&&(type==="skyshooter"||type==="pineapple")){
     const fallback=deck&&(type==="skyshooter"||type==="pineapple")
     values.push({card,type,cell,v:fallback?v-500:v})
    }
   }
  }
  values.sort((a,b)=>b.v-a.v)
  const choice=values.find(o=>legal(o.cell,o.card))
  if(!choice)return
  const {card}=choice
  if(ui.currentFreeCF===card)ui.tryChangingIndex(8)
  else belt.chooseCard(card,card.ca)
  if(ui.index===8)s.pending=choice
 }
}




