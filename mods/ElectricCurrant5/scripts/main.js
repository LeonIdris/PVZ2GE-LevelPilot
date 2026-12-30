const H='hollyknight',G='gumnut'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===5 && l.PlantToIntroduce==="electriccurrant" && l.Name==='[EPIC_PLANT_LEVEL_NAME]' &&
    l.StageModule==="RTID(WestStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 try{const db=ctx.services?.resolve('local.garden.modarchive')?.service?.api
 if(db?.put)Promise.resolve(db.put('local.electriccurrantpilot.level5','status','EC5READY|1.3.0|'+Date.now()+'|OK')).catch(()=>{})}catch{}
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[ElectricCurrant5]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 try{
  ctx.unsafe.hooks.wrapMethod({className:'Square',methodName:'dealElectricLines',handler({thisArg:b,args,callNext}){
   try{
    if(live&&s?.rec&&!s.done&&s.board===b.inLawnLnCs&&s.a.gameStarted&&!s.a.paused&&b.electricHitCD<=args[0]){
     s.grid=s.board.map(row=>row.map(o=>o.horizontalElectricCountdown>0||o.centerElectricCountdown>0?o.electricLineDamage>=20?'2':o.electricLineDamage>0?'1':'0':'.').join(''))
    }
   }catch{}
   return callNext()
  }})
 }catch{}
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
  s.at=now+20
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
   if(k==='gravebuster')return !!o.tombstone?.bustable&&o.putPlantTypeAvailable(true,k,true,false);if(o.tombstone)return false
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
   if(q.leapTween||!q.foodable||q.fooding||q.sheepend||!cell(p).foodable?.()||cell(p).getAllPlants(false,false,false).filter(q=>q.foodable).length!==1)return false
   cell(p).plantfood();s.rec?.log(a.gamedTime||0,'food',[v.k,p])
   s.boost=now+650
   return true
  }
  const state={s,now,ui,beltCards:belt?.getCards?.()||[],time:a.gamedTime??now/1000,cell,plants,zombies,carts,ice,use,feed,sun,pf,ready,wave:a.currentWave}
  try{s.rec?.scan(state)}catch{s.rec=null}
  state.refreshNut=({p,q})=>{
   const o=cell(p),cf=ready.wallnut?.cf
   if(!cf||!belt?.getCards().includes(cf)||ui.index!==-1||o.plantSpawning||o.occupied||o.tombstone||o.sheep||o.iceblock||o.plantCooling||q.leapTween||q.dead||q.fooding||q.invincible||q.endangered||!q.shovelable?.())return false
   const all=o.getAllPlants()
   if(all.length!==1||all[0]!==q||type(cf.Type)!=='wallnut'||typeof o.removePlant!=='function')return false
   const hp=q.health
   ui.tryChangingIndex(-2)
   if(ui.index!==-2)return false
   try{o.removePlant()}finally{if(ui.index===-2)ui.tryChangingIndex(-1)}
   if(o.getAllPlants().includes(q))return false
   s.rec?.log(state.time,'replace',[p,hp])
   if(open(p,'wallnut')&&ui.index===-1){
    if(ui.currentFreeCF!==cf)belt.chooseCard(cf,cf.ca)
    else ui.tryChangingIndex(8)
    if(ui.index===8&&selected(8)===cf){
     try{o.PlaceUIPlant();s.rec?.log(state.time,'place',['wallnut',p])}
     finally{if(ui.index===8&&selected(8)===cf)ui.tryChangingIndex(-1)}
    }
   }
   return true
  }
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
  try{Promise.resolve(db.put('local.electriccurrantpilot.level5','trial.'+i%64,'EC5B|'+id+'|'+i+'|'+raw+'|EC5E')).catch(()=>{})}catch{}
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
  for(const {z,k,r,x} of zombies)if(k==='west_bull'&&x<8&&x>2&&z.rushing){
   try{
    const nuts=plants.filter(v=>v.k==='wallnut'&&v.r===r).map(({p,q})=>[p,+!!q.eaterDetectable,+!!z.inLane?.plantPool().includes(q),+!!q.bodyRec?.judgeCrossRec(z.plantDetectorRec)])
    log(t,'rush',[r,Math.round(x*100),+!!z.blocked,+!!z.switching,nuts])
   }catch{}
  }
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
   const z=zombies.filter(v=>v.x<11).slice(0,32).map(v=>[v.r,Math.round(v.x*10),v.k.replace('beach_','').replace('eighties_',''),Math.round(v.hp),+!!v.z.rushing,+!!v.z.isEating,+!!v.z.reversed,+!!v.z.grabbingPtero])
   const c=carts.map(v=>v.p),b=[]
   for(let r=1;r<=5;r++)for(let x=1;x<=9;x++){
    const o=cell(10*r+x),m=o.tombstone
    if(m)b.push([10*r+x,m.ID,Math.round(m.health)])
   }
   const p=plants.map(v=>[v.p,v.k,Math.ceil(v.q.health),+!!v.q.fooded,v.q.armorHealth??0])
   log(t,'board',[w,pf,a.s.grid,p,b,z,c],w!==wave);actions={};wave=w;nextBoard=t+(zombies.length?2:5)
  }
 }
 return {log,scan,count,finish(t,result){if(!closed){log(t,'end',result,true);closed=true}}}
}

