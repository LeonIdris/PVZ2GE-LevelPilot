const id=x=>String(x??'').trim().toLowerCase().replace(/^rtid\(([^@)]+)@currentlevel\)$/,'$1')
const type=c=>c?.Type||c?.ca?.Type
const usable=c=>!!c?.ca&&id(type(c))==='gravebustert'
const matches=g=>+g?.levelDefinition?.LevelNumber===29&&g.levelDefinition.Name==='[DARKAGES_LEVEL_NAME]'&&g.levelDefinition.StageModule==='RTID(DarkStage@LevelModules)'
export function setup(ctx){
 let live=true,board,belt,s,errors=0
 ctx.events.onDispose(()=>{live=false;board=belt=s=null})
 function hook(className,run){
  ctx.unsafe.hooks.wrapMethod({className,methodName:'update',handler({thisArg,args,callNext}){
   const out=callNext()
   if(live)try{run(thisArg,args?.[0])}catch(e){if(errors++<4)console.error('[Dark29]',e)}
   return out
  }})
 }
 hook('Square',a=>board=a.inLawnLnCs)
 hook('Conveyor',a=>belt=a)
 hook('levelController',tick)
 function log(event,data){
  try{
   s.log.push([s.g.currentWave,+s.t.toFixed(2),event,data])
   if(s.log.length>180)s.log.shift()
   globalThis.localStorage.setItem('Dark29.v1.latest','DARK29BEGIN'+JSON.stringify(s.log)+'DARK29END')
  }catch{}
 }
 function legal(cell,card){
  const t=cell?.tombstone
  return t&&id(t.Tombstone_Type)==='gravestone_spawn'&&!t.dead&&!t.hidden&&!cell.plantSpawning&&
    !cell.getAllPlants().length&&cell.putPlantTypeAvailable(true,type(card),true,false)
 }
 function tick(g,dt){
  if(!matches(g)){s=null;return}
  if(g.gameLost||g.gameWon||g.gameOver){
   if(s?.g===g)log('end',g.gameWon?'won':g.gameLost?'lost':'closed')
   s=null;return
  }
  if(!g.gameStarted||g.paused||!board?.[4]?.[8]||!belt)return
  const ui=board[0][0].UIInGame
  if(!ui||ui.paused||ui.indexLocked)return
  if(s?.g!==g||s.board!==board||s.belt!==belt||g.currentWave<s.wave){
   s={g,board,belt,log:[],wave:-1,t:0,next:0,blocked:new Map()}
   log('start',g.difficulty)
  }
  if(g.currentWave!==s.wave){
   s.wave=g.currentWave;s.t=0;s.next=0;s.blocked.clear();s.seen=-1
  }
  s.t+=Math.min(.25,dt||.016)
  if(s.t<s.next)return
  s.next=s.t+.05
  const cards=belt.getCards().filter(usable)
  if(s.pending){
   const {cell,card,tomb,pos,wave}=s.pending
   s.pending=null
   if(ui.index===8&&ui.currentFreeCF===card){
    try{
     if(wave===s.wave&&cards.includes(card)&&id(type(ui.currentCF))==='gravebustert'&&
        cell.tombstone===tomb&&legal(cell,card)){
      cell.PlaceUIPlant()
      s.blocked.set(cell,s.t+.8)
      log('place',[pos,ui.index===-1||!!cell.plantSpawning])
     }
    }finally{if(ui.index===8&&ui.currentFreeCF===card)ui.tryChangingIndex(-1)}
    return
   }
  }
  if(ui.index!==-1||belt.node?.activeInHierarchy===false)return
  const targets=[]
  for(let c=0;c<9;c++)for(let r=0;r<5;r++){
   const cell=board[r][c],tomb=cell.tombstone
   if(tomb&&id(tomb.Tombstone_Type)==='gravestone_spawn'&&!tomb.hidden&&!tomb.dead)
    targets.push({cell,tomb,pos:10*r+c+11})
  }
  if(s.seen!==targets.length){
   s.seen=targets.length;log('targets',targets.map(t=>t.pos))
  }
  const card=cards[0]
  if(!card)return
  const pick=targets.find(({cell})=>!(s.blocked.get(cell)>s.t)&&legal(cell,card))
  if(!pick)return
  if(ui.currentFreeCF===card)ui.tryChangingIndex(8)
  else belt.chooseCard(card,card.ca)
  if(ui.index===8&&ui.currentFreeCF===card)s.pending={...pick,card,wave:s.wave}
 }
}
