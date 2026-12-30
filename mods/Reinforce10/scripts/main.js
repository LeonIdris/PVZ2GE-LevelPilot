const H='hollyknight',G='gumnut'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===10 && l.Name==='[EPIC_PLANT_REINFORCE_LEVEL_NAME]' &&
    l.StageModule==="RTID(EightiesTutorialStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 try{const db=ctx.services?.resolve('local.garden.modarchive')?.service?.api
 if(db?.put)Promise.resolve(db.put('local.reinforcepilot.level10','status','RF10READY|1.1.0|'+Date.now()+'|OK')).catch(()=>{})}catch{}
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[Reinforce10]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 watch('Square',a=>board=a.inLawnLnCs)
 watch('Conveyor',a=>belt=a)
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
 },'characterUpdate')
 watch('levelController',a=>{
  const n=match(a.levelDefinition)
  if(!n){s=null;return}
  const now=Date.now()
  if(!s||s.done&&a.gameStarted&&!a.gameWon&&!a.gameLost&&!a.gameOver||s.a!==a||s.board!==board||s.n!==n)s={a,n,board,at:0,dialog:0,speed:0,boost:0,until:{}}
  if(now<s.at)return
  s.at=now+38
  const ui=board?.[0]?.[0]?.UIInGame
  if(a.gameLost||a.gameWon||a.gameOver){
   s.rec?.finish(a.gamedTime||0,a.gameWon?'win':a.gameLost?'loss':'over');s.done=true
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
  }
  const cell=p=>board[Math.floor(p/10)-1]?.[p%10-1]
  function open(p,k){
   const o=cell(p)
   if(!o||o.occupied||o.plantSpawning||o.sheep||o.slider||o.rail&&!o.cart)return false
   if(o.tombstone)return false
   const all=o.getAllPlants(),base=all.filter(q=>!['lilypad','pumpkin'].includes(type(q.Plant_Type)))
   if(k==='lilypad')return !o.hasLilyPad&&!all.some(q=>type(q.Plant_Type)===k)&&o.putPlantTypeAvailable(true,k,true,false)
   const old=all.find(q=>type(q.Plant_Type)===k)
   if(old&&(k===H||k==='pumpkin'))return !old.fooding&&!old.shooting&&!old.dead&&old.ID!=null&&o.replantable?.(old.ID)===old
   if(k!=='pumpkin'&&base.length)return false
   return o.putPlantTypeAvailable(true,k,true,false)
  }
  const selected=i=>i===8?ui.currentFreeCF:ui.currentCF
  if(!s.triedLog){s.triedLog=true;s.rec=recorder(ctx)}
  if(s.pending){
   const {p,cf,i,k}=s.pending
   s.pending=null
   if(ui.index===i&&selected(i)===cf){
    try{if(open(p,k)){cell(p).PlaceUIPlant();s.rec?.log(a.gamedTime||0,'place',[k,p])}}
    finally{if(ui.index===i&&selected(i)===cf)ui.tryChangingIndex(-1)}
   }
   return
  }
  if(ui.index!==-1)return
  const plants=[], zombies=[], ready={}, carts=[], ice=[]
  for(const cf of belt?.getCards?.()||[]){
   const k=type(cf.Type||cf.ca?.Type||cf.PF?.CODENAME)
   if(!ready[k]&&!cf.ca?.locked&&!cf.ca?.cooling&&cf.ca?.getSelectable?.()!==false)ready[k]={cf,i:8}
  }
  if(!belt)for(const [i,cf] of (ui.cards?.CFs||[]).entries()){
   if(cf?.ca?.getSelectable?.()&&!ready[type(cf.Type)])ready[type(cf.Type)]={cf,i}
  }
  const x0=cell(11).node.worldPosition.x, dx=cell(12).node.worldPosition.x-x0
  if(!(dx>0))return
  for(let r=1;r<=5;r++){
   for(let c=1;c<=9;c++){
    const p=10*r+c,o=cell(p)
    if(o.cart)carts.push({r,c,p,cart:o.cart})
    if(o.tombstone?.hotpotato)ice.push(p)
    for(const q of o.getAllPlants(false))plants.push({r,c,p,k:type(q.Plant_Type),q})
   }
   for(const z of cell(10*r+1).inLane.zombiePool()){
    if(z.dead||z.hypnotized||z.displayed)continue
    const x=1+(z.worldPositionX-x0)/dx,k=type(z.Zombie_Type)
    if(!Number.isFinite(x)||x<-.5||x>20)continue
    const hp=z.totalHealth?.()??z.health??300
    zombies.push({z,r,x,k,hp,giant:k.includes('gargantuar')})
   }
  }
  zombies.sort((a,b)=>a.x-b.x)
  const pf=food?.plantFoodNum||0
  function use(k,ps){
   if(!ready[k])return false
   for(const p of ps){
    if(s.until[p]>now||!open(p,k))continue
    const {cf,i}=ready[k]
    s.until[p]=now+390
    if(i===8&&ui.currentFreeCF!==cf)belt.chooseCard(cf,cf.ca)
    else ui.tryChangingIndex(i)
    if(ui.index!==i||selected(i)!==cf)return false
    s.pending={p,k,i,cf}
    return true
   }
   return false
  }
  function feed(v){
   if(!v||!pf||now<s.boost)return false
   const {q,p}=v
   if(!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false,false,false).filter(q=>q.foodable).length!==1)return false
   cell(p).plantfood();s.rec?.log(a.gamedTime||0,'food',[v.k,p])
   s.boost=now+650
   return true
  }
  const state={s,now,ui,beltCards:belt?.getCards?.()||[],time:a.gamedTime??now/1000,cell,plants,zombies,carts,ice,use,feed,sun,pf,ready,wave:a.currentWave}
  try{s.rec?.scan(state)}catch{s.rec=null}
  play(state)
 })
}
const rows=[3,2,4,1,5]
const cols=(cs,rs=rows)=>cs.flatMap(c=>rs.map(r=>10*r+c))
function readBoard({plants,zombies}){
 const live=zombies.filter(t=>t.x>0&&t.x<10.5&&!t.z.gummed)
 const by=k=>plants.filter(v=>v.k===k)
 const danger=r=>live.filter(t=>t.r===r).reduce((sum,t)=>sum+(t.giant?6:1+Math.min(3,t.hp/600))*(t.x<5.6?6:t.x<7?3:1),0)
 const order=rows.slice().sort((a,b)=>danger(b)-danger(a))
 return {live,by,danger,order}
}
function move({s,cell,time},v,target){
 if(!v||v.r===target||time<(s.moveAt||0))return false
 const tile=cell(v.p),cart=tile.cart,dir=Math.sign(target-v.r),dest=cell(v.p+dir*10)
 if(!cart||!dest?.rail||dest.occupied||dest.cart||!cart.canMoveToLnC?.(dest))return false
 if(tile.rail?.group&&!tile.rail.group.includes(dest.rail))return false
 if(dir<0)cart.moveUp()
 else cart.moveDown()
 if(dest.cart!==cart)return false
 s.moveAt=time+.16
 return true
}
function shoot({s,ui,time,cell},shooters,live){
 if(time<(s.shotAt||0))return false
 const shot=shooters.filter(v=>v.q.sniperPlantLocatable?.()&&v.q.baseLocatable?.()&&!v.q.fooding)
  .sort((a,b)=>a.q.leftPrj-b.q.leftPrj)[0]
 if(!shot)return false
 let best=0,aim=0
 const chicken=t=>t.k.includes('chicken')&&!t.k.includes('farmer')
 for(const r of rows)for(let c=2;c<=8;c++){
  const p=10*r+c
  if(s.until['aim'+p]>time||cell(p).tombstone)continue
  let score=0
  for(const t of live){
   if(Math.abs(t.r-r)>1)continue
   const x=t.x-(chicken(t)?1.55:t.z.isWalking===false?0:.22)
   if(Math.abs(c-x)>1.41)continue
   score+=(chicken(t)?14:t.giant?5:1)*(x<4.7?8:x<6.5?3:1)+(t.r===r?.6:0)-.28*Math.abs(c-x)
  }
  if(!cell(p).getAllPlants().length)score*=1.25
  if(score>best){best=score;aim=p}
 }
 if(!aim||best<2.3)return false
 const q=shot.q
 if(!q.specialPlantOnMouseDown?.()||ui.index!==-4||ui.currentSniperPlant!==q)return false
 try{q.trigger(cell(aim));s.shotAt=time+(best>=25?.42:1.15);s.until['aim'+aim]=time+1.4}
 finally{if(ui.index===-4&&ui.currentSniperPlant===q)ui.tryChangingIndex(-1)}
 return true
}
function gum(a,live,limit){
 const {use,plants}=a
 const urgent=live.filter(t=>t.x<=limit&&t.x>1&&t.z.CanBeGummed?.()!==false&&!t.z.changeLaneTween&&
  !plants.some(v=>(v.k===G||v.k==='imitater')&&v.r===t.r&&v.c<t.x+.5&&t.x-v.c<2.6))
 const value=t=>(t.giant?9:/mech|bull|farmer|pharaoh|surfer/.test(t.k)?6:1)+Math.min(t.hp/500,3)+Math.max(0,7-t.x)*3
 for(const t of urgent.sort((a,b)=>value(b)-value(a))){
  const c=Math.min(9,Math.floor(t.x-.2))
  if(use(G,[c,c-1,c+1].filter(i=>i>=1&&i<=9).map(i=>t.r*10+i)))return true
 }
 return false
}

