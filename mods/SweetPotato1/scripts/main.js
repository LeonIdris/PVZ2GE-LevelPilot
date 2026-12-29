const potato = 'sweetpotato'
const type = k => String(k||'').replace(/^RTID\(([^@]+)@.*$/, '$1').toLowerCase()
function match(l) {
 const n=+l?.LevelNumber
 return n===1 && l.Name==='[EPIC_PLANT_LEVEL_NAME]' && l.PlantToIntroduce===potato &&
    l.StageModule==="RTID(EightiesStage@LevelModules)" ? n : 0
}
export function setup(ctx) {
 let live=true, board, npc, s
 ctx.events.onDispose(()=>{live=false})
 function watch(className,fn,methodName='update') {
  ctx.unsafe.hooks.wrapMethod({className,methodName,handler({thisArg:a,args,callNext}){
   const result=callNext()
   if(live)try{fn(a,args?.[0])}catch(e){if(!s?.warned){console.warn('[SweetPotato1]',className,String(e));if(s)s.warned=true}}
   return result
  }})
 }
 watch('Square',a=>board=a.inLawnLnCs)
 watch('NPC_Controller',a=>npc=a,'onLoad')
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
  s.at=now
  const ui=board?.[0]?.[0]?.UIInGame
  if(a.gameLost||a.gameWon||a.gameOver){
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
  }

  steer(board,s,a.gamedTime??now/1000)
 })
}
function steer(board,s,time){
 const at=r=>board[r-1]?.[2]
 const row=[2,4,3].find(r=>at(r)?.cart)
 if(!row)return
 const cart=at(row).cart
 const carrying=at(row).getAllPlants(false).some(q=>type(q.Plant_Type)===potato)
 if(!carrying)return
 const x0=at(2).node.worldPosition.x,dx=board[1][3].node.worldPosition.x-x0
 if(!(dx>0))return
 // Avoid stopping in lane 3: there is no scoring spikeweed there.
 let target=s.target??2
 if(row!==3){
  const edge=r=>{
   let first=Infinity
   for(const z of at(r).inLane.zombiePool()){
    if(z.dead||z.hypnotized||z.displayed||z.changeLaneTween||!type(z.Zombie_Type).includes('chicken'))continue
    const x=3+(z.worldPositionX-x0)/dx
    if(x>2.1&&x<6.7)first=Math.min(first,x)
   }
   return first
  }
  const own=edge(row===2?1:5),other=edge(row===2?5:1)
  target=row
  // Give the attraction update a frame before serving the opposite side.
  if(other<Infinity&&time>=(s.hold??0)&&
     (own===Infinity||other+.32<own||other<4.35&&time-(s.arrived??-1)>.12))target=6-row
  s.target=target
 }
 for(let r=row;r!==target;){
  const step=r<target?1:-1,next=r+step,dest=at(next)
  if(!dest?.rail||dest.cart||dest.occupied||!cart.canMoveToLnC?.(dest))return
  if(step===1)cart.moveDown()
  else cart.moveUp()
  if(dest.cart!==cart)return
  r=next
 }
 if(row!==target){s.hold=time+.06;s.arrived=time}
}
