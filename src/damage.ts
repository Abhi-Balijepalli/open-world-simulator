import * as T from 'three'
import {ground,type Player} from './world'
import {box,type Building} from './scenery'

export function damage(scene:T.Scene,buildings:Building[]){
  const boxes=buildings.map(b=>new T.Box3(
    new T.Vector3(b.x-b.w/2,ground,b.z-b.d/2),
    new T.Vector3(b.x+b.w/2,ground+b.h,b.z+b.d/2)))
  const fragments=Array.from({length:64},()=>{
    const mesh=box(scene,0x88786e,0,0,0,3,4,5)
    mesh.visible=false
    return {mesh,v:new T.Vector3()}
  })
  let next=0
  const ray=new T.Ray(),hit=new T.Vector3()
  const original=buildings.map(b=>b.pieces.map(([mesh,id])=>{const m=new T.Matrix4();mesh.getMatrixAt(id,m);return m}))
  function set(i:number,hp:number){
    const b=buildings[i]
    b.hp=hp
    b.pieces.forEach(([mesh,id],k)=>{
      const m=original[i][k].clone()
      const shrink=hp/3
      m.elements[13]=ground+(m.elements[13]-ground)*shrink
      m.scale(new T.Vector3(hp?1:0,shrink,hp?1:0))
      mesh.setMatrixAt(id,m)
      mesh.instanceMatrix.needsUpdate=true
    })
    boxes[i].max.y=ground+b.h*hp/3
  }
  function impact(i:number,hits:number){
    const b=buildings[i]
    const y=boxes[i].max.y
    set(i,Math.max(0,b.hp-hits))
    for(let n=0;n<24;n++){
      const {mesh,v}=fragments[next++%fragments.length]
      mesh.visible=true
      mesh.position.set(b.x+(Math.random()-.5)*b.w,y,b.z+(Math.random()-.5)*b.d)
      v.set(Math.random()*60-30,Math.random()*25,Math.random()*60-30)
    }
    return b.hp?'Structure • '+Math.round(100*b.hp/3)+'% intact':'Structure destroyed'
  }
  return {
    use(camera:T.Camera,tool:number){
      ray.origin.copy(camera.position);camera.getWorldDirection(ray.direction)
      let nearest=1800,index=-1
      for(let i=0;i<boxes.length;i++){
        if(!buildings[i].hp || !ray.intersectBox(boxes[i],hit))continue
        const d=ray.origin.distanceTo(hit)
        if(d<nearest){nearest=d;index=i}
      }
      if(index<0)return 'No structure in range'
      if(tool===2)return Math.round(nearest)+' m  •  '+Math.round(buildings[index].hp/3*100)+'% intact'
      return impact(index,tool===1?3:1)
    },
    collide(p:Player,previous:T.Vector3){
      hit.set(p.x,p.y,p.z)
      for(let i=0;i<boxes.length;i++){
        if(!buildings[i].hp||!boxes[i].containsPoint(hit))continue
        if(p.speed>200)return impact(i,3)
        if(previous.y>=boxes[i].max.y)p.y=boxes[i].max.y+.1
        else {p.x=previous.x;p.z=previous.z}
        p.speed=0
        break
      }
    },
    tick(dt:number){
      for(const {mesh,v} of fragments){
        if(!mesh.visible || mesh.position.y<=ground+2)continue
        v.y-=9.81*dt;mesh.position.addScaledVector(v,dt)
        mesh.rotation.x+=dt;mesh.rotation.z+=dt*.76
      }
    },
    reset(){
      buildings.forEach((b,i)=>{if(b.hp<3)set(i,3)})
      fragments.forEach(f=>f.mesh.visible=false)
    }
  }
}