function recorder(ctx){
 let db
 try{db=ctx.services?.resolve('local.garden.modarchive')?.service?.api}catch{}
 if(!db?.put)return
 const id=Date.now()
 let rows=[],part=0,saveAt=-1,closed=false,objs=new Map(),deck='',wave=-1,nextBoard=0,start=0,low={},actions={}
 function commit(seal=false){
  if(!rows.length)return
  const i=part,raw=JSON.stringify(rows)
  if(seal){part++;rows=[]}
  try{Promise.resolve(db.put('local.reinforcepilot.level10','trial.'+i%64,'RF10B|'+id+'|'+i+'|'+raw+'|RF10E')).catch(()=>{})}catch{}
 }
 function log(t,k,d,force=false){
  if(closed)return
  const x=[Math.round(t*10),k,d]
  if(JSON.stringify([...rows,x]).length>2300)commit(true)
  rows.push(x)
  if(force||t>=saveAt){commit();saveAt=t+2.8}
 }
 function count(q,k){
  const o=q?.plantInLnC
  if(!o||closed)return
  const p=(o.lIndex+1)*10+o.cIndex+1
  const id=p+':'+k
  actions[id]=(actions[id]||0)+1
 }
 function scan(a){
  const {time:t,plants,cell,carts,zombies,pf,wave:w,ready}=a
  const now=new Map()
  for(const v of plants){
   now.set(v.q,v)
   const prev=objs.get(v.q)
   if(!prev)log(t,'+', [v.k,v.p])
   else if(prev.p!==v.p&&v.k!=='pumpkin')log(t,'move',[v.k,prev.p,v.p])
  }
  for(const [q,v] of objs)if(!now.has(q))log(t,'-', [v.k,v.p])
  objs=now
  const cards=a.beltCards.map(cf=>type(cf.Type||cf.PF?.CODENAME)).join(',')
  if(cards!==deck){log(t,'belt',cards);deck=cards}
  if(w!==wave)start=t
  if(w!==wave||t>=nextBoard){
   const z=zombies.filter(v=>v.x<11).slice(0,32).map(v=>[v.r,Math.round(v.x*10),v.k.replace('beach_','').replace('eighties_',''),Math.round(v.hp),+!!v.z.dirtSpawning])
   const c=carts.map(v=>v.p),b=[]
   for(let r=1;r<=5;r++)for(let x=1;x<=9;x++){
    const o=cell(10*r+x),m=o.tombstone
    if(m)b.push([10*r+x,m.ID,Math.round(m.health)])
   }
   const p=plants.map(v=>[v.p,v.k,Math.ceil(v.q.health)])
   log(t,'board',[w,pf,c,p,b,z,a.zombies.filter(v=>v.z.gummed).map(v=>v.r)],w!==wave);actions={};wave=w;nextBoard=t+(zombies.some(v=>v.x<6&&!v.z.gummed)?1:5)
  }
 }
 return {log,scan,count,finish(t,result){if(!closed){log(t,'end',result,true);closed=true}}}
}

