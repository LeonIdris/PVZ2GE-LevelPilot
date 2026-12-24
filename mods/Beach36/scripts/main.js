// Strategy references: BV1XgmLBmECN and BV1ZusnzPEi1 p4. Zero-based rows/columns.
function plantKey(raw){return String(raw??"").trim().toLowerCase().replace(/^rtid\(([^@)]+)@planttypes\)$/,"$1")}

export function setup(ctx){
 let live=true,board,belt,game,food,s,errors=0
 const active=g=>g?.gameStarted&&!g.paused&&!g.gameLost&&!g.gameWon&&!g.gameOver&&
   +g.levelDefinition?.LevelNumber===36&&g.levelDefinition.Name==="[BEACH_LEVEL_NAME]"&&
   g.levelDefinition.FirstRewardParam==="dangerroom_beach2"
 ctx.events.onDispose(()=>{live=false;game=board=belt=food=s=null})
 function watch(className,fn,methodName="update"){
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:g,args,callNext}){
   const result=callNext()
   if(live)try{fn(g,args?.[0])}catch(e){if(errors++<5)console.error("[Beach36]",e)}
   return result
  }})
 }
 watch("Square",g=>board=g.inLawnLnCs)
 watch("Conveyor",g=>belt=g)
 watch("PlantFoodCount",g=>food=g)
 watch("plantFood",d=>{
   if(active(game)&&!board?.[0]?.[0]?.UIInGame?.paused&&d.ui&&d.node?.activeInHierarchy&&!d.collected&&!d.fadingAway&&!food?.full?.()&&d.collectable())d.collect()
 },"specialDroppingUpdate")
 watch("levelController",tick)
 function tick(g,dt){
  game=g
  if(!active(g)){if(!g.paused)s=null;return}
  if(!board?.[4]?.[8]||!belt||belt.node?.activeInHierarchy===false)return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||ui.indexLocked)return
  if(s?.game!==g||s.board!==board)s={game:g,board,t:0,next:0,shots:[],boost:0,rush:[0,0,0,0,0],pending:null}
  s.t+=Math.min(dt||1/60,.12)
  if(s.t<s.next)return
  s.next=s.t+.095
  if(s.pending){
   const {card,cell}=s.pending
   s.pending=null
   if(ui.index===8&&ui.currentCF===card&&ui.currentFreeCF===card){
    try{cell.PlaceUIPlant()}finally{if(ui.index===8&&ui.currentCF===card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(ui.index!==-1)return
  const wave=+g.currentWave||0,cards=belt.getCards(),guns=[],plants=[],en=[],seen=new Set()
  const x0=board[0][0].node.worldPosition.x,pitch=board[0][1].node.worldPosition.x-x0
  s.shots=s.shots.filter(a=>a.until>s.t)
  function add(z,r){
   if(!z||z.dead||z.displayed||z.hypnotized||seen.has(z)||!(r>=0&&r<5))return
   const x=Number.isFinite(z.worldPositionX)&&pitch?(z.worldPositionX-x0)/pitch:z.inLnC?.cIndex
   if(!(x>=2.8&&x<=9.25))return
   seen.add(z)
   const type=z.Zombie_Type||"",big=/gargantuar/.test(type),fish=/fisher/.test(type),oct=/octopus/.test(type),surf=/surfer/.test(type)
   const hp=z.totalHealth?.()||z.health||0
   const score=(x<4.55?250:x<5.25?95:0)+(fish?145:oct?116:big?72:surf?12:20)+5*(9-x)
   en.push({z,r,x,big,fish,oct,surf,hp,score})
  }
  for(let r=0;r<5;r++){
   for(const z of board[r][0].inLane?.zombiePool?.()||[])add(z,r)
   for(let c=0;c<9;c++){
    const cell=board[r][c]
    for(const p of cell.getAllPlants()){
     if(p.dead)continue
     const a={r,c,p,cell,type:plantKey(p.Plant_Type)}
     plants.push(a)
     if(a.type==="banana"&&!cell.octopus)guns.push(a)
    }
   }
  }
  for(const z of g._ZombiesInThisWave||[])add(z,z.inLnC?.lIndex??z.lIndex)
  en.sort((a,b)=>b.score-a.score)
  const near=en.filter(e=>e.x<5.45).sort((a,b)=>a.x-b.x)
  const incoming=e=>s.shots.filter(a=>a.targets.includes(e.z)&&a.r===e.r&&Math.abs(a.c-e.x)<1.65).length
  const available=type=>cards.find(k=>plantKey(k.Type||k.ca?.Type||k.PF?.CODENAME)===type&&k.ca&&!k.ca.locked&&!k.ca.cooling&&k.ca.getSelectable?.()!==false)
  function put(type,spots){
   const card=available(type)
   if(!card)return false
   for(const [r,c] of spots){
    const cell=board[r]?.[c]
    if(!cell||cell.plantSpawning||!cell.putPlantTypeAvailable(true,card.Type||card.ca?.Type||type,true,false))continue
    if(ui.currentFreeCF===card)ui.tryChangingIndex(8)
    else belt.chooseCard(card,card.ca)
    if(ui.index!==8)return false
    s.pending={cell,card}
    return true
   }
   return false
  }
  function rush(e){
   if(s.rush[e.r]>s.t||!available("guacodile"))return false
   const c=Math.max(4,Math.min(8,Math.round(e.x)))
   if(put("guacodile",[[e.r,c],[e.r,c-1],[e.r,c+1]].filter(([,x])=>x>=4))){
    s.rush[e.r]=s.t+.8;return true
   }
   return false
  }
  for(const e of near)if((!incoming(e)||e.big||e.x<4.45)&&rush(e))return
  const ready=guns.filter(({p})=>p.sniperPlantLocatable()&&p.baseLocatable())
  function fire(r,c){
   const p=ready[0].p
   p.locateStart()
   if(ui.currentSniperPlant===p){
    p.trigger(board[r][c])
    s.shots.push({r,c,until:s.t+1.6,targets:en.filter(e=>e.r===r&&Math.abs(e.x-c)<1.65).map(e=>e.z)})
   }
  }
  if(ready.length){
   let best=0,aim
   for(const e of en){
    if(incoming(e)>=(e.big?Math.min(3,Math.ceil((e.hp||3600)/1200)):1))continue
    if(e.surf&&e.x>5.85)continue
    if(!e.big&&!e.oct&&!e.fish&&e.x>5.65&&ready.length<=2)continue
    if(!e.big&&!e.oct&&!e.fish&&e.x>5.55&&wave<=2)continue
    const pos=e.x-((e.fish||e.oct) ? .05 : .35)
    for(let c=Math.max(4,Math.ceil(pos-1.05));c<=Math.min(8,Math.floor(pos+1.05));c++){
     const group=en.filter(z=>z!==e&&z.r===e.r&&Math.abs(z.x-c)<1.35&&!incoming(z))
     const value=e.score+group.length*25+(board[e.r][4].haveTomb&&c<=5?14:0)-Math.abs(pos-c)*8-incoming(e)*25
     if(value>best){best=value;aim=[e.r,c]}
    }
   }
   if(aim){fire(...aim);return}
   if(ready.length>=3&&wave>=3&&!en.some(e=>e.fish||e.oct||e.big)){
    for(let r=0;r<5;r++)if(board[r][4].haveTomb&&!s.shots.some(a=>a.r===r)){fire(r,5);return}
   }
  }
  if(food?.plantFoodNum>0&&s.t>=s.boost&&(near.length||en.length>=8||en.some(e=>e.big&&e.x<6.3))){
   const usable=plants.filter(a=>!a.cell.octopus&&a.p.foodable&&!a.p.fooding)
   const pick=usable.find(a=>a.type==="kernelpult"&&near.length&&s.t>=(s.lastButter||0))||
     usable.find(a=>a.type==="banana"&&a.p.coolingdown>1)||usable.find(a=>a.type==="homingthistle")
   if(pick){pick.cell.plantfood();s.boost=s.t+2.4;if(pick.type==="kernelpult")s.lastButter=s.t+7;return}
  }
  for(const e of en)if(!incoming(e)&&e.x<=7.5&&(e.big||e.fish||e.oct||!e.surf||e.x<6)&&rush(e))return
  if(put("banana",[[0,0],[3,0],[1,0],[4,0],[2,0]]))return
  const rows=[0,3,4,1,2]
  const order=rows.filter(r=>!plants.some(a=>a.r===r&&a.type==="kernelpult"))
  const corn=[[0,1],[3,1],[4,1],[1,2],[2,1]]
  const thistle=[[2,0],[1,1],[3,2]]
  const extra=[0,1,2,3,4].flatMap(r=>[[r,1],[r,2],[r,3]])
  if(put("kernelpult",[...corn.filter(([r])=>order.includes(r)),...corn,...extra]))return
  if(put("homingthistle",[...thistle,...extra]))return
  if(cards.length>=2||wave>=11)for(const e of en)if(!incoming(e)&&e.x<=8.4&&rush(e))return
 }
}



