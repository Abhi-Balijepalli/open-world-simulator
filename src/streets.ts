import roads from '../data/streets.json' with {type:'json'}
import trails from '../data/paths.json' with {type:'json'}
import { grid, clamp, type Block } from './world.ts'

type Point={x:number,z:number}
type Segment={a:Point,b:Point,name:string,width:number}
const project=([lat,lon]:number[])=>grid(lat,lon)
export const streets=(roads as [string,number,number[][]][]).map(([name,width,points])=>({
  name,width:clamp(width || 9,4,32),points:points.map(project)
}))
export const paths=(trails as number[][][]).map(points=>points.map(project))
export const streetNames=[...new Set(streets.map(s=>s.name))].sort()
const index=new Map<number,Segment[]>()
function visit(x:number,z:number,d:number,fn:(id:number)=>void){
  for(let i=Math.floor((x-d)/100);i<=Math.floor((x+d)/100);i++)
    for(let j=Math.floor((z-d)/100);j<=Math.floor((z+d)/100);j++)fn(i*1000+j)
}
for(const road of streets) {
  const {name,width,points}=road
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    const segment={a,b,name,width}
    visit((a.x+b.x)/2,(a.z+b.z)/2,Math.max(Math.abs(b.x-a.x),Math.abs(b.z-a.z))*.5+width*.5,id=>{
      if(!index.has(id))index.set(id,[])
      index.get(id)!.push(segment)
    })
  }
}
export function nearby(x:number,z:number,r=75){
  let best=r,name='',clearance=Infinity
  visit(x,z,r,id=>{
    for(const s of index.get(id)??[]){
      const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z
      const u=clamp(((x-s.a.x)*dx+(z-s.a.z)*dz)/(dx*dx+dz*dz||1),0,1)
      const distance=Math.hypot(x-s.a.x-u*dx,z-s.a.z-u*dz)
      if(distance<best){name=s.name;best=distance}
      clearance=Math.min(clearance,distance-s.width/2)
    }
  })
  return {name,clearance}
}
// A conservative bounding circle keeps generated towers out of the surveyed carriageways.
export function fitBlock(b:Block){
  const r=Math.hypot(b.w,b.d)/2
  let best=nearby(b.x,b.z,r+2).clearance-2
  if(best>=r)return [b]
  let x=b.x,z=b.z
  for(const dx of [-12,0,12])for(const dz of [-12,0,12]){
    const limit=nearby(b.x+dx,b.z+dz,r+2).clearance-2
    if(limit>best){best=limit;x=b.x+dx;z=b.z+dz}
  }
  if(best<8)return []
  const ratio=Math.min(best/r,.7)
  return [{x,z,w:b.w*ratio,d:b.d*ratio,h:b.h*(.55+.45*ratio)}]
}

export function drawStreets(c:CanvasRenderingContext2D,map:boolean){
  c.save()
  c.lineCap='round';c.lineJoin='round'
  function trace(points:Point[]){
    c.moveTo(points[0].x,points[0].z)
    for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].z)
  }
  c.beginPath()
  for(const p of paths)trace(p)
  c.strokeStyle=map?'#526865':'#b6ae9d';c.lineWidth=map?3:2.4;c.stroke()
  for(const curb of [true,false]){
    for(const {points,width} of streets){
      c.strokeStyle=map?(curb?'#283942':width>=13?'#94aeb2':'#617d88'):curb?'#c4bcac':'#45484a'
      c.lineWidth=width+(curb?5:0)
      c.beginPath();trace(points);c.stroke()
    }
  }
  if(!map){
    c.beginPath()
    for(const s of streets)if(s.width>11)trace(s.points)
    c.strokeStyle='#f5d086';c.lineWidth=.65;c.setLineDash([7,5]);c.stroke()
  }
  c.restore()
}
// Texture coordinates and chart cache both cover this square in grid meters.
export const sheet={x:-3100,z:-2700,size:7000}
export function surface(c:CanvasRenderingContext2D,map:boolean){
  const {x,z,size}=sheet
  c.save()
  c.scale(c.canvas.width/size,c.canvas.height/size)
  c.translate(-x,-z)
  c.fillStyle=map?'#182c35':'#8d877c'
  c.fillRect(x,z,size,size)
  c.fillStyle=map?'#24564a':'#6a7948'
  c.beginPath()
  for(const [lat,lon] of [[47.618,-122.3556],[47.6235,-122.3556],[47.6235,-122.3477],[47.6201,-122.3477],[47.618,-122.3517]]){
    const p=grid(lat,lon);c.lineTo(p.x,p.z)
  }
  c.closePath();c.fill()
  drawStreets(c,map)
  c.restore()
}