function play(a){
 const {use,feed,pf,cell,carts,time,s,ready}=a
 const {by,live,danger}=readBoard(a)
 const melons=by('melonpult'),boxers=by('bonkchoy')
 const width=cell(12).node.worldPosition.x-cell(11).node.worldPosition.x
 const edge=t=>Number.isFinite(t.z.shadeWorldPosition?.x)?1+(t.z.shadeWorldPosition.x-cell(11).node.worldPosition.x)/width-(16*Math.abs(t.z.scale??1)/width+.025):t.x-.26
 const walkers=live.filter(t=>!t.z.flying&&t.z.willTrampleFlower?.()!==false&&edge(t)>4.2)
 const priority=t=>(edge(t)<5.5?35:0)+Math.max(0,8.6-edge(t))*5+(t.giant?11:/surfer|pharaoh|glitter/.test(t.k)?5:0)+Math.min(5,t.hp/350)
 walkers.sort((x,y)=>priority(y)-priority(x))
 const first=walkers.slice().sort((x,y)=>edge(x)-edge(y))[0]
 const alarm=first&&edge(first)<5.55
 const near=walkers.filter(t=>edge(t)<7.3)
 const laneOrder=[1,4,3,2,5].sort((x,y)=>danger(y)-danger(x))
 const gap=laneOrder.filter(r=>!melons.some(v=>v.r===r))
 function plantMelon(){
  const spots=carts.filter(v=>v.c<=4&&gap.includes(v.r)).sort((x,y)=>danger(y.r)-danger(x.r)).map(v=>v.p)
  return use('melonpult',[...spots,...cols([2,3,4,5],gap),...cols([2,3,4,5],laneOrder)])
 }
 if(!alarm&&plantMelon())return
 const pin=t=>{
  if(!ready[G]||t.z.CanBeGummed?.()===false||t.z.changeLaneTween||by(G).some(v=>v.r===t.r&&Math.abs(v.c-t.x)<1.4))return false
  const c=Math.min(9,Math.round(t.x-.22))
  return use(G,[c,c-1,c+1].filter(i=>i>=5&&i<=9&&i<=t.x+.55&&i>=t.x-1.3).map(i=>t.r*10+i))
 }
 const blast=t=>{
  if(!ready.lavaguava||by('lavaguava').some(v=>v.r===t.r&&Math.abs(v.c-t.x)<1.5))return false
  const c=Math.round(t.x)
  return use('lavaguava',[c,c-1,c+1].filter(i=>i>=5&&i<=9&&Math.abs(i-t.x)<=.85).map(i=>t.r*10+i))
 }
 if(alarm&&!by(G).some(v=>v.r===first.r&&Math.abs(v.c-first.x)<1)&&pin(first))return
 if(pf&&time>=(s.volley||0)&&(alarm||near.length>=5||pf>=3&&near.length>=2)){
  const options=boxers.map(v=>({v,ts:near.filter(t=>Math.abs(t.r-v.r)<=1&&Math.abs(t.x-v.c)<1.55)}))
  const best=options.filter(x=>x.ts.includes(first)).sort((x,y)=>y.ts.length-x.ts.length)[0]
  const choices=[...(best&&(best.ts.length>=2||first.giant)?[best.v]:[]),...melons,...(best?[best.v]:[])]
  if(choices.some(v=>!v.q.leapTween&&feed(v))){s.volley=time+2.6;return}
 }
 if(alarm&&blast(first))return
 if(alarm&&plantMelon())return
 for(const t of walkers){
  if(t.x>8.5)continue
  const group=near.filter(u=>Math.abs(t.r-u.r)<=1&&Math.abs(t.x-u.x)<1.45).length
  if((t.giant||group>=3||edge(t)<5.95)&&blast(t))return
  if((t.giant||t.hp>=400||edge(t)<6.85||/surfer|glitter/.test(t.k))&&pin(t))return
 }
 if(near.some(t=>t.giant||edge(t)<6))for(const t of walkers)if(t.x<=8.25&&pin(t))return
 const need=laneOrder.filter(r=>!boxers.some(v=>v.r===r))
 if(use('bonkchoy',cols([6,7],need).filter(p=>!walkers.some(t=>t.r===Math.floor(p/10)&&t.giant&&Math.abs(t.x-p%10)<1.65))))return
 if(time<(s.stay||0))return
 for(const v of melons.filter(v=>cell(v.p).cart)){
  if(live.some(t=>t.r===v.r&&t.x<7.6)||v.q.fooding||v.q.shooting)continue
  const dst=gap.find(r=>danger(r)>danger(v.r)+1&&cell(r*10+v.c).rail&&(!cell(v.p).rail.group||cell(v.p).rail.group.includes(cell(r*10+v.c).rail)))
  if(dst&&move(a,v,dst)){if(Math.abs(dst-v.r)===1)s.stay=time+2;return}
 }
}
