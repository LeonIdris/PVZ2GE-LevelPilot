// Row and column numbers start at 1. No resource, spawn, damage or save mutations.
const rails=[[1,1,3],[1,4,5],[2,1,5],[3,1,2],[3,4,5],[5,1,5],[6,1,5],[7,1,5]]
const births=[null,["P",2,3],["G",7,4],["N",5,1],["P",1,4],["G",7,3],["G",7,5],["F",0,2],["G",7,2],["K",3,2],["K",4,5],["G",6,3],["G",7,4],["G",6,4],["C",7,0],["G",-1,2],["G",-1,3]]
const standby=[null,[],[0,0,5],[0,0,5,0,0,1],[0,0,2],[0,5,1],[0,4,5],[2,4,4],[1,0,3],[3,5,5],[2,4,2,2],[2,4,4,2,4],[3,5,3,1,5,4,2],[3,0,3,2,0,3],[0,0,0,0,0,0],[1,5,5,1,5,5],[3,5,3,1,5,4,2,4]]
const schedule=[6,6,6,6,0,0,1,1,3,3,3,1,3,4,3,3]
function walkRate(w,live,props){
 const jam=Number.isInteger(live)&&live>=0&&live<=6?live:schedule[w-1]
 return jam===0?(props?.JamPunkWalkSpeed??1.5):jam===1?(props?.JamPopWalkSpeed??.8):jam===4?(props?.JamMetalWalkSpeed??1.25):1
}
function control(w,t,cart,en,b,opt={}){
 const rate=walkRate(w,opt.jam)
 const speed=Array(6).fill(.185*rate)
 const velocity=z=>(z.baseSpeed||(z.jet?.75:z.giant?.24:z.k?.endsWith('_imp')?.22:.185))*(z.rate??rate)
 const dir=cart.map(m=>m.r)
 const hp=[0,0,0,0,0,0],x=[99,99,99,99,99,99],ch=hp.slice()
 for(const z of en){
  hp[z.r]+=z.a+z.h
  if(z.x<x[z.r]){x[z.r]=z.x;speed[z.r]=velocity(z);ch[z.r]=z.chill*.1}
 }
 const alive=[1,2,3,4,5].filter(i=>hp[i])
 const safe=(i,avoid=0)=>{
  const m=cart[i]
  for(let k=0;k<5;k++)for(const r of [m.r+k,m.r-k])if(r>=m.min&&r<=m.max&&!hp[r]&&r!==avoid)return r
  return 0
 }
 const use=(i,...list)=>{
  const m=cart[i]
  const r=[...list,...alive].find(r=>r>=m.min&&r<=m.max&&hp[r]&&x[r]>=m.c-.15)
  if(r)dir[i]=r
  else if(safe(i))dir[i]=safe(i)
 }
 function wall(r,limit=0){
  if(hp[r]&&x[r]>4.7&&cart[5].p?.hp>limit)dir[5]=r
  else if(safe(5))dir[5]=safe(5)
  else dir[5]=alive.slice().sort((a,b)=>(Math.abs(x[b]-5)+ch[b]*speed[b])-(Math.abs(x[a]-5)+ch[a]*speed[a]))[0]||dir[5]
 }
 if(w===1)use(2,3)
 if(w===2)use(2,5,4)
 if(w===3){use(2,5,1);wall(1,opt.a??6000)}
 if(w===4){use(2,2);use(1,4);wall(0)}
 if(w===5){use(2,1,3);use(1,5);wall(3,opt.b??(hp[3]<=Math.floor(1.5/rate)*20?Infinity:5000))}
 if(w===6){use(2,5,4);use(1,4,5);wall(4,opt.c??(hp[4]<=Math.floor(2.5/speed[4])*20?Infinity:Math.min(4800,3900+1800*(1.5-rate))))}
 if(w===7){use(0,2);use(2,4);use(1,4);wall(0)}
 if(w===8){use(0,1,2,3);use(2,3,2,1);wall(3,opt.d??4700)}
 if(w===9){use(0,3,2);use(2,5,3,2);use(1,5);use(3,2);wall(hp[5]?5:3,opt.e??3400)}
 if(w===10){use(0,2,1);use(1,4);use(2,2,4,5);use(3,2,1);use(4,5);wall(2,opt.f??3100)}
 if(w===11){use(0,2);use(3,2);use(1,4);use(4,4);use(2,4,2);wall(4,opt.f??3100)}
 if(w===12||w===16){
  // Both pepper carts anchor on 2 and 4. The butter must not immobilize those targets before triggering.
  const end=w===16;dir[6]=end?4:2;dir[7]=4
  if(end){
   const targets=en.filter(z=>z.x<6.88&&z.x>5.21&&z.h>0)
   const weight=[0,0,0,150,0,0]
   if(hp[1]>1600&&hp[1]>hp[5]*1.25)weight[1]=55
   if(hp[5]>Math.max(420,hp[1]*.75))weight[5]=35
   if(hp[5]>550&&x[5]+.8<x[1]+ch[1]*speed[1])weight[5]=70
   const rating=z=> weight[z.r]+(z.r===cart[7].r?8:0)+10*(7-z.x)-2*Math.abs(z.r-cart[7].r)
   dir[7]=targets.sort((a,b)=>rating(b)-rating(a))[0]?.r??5
  }
  const deadline=(i)=> (x[i]-(i===3?5.6:3.55))/speed[i]+ch[i]
  const urgency=i=>hp[i]/35-deadline(i)
  const aim=(i,rs)=>{
   const ok=rs.filter(j=>hp[j]>0)
   if(ok.length)use(i,...ok.sort((a,b)=>urgency(b)-urgency(a)))
   else use(i)
  }
  const emergency=hp[3]&&x[3]<7
  const phase=end&&hp[3]||x[3]>6.6&&hp[3]>0&&cart[6].p
  if(phase||emergency){
   use(0,3);use(2,3);use(1,5,4)
  }else{
   aim(0,[1,2,3]);aim(1,[4,5]);aim(2,[1,2,3,4,5])
  }
  for(const i of [3,4]){
   const outside=i===3?1:5,inside=i===3?2:4
   if(x[inside]>8||!hp[inside])use(i,outside)
   else if(hp[outside]&&deadline(outside)<deadline(inside)+.5)use(i,outside)
   else use(i,inside)
  }
  // A two-row cart needs an escape lane. Clear one target fully before switching.
  if(!hp[3]&&hp[4]&&hp[5]&&Math.max(x[4],x[5])<5.55&&Math.min(x[4],x[5])<4.95&&ch[4]<2&&ch[5]<2){
    if(!b.lower)b.lower=hp[4]+130*x[4]<hp[5]+130*x[5]?4:5
    use(1,b.lower);use(2,b.lower);use(4,b.lower)
  }
  if(!hp[3]&&!hp[4]&&hp[5]&&x[5]<4.8&&x[1]>x[5]-.3&&x[2]>x[5]-.3&&ch[5]<1)use(2,5)
  const hold=alive.filter(i=>x[i]>=5.3&&ch[i]<=.6).sort((a,b)=>x[a]-x[b]-(hp[a]-hp[b])*(opt.r??.002))[0]
  wall(end&&x[5]>5.3&&x[5]<6.1&&hp[5]>400&&ch[5]<.6?5:hold,w===12?(opt.g??2450):100)
 }
 if(w===13){
  const urgent= x[1]+ch[1]*speed[1]-hp[1]*(opt.u??0)<x[2]+ch[2]*speed[2]-hp[2]*(opt.u??0)?1:2
  use(3,urgent,3-urgent)
  use(2,3,2,1);use(0,3,1,2);if(!hp[3]&&hp[1]&&hp[2]&&Math.abs(x[1]-x[2])<.9&&hp[2]>hp[1]+190)use(0,2)
  if(!hp[3]&&hp[1]&&hp[2]){
    const held=cart[5].r
    if(!b.hold&&cart[5].p?.hp>380&&held<=2&&x[held]<=5.65&&x[held]>=5.3&&!ch[held])b.hold=held
    if(b.hold){
     const other=3-b.hold
     use(3,other)
     if(x[other]<6.4||hp[other]<490){use(0,other);use(2,other)}
    }
  }
  wall(hp[3]?3:hp[b.hold]?b.hold:urgent,opt.h??380)
 }
 if(w===14){
  const giant=en.find(z=>z.giant),imp=en.find(z=>!z.giant),row=(giant||imp).r
  // Keep all forward shooters clear of the metal shockwave.
  for(let i=0;i<8;i++)dir[i]=safe(i,row)||dir[i]
  if(giant){
   const contact=giant.contact??(giant.x<=6.1)
   if(contact&&giant.smash)b.engaged=true
   const recovery=giant.recovery??(giant.smash>0&&giant.smash<=4)
   // Only re-enter after the left-moving wave has cleared the nut.
   const clear=giant.waveX==null||giant.waveX<cart[5].c-.55
   if(clear&&(!giant.smash||recovery))dir[5]=row
   if(b.engaged&&giant.x<=6.35)dir[7]=row
  }
  if(imp&&!giant){
   for(let i=0;i<5;i++)if(!giant?.smash&&cart[i].p?.hp>50)use(i,imp.r)
  }
 }
 if(w===15){dir[6]=4;dir[7]=5;use(0,1);use(3,1);use(4,5);use(1,5);use(2,ch[5]>2&&!ch[1]?1:5,5,1);wall(5,100)}
 if(([12,16].includes(w)||w===13&&cart[5].p?.hp<=380)&&!hp[3]&&hp[1]&&hp[2]&&Math.max(x[1],x[2])<5.55&&Math.min(x[1],x[2])<4.95&&ch[1]<2&&ch[2]<2){
  if(!b.upper)b.upper=hp[1]+130*x[1]<hp[2]+130*x[2]?1:2
  use(0,b.upper);use(3,b.upper)
  if(!b.lower||!hp[4]||!hp[5])use(2,b.upper)
 }
 // Emergency rail evacuation when another lane is clear.
 for(const i of [0,1,2,3,4]){
  const m=cart[i],r=m.r,other=safe(i)
  if(!m.p||w===14)continue
  const danger=j=>en.some(z=>!z.jet&&z.r===j&&z.x>=m.c-.21&&z.x<m.c+(m.p.hp>130?.39:.78)+.2*(velocity(z)-.185)&&z.chill<=3)
  if(danger(dir[i])){
    const spare=other||[1,2,3,4,5].filter(j=>j>=m.min&&j<=m.max&&!danger(j)).sort((a,b)=>x[b]-x[a])[0]
    if(spare&&(m.p.hp<(m.c===1?50:120)||hp[dir[i]]>85||m.c===2&&(w===13||w===12&&hp[dir[i]]<=60)&&m.p.hp<220))dir[i]=spare
  }
 }
 return dir
}




