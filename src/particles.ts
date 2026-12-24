import {ground,land,random} from './world.ts'
export type Material='concrete'|'glass'|'dust'|'spray'|'spark'|'bubble'
export type Particle={
  x:number,y:number,z:number,vx:number,vy:number,vz:number,
  size:number,age:number,life:number,kind:Material,spin:number,sleep:boolean
}
// Mass in kg, quadratic drag coefficient including cross-section in air.
const properties:Record<Material,[number,number,number]>={
  concrete:[75,.11,.27], glass:[1.2,.032,.38], dust:[.001,.00032,0],
  spray:[.005,.00012,0], spark:[.02,.00003,.44], bubble:[.001,.00005,0]
}
export function integrate(q:Particle,dt:number){
  q.age+=dt
  if(q.sleep)return
  const [mass,drag,bounce]=properties[q.kind]
  const wet=q.y<0
  const speed=Math.hypot(q.vx,q.vy,q.vz)
  const decay=1/(1+drag*(wet?820:1)*speed*dt/mass)
  q.vx*=decay;q.vz*=decay
  const acceleration=q.kind==='bubble'?5:q.kind==='dust'?.52:wet?-5.8:-9.81
  q.vy=q.vy*decay+acceleration*dt
  q.x+=q.vx*dt;q.z+=q.vz*dt;q.y+=q.vy*dt
  if((q.kind==='bubble'&&q.y>=0)||(q.kind==='spray'&&q.y<=0))q.age=q.life
  const floor=(land(q.x,q.z)?ground:-100)+q.size*.5
  if(q.y<=floor && q.vy<0){
    q.y=floor;q.vy*=-bounce;q.vx*=.58;q.vz*=.58;q.spin*=.56
    if(q.vy<.7)q.sleep=true
  }
}
export function emitter(capacity=1800){
  const rand=random(506),pool:Particle[]=[]
  let cursor=0
  function emit(kind:Material,x:number,y:number,z:number,count:number,power:number){
    const [mass]=properties[kind]
    for(let i=0;i<count;i++){
      const a=rand()*Math.PI*2
      const v=(.15+rand()*.85)*power*Math.min(1.4,Math.pow(10/mass,.2))
      const size=({concrete:1.5,glass:.4,dust:4,spray:.36,spark:.16,bubble:.12})[kind]*(.4+rand())
      const life=({concrete:24,glass:9,dust:4,spray:3,spark:1,bubble:5})[kind]*(.65+rand()*.7)
      pool[cursor]={x,y,z,vx:Math.cos(a)*v,vz:Math.sin(a)*v,vy:v*(rand()-.24+(kind==='spray'?.83:0)),age:0,life,kind,size,spin:rand()*6-3,sleep:false}
      cursor=(cursor+1)%capacity
    }
  }
  return {emit,pool}
}
