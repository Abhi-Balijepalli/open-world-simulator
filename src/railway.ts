import { CatmullRomCurve3, Vector3, MathUtils } from 'three'
import { grid, terrainHeight } from './world.ts'

// Center between the two main tracks. Nominal east/south meters on the NAIP
// export, measured at the ballast, extending the straight tangent into the yard.
// These are scenery control points, not a timetable or authoritative rail data.
const center = [
  [-1660,-818],[-1060,-132],[-920,30],[-760,213],[-620,374],
  [-520,489],[-480,530],[-440,567],[-380,620],[-300,691],[-220,761],
  [-160,814],[-100,864],[-40,911],[0,945],[35,971],[78,997],
  [149,1024],[193,1047],[244,1086],[290,1126],[365,1184],[429,1213],
]
export const railGauge = 1.435
export const carLength = 17
export const cars = 13
export const lineSpeed = 13.2

// Sample once, at meter spacing. Both rails, wheels and crossing sensors use
// the same distance axis, so shortening a curve doesn't desynchronize them.
function survey() {
  const curve = new CatmullRomCurve3(center.map(([east,south])=>{
    const {x,z}=grid(47.6205-south/111200,-122.3493+east/75000)
    return new Vector3(x,0,z)
  }))
  curve.arcLengthDivisions = 1024
  const points=curve.getSpacedPoints(Math.round(curve.getLength()))
  const floor=points.map(p=>terrainHeight(p.x,p.z))
  let crossing=0
  const frames=points.map(({x,z},i)=>{
    const a=points[Math.max(i-1,0)], b=points[Math.min(i+1,points.length-1)]
    const dx=b.x-a.x,dz=b.z-a.z, length=Math.hypot(dx,dz)
    const c=dz/length, s=dx/length
    // Smooth the instrument noise while keeping the railhead above the ballast.
    let h=0
    for(let j=-3;j<=3;j++) h+=floor[MathUtils.clamp(i+j,0,floor.length-1)]
    const y=Math.max(floor[i]-.04, h/7)+.18
    if (Math.abs(z-308+(x+654)*.34)<.6 && Math.abs(x+654)<40) crossing=i
    return {x,y,z,c,s}
  })
  return {frames,crossing}
}

const {frames,crossing}=survey()
export const railLength=frames.length-1
export const broadCrossing=crossing
export function railAt(d:number, lateral=0) {
  const k=MathUtils.clamp(d,0,railLength-.00001)
  const i=Math.floor(k), w=k-i
  const a=frames[i], b=frames[i+1]
  const c=a.c+(b.c-a.c)*w, s=a.s+(b.s-a.s)*w
  return {
    x:a.x+(b.x-a.x)*w+c*lateral,
    z:a.z+(b.z-a.z)*w-s*lateral,
    y:a.y+(b.y-a.y)*w, c,s
  }
}

// Distance to Broad St, measured in the train's direction. Start with a
// southbound train approaching the crossing. A car enters only on its track.
const loopSeconds = (railLength + cars * carLength + 300) / lineSpeed
export function trainHead(seconds:number, direction:1|-1) {
  const offset = direction===1 ? broadCrossing : railLength-broadCrossing
  const phase = seconds - 8 - (direction===1?0:loopSeconds/2)
  const t = (phase + (offset+150)/lineSpeed + loopSeconds) % loopSeconds
  return direction===1 ? t*lineSpeed-150 : railLength-(t*lineSpeed-150)
}
export function crossingState(t:number) {
  let closure=0,warning=false
  for(const dir of [1,-1] as const){
    const nose=(trainHead(t,dir)-broadCrossing)*dir+carLength/2
    const tail=nose-cars*carLength
    const time=Math.min(nose/lineSpeed+11, 5-tail/lineSpeed)
    warning ||= time>0
    closure=Math.max(closure,MathUtils.smoothstep(time,1.6,4.6))
  }
  return {closure, warning}
}