export function setup(ctx){
 let yard,controller,projectiles
 const phase=new WeakMap()
 function watch(className,methodName,fn){
  try{ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:z,args,callNext}){
   const result=callNext()
   if(live&&(className==="ProjectileManager"||state?.w===14))fn(z,args?.[0])
   return result
  }})}catch(e){console.warn("[GhostPilot]",methodName,String(e))}
 }
 watch("ProjectileManager","onLoad",g=>{projectiles=g})
 watch("GargantuarZombie","playSmashAnm",z=>phase.set(z,false))
 watch("EightiesGargantuarZombie","onSmashing",z=>phase.set(z,true))
 watch("EightiesGargantuarZombie","specialGargantuarAnimationListener",(z,event)=>{
  if(event?.name==="swing")phase.set(z,false)
  if(event?.name==="smash")phase.set(z,true)
 })
 let live=true,board,belt,state,errors=0
 const names={P:"peashooter",F:"firepeashooter",G:"ghostpepper",K:"kernelpult",C:"celerystalker",N:"tallnut"}
 ctx.events.onDispose(()=>{live=false;board=belt=state=null})
 function after(className,fn){
  ctx.unsafe.hooks.wrapMethod({className,methodName:"update",handler({thisArg:g,callNext,args}){
   const result=callNext()
   if(live)try{fn(g,args?.[0])}catch(e){if(errors++<5)console.error("[GhostPilot]",String(e))}
   return result
  }})
 }
 try{after("FrontYard",g=>{yard=g})}catch(e){console.warn("[GhostPilot] using level music schedule")}
 after("Square",g=>{board=g.inLawnLnCs})
 after("Conveyor",(g,dt)=>{
  belt=g
  if(controller?.cowboyMinigameWaiting)tick(controller,dt)
 })
 after("levelController",tick)
 function tick(g,delta){
  const d=g.levelDefinition,w=Number(g.currentWave),waiting=g.cowboyMinigameWaiting
  if(!g.isCowboyMinigame||!g.gameStarted||g.gameWon||g.gameLost||g.gameOver||g.paused||
    d?.FirstIntroNarrative!=="GHOSTPEPPER_B_INTRO"||+d.LevelNumber!==2||!board?.[4]?.[8]||!belt||!births[w])return
  controller=g
  const dt=typeof delta==="number"&&delta>0?Math.min(delta,.1):1/60

  if(!state||state.w!==w||(!state.waiting&&waiting)){
   state={g,board,w,t:0,waiting,settled:0,tries:0,bot:{},sum:0}
  }
  const s=state
  const carts=rails.map(([c,min,max],i)=>{
   for(let r=min;r<=max;r++){
    const cell=board[r-1][c-1],cart=cell.cart
    if(cart){const plant=cell.getAllPlants()[0];return {i,c,r,min,max,cell,cart,p:plant?{hp:plant.health??plant.hp??0}:null}}
   }
  })
  if(!waiting&&carts.some(m=>!m))return
  const origin=board[0][0].node?.worldPosition?.x??0
  const pitch=(board[0][1].node?.worldPosition?.x??origin)-origin
  const seen=new Set(),en=[]
  function add(z,r){
   if(!z||seen.has(z)||z.dead||z.hypnotized||z.displayed||!(r>=1&&r<=5))return
   seen.add(z)
   const h=Number(z.health)||0
   const actual=z.totalHealth?.()
   const total=actual>0?actual:h+(z.armors||[]).reduce((v,a)=>v+(a.health||0),0)+(z.extraHealth?.()||0)
   if(total<=0)return
   const type=String(z.Zombie_Type||"").toLowerCase()
   const giant=type.includes("gargantuar")||z.toughness>=3000
   const jet=type.includes("jetpack")||(w===9&&r===5)||(w===10&&r===2)||(w===13&&r===3)||w===15
   const x=Number.isFinite(z.worldPositionX)&&pitch?1+(z.worldPositionX-origin)/pitch:1+(z.cIndex??8)
   const anim=String(z.body?.currentAnimationName||"")
   const smash=giant&&(/smash/i.test(anim)&&z.switching||z.switching&&!/throw/i.test(anim))
   let contact,recovery,waveX
   if(giant&&w===14&&!waiting){
    const nut=carts[5]?.cell.getAllPlants()[0]
    if(!smash)phase.delete(z)
    const struck=phase.get(z)===true
    if(!struck)state.impact=null
    else state.impact??=state.t
    const elapsed=state.t-(state.impact??state.t)
    const lane=board[r-1][0].inLane
    const pool=projectiles?.prjPool??lane?.prjPool?.()??[]
    for(const shot of pool){
     if(!shot||shot.dead||!(shot.linearVelocity?.x<0))continue
     if(shot.inLane&&shot.inLane!==lane)continue
     const px=shot.worldPositionX??shot.node?.worldPosition?.x
     if(Number.isFinite(px)&&pitch)waveX=Math.max(waveX??-Infinity,1+(px-origin)/pitch)
    }
    // Projectile creation is asynchronous. Allow launch time before checking clearance.
    recovery=struck&&elapsed>=(waveX==null?.28:.04)
    if(nut&&carts[5].r===r&&nut.bodyRec&&z.plantDetectorRec?.judgeCrossRec)
      contact=z.plantDetectorRec.judgeCrossRec(nut.bodyRec)
    else contact=false
   }
   en.push({contact,recovery,waveX,baseSpeed:z.objdataOwnOrg?.WalkSPS||(type.endsWith("_imp")?.22:undefined),rate:walkRate(w,yard?.currentJam,z.objdataOwnOrg),h,a:Math.max(0,total-h),x,r,giant,jet,smash,chill:10*Math.max(z.butterStun||0,z.stunned||0)})
  }
  // Imps can be ignored by the wave manager. Read occupied lanes first.
  if(!waiting||w===14){
  for(let r=1;r<=5;r++)for(const z of board[r-1][0].inLane?.zombiePool?.()||[])add(z,r)
  for(const z of g._ZombiesInThisWave||[])add(z,1+(z.inLnC?.lIndex??z.lIndex))
  }
  const move=(m,to)=>{
   if(!to||to===m.r||to<m.min||to>m.max)return false
   if(to<m.r)m.cart.moveUp()
   else m.cart.moveDown()
   return true
  }
  if(waiting){
   const [k,id,fixed]=births[w],boss=en.find(z=>z.giant)
   const matches=c=>String(c?.Type||c?.ca?.Type||"").toLowerCase().includes(names[k])
   const card=belt.getCards().find(matches)
   if(!card)return
   if(w===14&&!boss)return
   const row=fixed||boss.r
   const requested=standby[w].slice()
   if(w===14){
    for(let i=0;i<5;i++){
     const m=carts[i]
     if(m&&m.r===row)requested[i]=row===m.max?row-1:row+1
    }
    requested[5]=row;requested[6]=row===4?1:4}
   if(w===15){requested[6]=4;requested[7]=5}
   if(w===16){requested[6]=4;requested[7]=5}
   if(id>=0)requested[id]=row
   let moved=false
   for(const m of carts)if(m&&move(m,requested[m.i]))moved=true
   if(moved&&++s.sum<20){s.settled=0;return}
   if(id>=0&&carts[id]?.r!==row)return
   if(w===14&&(carts.slice(0,5).some(m=>!m||m.r===row)||carts[5]?.r!==row))return
   if(++s.settled<2)return
   const target=w===2&&s.tries>=12?board[3][7]:id>=0?carts[id].cell:board[row-1][w===16?2:7]
   if(target.getAllPlants().length||target.plantSpawning)return
   const ui=target.UIInGame
   if(!ui||ui.paused||ui.indexLocked)return
   if((s.retry=(s.retry||0)-dt)>0)return
   if(ui.index===8&&ui.currentCF&&(ui.currentCF===card||matches(ui.currentCF))){
    s.retry=.3
    s.tries++
    target.PlaceUIPlant()
    return
   }
   if(!card.ca||card.ca.locked||card.ca.cooling)return
   s.retry=.15
   if(ui.currentFreeCF===card&&ui.index!==8&&ui.tryChangingIndex)ui.tryChangingIndex(8)
   else belt.chooseCard(card,card.ca)
   return
  }
  s.waiting=false
  if(!en.length)return
  const want=control(w,s.t,carts,en,s.bot,{jam:yard?.currentJam})
  s.t+=dt
  for(const m of carts)if(m.p)move(m,want[m.i])
 }
}
