const H='hollyknight',G='gumnut'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===4 && l.PlantToIntroduce==="buttercup" && l.Name==='[EPIC_PLANT_LEVEL_NAME]' &&
    l.StageModule==="RTID(FallsStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 try{const db=ctx.services?.resolve('local.garden.modarchive')?.service?.api
 if(db?.put)Promise.resolve(db.put('local.buttercuppilot.level4','status','BC4READY|1.0.0|'+Date.now()+'|OK')).catch(()=>{})}catch{}
 let live=true,belt, board, food, sun=0, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[Buttercup4]',className,String(e));if(s)s.warned=true}}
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
  try{Promise.resolve(db.put('local.buttercuppilot.level4','trial.'+i%64,'BC4B|'+id+'|'+i+'|'+raw+'|BC4E')).catch(()=>{})}catch{}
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
  const cards=(a.ui.cards?.CFs||[]).map(cf=>type(cf.Type||cf.PF?.CODENAME)).join(',')
  if(cards!==deck){log(t,'belt',cards);deck=cards}
  if(w!==wave)start=t
  if(w!==wave||t>=nextBoard){
   const z=zombies.filter(v=>v.x<11).slice(0,32).map(v=>[v.r,Math.round(v.x*10),v.k.replace('beach_','').replace('eighties_',''),Math.round(v.hp),Math.round((v.z.butterStun||0)*10),+!!v.z.isEating,+!!v.z.reversed,+!!v.z.grabbingPtero])
   const c=carts.map(v=>v.p),b=[]
   for(let r=1;r<=5;r++)for(let x=1;x<=9;x++){
    const o=cell(10*r+x),m=o.tombstone
    if(m)b.push([10*r+x,m.ID,Math.round(m.health)])
   }
   const p=plants.map(v=>[v.p,v.k,Math.ceil(v.q.health),+!!v.q.c_hidden])
   log(t,'board',[w,pf,a.sun,p,b,z,c],w!==wave);actions={};wave=w;nextBoard=t+(zombies.length?2:5)
  }
 }
 return {log,scan,count,finish(t,result){if(!closed){log(t,'end',result,true);closed=true}}}
}

function play(a){
 const {pf,s,time,cell,carts,plants,zombies,use,feed,ready,sun,wave}=a
 const B='buttercup',F='fumeshroom',D='spikeweed'
 const by=(k,r)=>plants.filter(v=>v.k===k&&(!r||r===v.r))
 const at=(r,c)=>cell(10*r+c)
 const live=zombies.filter(t=>t.x>3.1&&t.x<11.5&&!t.z.flying)
 const fire=t=>t.k.includes('torch')&&t.z.fireOn!==false
 const lanes=[1,3,4,2,5].map(r=>{
  const ts=live.filter(t=>t.r===r),wall=by(B,r).find(v=>v.c>=5&&v.c<9)
  const front=ts[0],x=front?.x??20,flame=ts.find(fire)
  const fume=by(F,r).find(v=>v.c===4)
  const danger=ts.reduce((n,t)=>n+Math.min(t.hp,1600)/500+(fire(t)?5:0),0)
  const rank=ts.length?(11-x)*3+danger+(wall?0:5)+(fume?0:4)+(x<5.55?25:0):0
  return {r,ts,x,flame,wall,fume,rank,front}
 }).sort((a,b)=>b.rank-a.rank)
 const active=lanes.filter(l=>l.front)
 const put=(k,r,cs)=>use(k,cs.map(c=>r*10+c))
 const blocked=l=>l.wall&&l.x>=l.wall.c-.35
 if(pf&&time>=(s.nextPF||0)){
  const hot=active.filter(l=>l.x<5.3&&!blocked(l)||l.flame?.x<6.1&&!l.flame.z.butterStun||l.x<6.4&&l.ts.length>=4)
  if(hot.length){
   const group=hot.length>=2&&by(B).find(v=>!v.q.fooding)
   const v=group||hot[0].fume||by(B)[0]||by(D,hot[0].r).find(v=>v.c<8)
   if(v&&feed(v)){s.nextPF=time+3;return}
  }
 }
 const car=carts.find(v=>v.c===9)
 if(car&&by(D,car.r).some(v=>v.p===car.p)){
  const entry=l=>l.ts.filter(t=>t.x>=8.22&&t.x<=10.25).reduce((n,t)=>n+(fire(t)?5:1)+(t.x<=9.8?2:0),0)
  const here=lanes.find(l=>l.r===car.r),dest=active.slice().sort((x,y)=>entry(y)-entry(x))[0]
  if(dest&&entry(dest)>entry(here)&&!here.ts.some(t=>t.x>8.2&&t.x<9.75)&&time>=(s.park||0)&&move(a,car,dest.r)&&Math.abs(dest.r-car.r)===1)s.park=time+1.2
 }
 for(const l of active)if(!blocked(l)&&l.x<6.15&&put(B,l.r,[5]))return
 if(ready.gravebuster){
  for(const c of [4,5,6,7,8])for(const {r} of lanes)if(at(r,c).tombstone?.bustable&&put('gravebuster',r,[c]))return
 }
 for(const l of active)if(!l.fume&&put(F,l.r,[4]))return
 for(const l of active)if(!l.wall&&put(B,l.r,[5,6].filter(c=>l.x>=c-.35)))return
 if(!active.length&&wave<=1){
  if(!by(B,1).length&&put(B,1,[5,6]))return
  if(!by(F,3).length&&put(F,3,[4]))return
 }
 if(active.some(l=>!l.fume)&&sun<225)return
 for(const l of active){
  if((l.flame||l.ts.length>=2||l.front.hp>=500)&&!by(D,l.r).some(v=>v.c<8)&&put(D,l.r,[6,7,5]))return
 }
 const plan=[4,2,1,3,5].map(r=>lanes.find(l=>l.r===r))
 for(const l of plan)if(!l.fume&&put(F,l.r,[4]))return
 for(const l of plan)if(!l.wall&&put(B,l.r,[5,6]))return
 if(car&&!at(car.r,9).getAllPlants().length&&use(D,[car.p]))return
 for(const l of lanes)if(put(D,l.r,[6,7,5]))return
}