function play(a){
 const {s,cell,carts,plants,zombies,ready,pf,feed,wave,time,use}=a
 const E='electriccurrant',W='wallnut'
 const car=c=>carts.find(v=>v.c===c)
 const plant=c=>plants.find(v=>v.c===c&&(v.k===E||v.k===W))
 if(ready[W]){
  const nuts=plants.filter(v=>v.k===W&&v.c>=4&&v.c<=6&&cell(v.p).cart)
  if(nuts.length===3){
   nuts.sort((x,y)=>x.q.health-y.q.health||x.c-y.c)
   if(a.refreshNut(nuts[0]))return
  }else if(use(W,[6,5,4].filter(c=>car(c)&&!plant(c)).map(c=>car(c).p)))return
 }
 const enemies=zombies.filter(t=>t.x>-.4&&t.x<11.6&&!t.z.hypnotized)
 const bird=t=>t.k.includes('chicken')&&!t.k.includes('farmer')
 const packs=rows.map(r=>enemies.filter(t=>t.r===r))
 const group=r=>packs[rows.indexOf(r)]
 const pair=[[1,9],[2,8],[3,7]],walls=[6,5,4]
 const powers=pair.map(cs=>cs.reduce((v,c)=>v+(plant(c)?.q.fooded?1.67:plant(c)?1:0),0))
 s.goals??=[3,5,2];s.guards??=[3,5,2];s.next??={}
 const charging=t=>t.k==="west_bull"&&t.z.rushing&&!t.z.reversed
 const clear=(c,r)=>c>=7&&group(r).some(t=>t.giant&&t.x>=c-.8)
 const emergency=enemies.some(t=>charging(t)||t.giant)||enemies.some(t=>bird(t)||t.x<3.3&&!t.z.reversed)
 const moving=new Set()
 const score=(t,i)=>{
  const x=t.x,reach=x>=i+.2&&x<=9.8-i
  const danger=bird(t)?55:t.giant?20:t.k==='west_bull'?21:t.k==='chicken_farmer'?11:t.z.reversed?4:7
  const factor=t.z.reversed?1:x<3?5:x<4.5?3:x<6.5?1.6:1
  return danger*factor*(reach?1:x>9.8-i?.38:.02)
 }
 // Assign distinct lanes jointly. Keep pairs together during a change.
 function assign(old,utility,penalty){
  let best=old,value=-Infinity
  const table=old.map((r,i)=>rows.map(x=>utility(x,i)-(x===r?0:penalty+Math.abs(r-x)*1.35)))
  for(let i=0;i<5;i++)for(let j=0;j<5;j++)if(j!==i)for(let k=0;k<5;k++)if(k!==i&&k!==j){
   const v=table[0][i]+table[1][j]+table[2][k]
   if(v>value){value=v;best=[rows[i],rows[j],rows[k]]}
  }
  return best
 }
 if(time>=(s.planAt||0)||emergency&&time>=(s.quick||0)){
  s.planAt=time+.55;s.quick=time+.18
  s.goals=assign(s.goals,(r,i)=>{
   const total=group(r).reduce((n,t)=>n+score(t,i),0)
   const front=9-i,from=car(front)?.r
   if(clear(front,r))return -10000
   if(rows.some(x=>(x-from)*(x-r)<0&&clear(front,x)))return -5000
   if(i===0&&powers[i]>=2&&group(r).some(t=>t.giant&&t.x>4))return total+140
   return total*(powers[i]>=2?1+(powers[i]-2)*.21:powers[i]?.49:.1)
  },3.3)
  s.guards=assign(s.guards,(r,i)=>{
   const c=walls[i],held=car(c)?.r===r&&plant(c)
   let sum=0
   for(const t of group(r)){
    if(t.z.reversed||bird(t)||t.x<c-.4)continue
    if(charging(t)&&plant(c))sum+=1000*c
    if(t.giant&&plant(c)&&t.x<8.2)sum+=30*c
    sum+=(t.giant?23:t.k==='west_bull'?22:Math.min(12,3+t.hp/160))*(held&&t.x<c+1?4:1)/(1+Math.max(0,t.x-c-1)*.23)
   }
   return sum*(plant(c)?1:.35)
  },2)
 }
 const shift=(c,r)=>{
  const v=car(c),q=plant(c)?.q
  if(!v||r===v.r||q?.fooding||q?.leapTween||time<(s.next[c]||0))return
  const delta=Math.sign(r-v.r),o=cell(v.p+10*delta)
  if(!o?.rail||o.cart||!v.cart.canMoveToLnC?.(o))return
  if(delta<0)v.cart.moveUp()
  else v.cart.moveDown()
  if(o.cart===v.cart){moving.add(c);s.next[c]=time+.13}
 }
 const dodging=(c,r)=>{
  return clear(c,r)||group(r).some(t=>(t.giant||t.k==='west_bull'&&!charging(t))&&
   (/smash/i.test(t.z.body?.currentAnimationName||'')||t.z.blocked)&&t.x>=c-.5&&t.x<c+1.8)
 }
 for(const [i,cs] of pair.entries())for(const c of cs){
  const r=car(c)?.r
  if(clear(c,r)){
   const safe=rows.filter(x=>!dodging(c,x)).sort((x,y)=>Math.abs(x-r)-Math.abs(y-r))
   if(safe.length)shift(c,safe[0])
  }
  else if(plant(c)&&dodging(c,r))shift(c,r===5?4:r+1)
  else if(!dodging(c,s.goals[i])&&!clear(c,r+Math.sign(s.goals[i]-r)))shift(c,s.goals[i])
 }
 for(const [i,c] of walls.entries()){
  const r=car(c)?.r
  const bull=enemies.filter(t=>charging(t)&&t.x>=c-.4).sort((a,b)=>a.x-b.x)[0]
  if(bull&&plant(c)&&!walls.some(d=>d>c&&plant(d)&&bull.x>=d-.4))shift(c,bull.r)
  else if(group(r).some(t=>charging(t)&&t.x>=c-.4&&t.x<c+2))continue
  else if(plant(c)&&dodging(c,r))shift(c,r===5?4:r+1)
  else if(!dodging(c,s.guards[i]))shift(c,s.guards[i])
 }
 if(pf&&time>=(s.lastPF||0)){
  const options=plants.filter(v=>v.k===E&&v.c>=1&&v.c<=3&&!v.q.fooded&&!v.q.fooding&&!v.q.leapTween&&!moving.has(v.c))
  const value=v=>(v.c===1?6:0)+group(v.r).reduce((n,t)=>n+(t.giant?35:2)+(Math.abs(t.x-v.c)<.85?36:0),0)
  const v=options.sort((x,y)=>value(y)-value(x))[0]
  if(v&&feed(v)){s.lastPF=time+1.4;return}
 }
 const put=(k,list)=>use(k,list.filter(c=>car(c)&&!plant(c)&&!moving.has(c)).map(c=>car(c).p))
 if(ready[E]){
  const gaps=pair.filter(cs=>cs.some(plant)).flat()
  if(put(E,[...gaps,...pair.flat()]))return
 }
 if(ready[W]&&put(W,walls))return
}
