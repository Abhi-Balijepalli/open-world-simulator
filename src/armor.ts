import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {part} from './scenery'

export function armor(camera:T.Camera){
  const alloy=(color:number,metalness=.45)=>new T.MeshStandardMaterial({color,metalness,roughness:.33,flatShading:true})
  const dark=alloy(0x162331),joint=alloy(0x080f1c),steel=alloy(0x798d98),shell=alloy(0xe6e4d8),bronze=alloy(0xff6b19,.23)
  const light=new T.MeshBasicMaterial({color:0x80fff1})
  const core=new T.MeshBasicMaterial({color:0xeaffff})
  const suit=new T.Group(),hands=new T.Group()
  camera.add(suit,hands)
  function plate(p:T.Group,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=.045){
    return part(p,new RoundedBoxGeometry(w,h,d,1,r),m,x,y,z)
  }
  const band=(p:T.Group,m:T.Material,y:number,top:number,base:number,h:number,z=0)=>{
    const a=part(p,new T.CylinderGeometry(top,base,h,8),m,0,y,z)
    a.scale.z=.72
    return a
  }
  band(suit,dark,0,.21,.19,.32)
  for(let i=0;i<4;i++)band(suit,i===0?steel:joint,i*.068,.19+i*.013,.18+i*.013,.06)
  band(suit,dark,.394,.354,.206,.38)
  band(suit,steel,.58,.23,.324,.077)
  band(suit,joint,.647,.12,.14,.106)
  plate(suit,dark,0,.804,0,.34,.356,.377,.115)
  plate(suit,shell,0,.88,-.016,.352,.236,.397,.089)
  plate(suit,dark,0,.862,.176,.21,.128,.054)
  plate(suit,light,0,.834,.21,.13,.016,.014)
  plate(suit,steel,0,.747,.177,.205,.045,.045)
  plate(suit,joint,0,.413,.201,.282,.305,.117)
  for(const [r,m] of [[.126,steel],[.105,dark],[.082,light],[.059,joint],[.041,core]] as const){
    part(suit,new T.CylinderGeometry(r,r,.025,6),m,0,.422,.33-r*.47).rotation.x=Math.PI/2
  }
  const plumes:T.Mesh[]=[]
  for(const s of [-1,1]){
    plate(suit,dark,.163*s,.794,0,.067,.153,.149)
    plate(suit,bronze,.167*s,.844,.072,.048,.085,.07)
    plate(suit,shell,.228*s,.43,.152,.13,.356,.134).rotation.z=-s*.38
    plate(suit,bronze,.192*s,.464,.223,.041,.218,.032).rotation.z=-s*.38
    plate(suit,dark,.116*s,.18,.16,.09,.17,.07).rotation.z=-s*.44
    plate(suit,light,.115*s,.17,.2,.016,.1,.012).rotation.z=-s*.44
    const arm=new T.Group()
    suit.add(arm)
    arm.position.set(s*.37,.49,0)
    arm.rotation.z=s*.31
    band(arm,joint,-.29,.11,.085,.64)
    band(arm,shell,.008,.11,.175,.17)
    band(arm,bronze,-.09,.179,.171,.037)
    band(arm,dark,-.13,.17,.152,.056)
    band(arm,steel,-.216,.12,.098,.11)
    band(arm,shell,-.46,.14,.09,.253)
    plate(arm,dark,0,-.474,.069,.115,.206,.059)
    plate(arm,light,0,-.46,.105,.029,.128,.014)
    plate(arm,joint,0,-.675,0,.142,.18,.144)
    const leg=new T.Group()
    suit.add(leg)
    leg.position.set(s*.146,-.094,0)
    leg.rotation.z=s*.124
    leg.rotation.x=s*.098-.12
    band(leg,joint,-.409,.127,.102,.852)
    band(leg,steel,-.217,.16,.124,.297)
    plate(leg,dark,0,-.211,.074,.155,.259,.088)
    band(leg,dark,-.455,.134,.136,.121)
    band(leg,shell,-.68,.147,.095,.296,.031)
    plate(leg,dark,0,-.685,.108,.141,.272,.101)
    plate(leg,bronze,0,-.64,.165,.088,.04,.012)
    plate(leg,joint,0,-.91,-.013,.193,.17,.319)
    for(const [p,y,r] of [[leg,-1,.084],[arm,-.775,.056]] as const){
      band(p,light,y,r,r,.037)
      for(let i=0;i<3;i++){
        const plume=part(p,new T.ConeGeometry(r*(1+i*.7),1,9),new T.MeshBasicMaterial({
          color:i===0?0xffffff:0x25ffe6,transparent:true,opacity:[.94,.39,.105][i],
          blending:T.AdditiveBlending,depthWrite:false
        }),0,y)
        plume.rotation.z=Math.PI
        plume.userData={y,length:(p===arm?.24:.45)*(1+i*.5)}
        plumes.push(plume)
      }
    }
    const wrist=new T.Group()
    hands.add(wrist)
    wrist.position.set(s*.49,-.386,-.75)
    wrist.rotation.set(.37,-s*.39,s*-.15)
    plate(wrist,shell,0,0,0,.255,.21,.68)
    plate(wrist,dark,0,.087,0,.194,.12,.56)
    plate(wrist,steel,0,.125,-.23,.205,.068,.104)
    plate(wrist,light,0,.151,.02,.126,.012,.282)
    for(let i=0;i<4;i++)plate(wrist,joint,0,.16,i*.065-.072,.135,.012,.012)
    plate(wrist,joint,0,0,-.438,.194,.14,.243)
    for(let i=0;i<4;i++)plate(wrist,steel,i*.049-.074,.025,-.571,.045,.104,.132)
    if(s===1){
      part(wrist,new T.CylinderGeometry(.075,.075,.39,10),dark,0,.192,-.315).rotation.x=Math.PI/2
      plate(wrist,light,0,.267,-.314,.021,.016,.255)
    }
  }
  return (t:number,first:boolean,boost:boolean,tool:number,shot:number)=>{
    suit.visible=!first;hands.visible=first
    light.color.set([0x66fff1,0xffac54,0x84baff][tool])
    suit.position.set(0,-1.03+Math.sin(t*2)*.031,-5.85)
    suit.rotation.x=boost?1.09:.075
    hands.position.set(0,Math.sin(t*2)*.006,shot*.085)
    plumes.forEach(m=>{
      m.scale.y=m.userData.length*(.96+.1*Math.sin(t*40))*(boost?2:1)
      m.position.y=m.userData.y-m.scale.y/2
    })
  }
}
