import * as T from 'three'
import {box,part} from './scenery'
import {random} from './world'

const noise=`
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
 vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){return noise(p)*.5+noise(p*2.2)*.25+noise(p*4.1)*.15+noise(p*9.)*.1;}
`
function surface(sky:boolean){
  return new T.ShaderMaterial({
    side:T.DoubleSide,depthWrite:!sky,
    uniforms:{time:{value:0}},
    vertexShader:`varying vec3 pos;
    void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:`varying vec3 pos;
    uniform float time;
    ${noise}
    void main(){
      vec3 d=normalize(pos-cameraPosition);
      vec3 sun=normalize(vec3(-.62,.17,1.));
      float s=max(0.,dot(d,sun));
      vec3 haze=vec3(1.,.795,.637);
      vec3 c;
      ${sky?`
      float h=max(0.,d.y);
      c=mix(haze,vec3(.31,.59,.76),1.-exp(-h*4.6));
      c=mix(c,vec3(.031,.17,.31),smoothstep(.22,1.,h)+.2*cameraPosition.y/18000.);
      vec2 uv=d.xz/(h+.03)*vec2(1.5,3.);
      float cloud=smoothstep(.48,.73,fbm(uv+fbm(uv*2.)))*smoothstep(.01,.2,h);
      c=mix(c,vec3(1.,.894,.82),cloud*.72);
      c+=vec3(.36,.205,.092)*pow(s,14.)+vec3(.54,.46,.28)*pow(s,320.);
      c=mix(c,vec3(1.,1.,.94),smoothstep(.99980,.99984,s));
      if(d.y<0.) c=mix(c,vec3(.22,.37,.46),smoothstep(0.,.18,-d.y));
      `:`
      vec2 uv=pos.xz*vec2(.085,.43);
      float n=fbm(uv+time*.65);
      float shine=pow(max(0.,dot(normalize(vec3(d.x,-d.y,d.z)),sun)),55.);
      c=mix(vec3(.055,.245,.31),vec3(.39,.61,.7),n*.6+pow(1.-abs(d.y),5.)*.56);
      c+=shine*vec3(1.,.72,.42)*(.4+smoothstep(.55,.71,n));
      c=mix(c,haze,smoothstep(900.,12500.,distance(cameraPosition,pos))*.87);
      `}
      if(cameraPosition.y<0.) c=mix(vec3(.018,.19,.22),vec3(.15,.65,.68),max(0.,d.y));
      gl_FragColor=vec4(c,1.);
    }`
  })
}
export function environment(scene:T.Scene){
  const sky=part(scene,new T.SphereGeometry(55000,32,24),surface(true))
  sky.renderOrder=10
  const water=surface(false)
  const ocean=part(scene,new T.PlaneGeometry(65000,65000),water)
  ocean.rotation.x=-Math.PI/2
  ocean.renderOrder=9
  box(scene,0x165055,0,-104,0,18000,3,18000)
  const rand=random(145)
  // Layered Cascade foothills and a snow-capped Rainier silhouette.
  for(let j=0;j<3;j++){
    const geo=new T.PlaneGeometry(1,1,320,18)
    const pos=geo.attributes.position
    const colors=[]
    for(let i=0;i<pos.count;i++){
      const a=(i%321)/320*Math.PI*2, t=Math.floor(i/321)/18
      const f=Math.sin(a*23)*.25+Math.sin(a*49)*.12+Math.sin(a*87)*.08+Math.sin(a*6)*.32
      const peak=Math.exp(-((Math.atan2(Math.sin(a+.15),Math.cos(a+.15))/.155)**2))
      const r=9200-j*2000+1400*t+rand()*160
      const h=(420+480*f+rand()*55+(j===0?1280*peak:0)-j*95)*t
      pos.setXYZ(i,Math.sin(a)*r,h-40,Math.cos(a)*r)
      const color=new T.Color(h>970+rand()*370?0xffeade:[0x9c97a2,0x878597,0x676f7b][j])
      color.multiplyScalar(.8+rand()*.23)
      colors.push(color.r,color.g,color.b)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    part(scene,geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,fog:false}))
  }
  const ships=Array.from({length:7},(_,i)=>{
    const g=new T.Group();scene.add(g)
    box(g,0x203631,0,1,0,18,5,76)
    box(g,0xeeeee4,0,6,0,17,6,65)
    box(g,0x1f4251,0,10,0,16,2,57)
    box(g,0xf5ebe0,0,12,0,17,2,60)
    box(g,0x294034,0,15,0,6,6,9)
    g.position.x=-960-i*190
    return g
  })
  const jets=Array.from({length:4},()=>{
    const g=new T.Group();scene.add(g)
    box(g,0xf2f1ec,0,0,0,5,5,49)
    for(const s of [-1,1])box(g,0xb0bcc7,s*11,0,-2,24,1,7).rotation.y=s*.4
    box(g,0x21487b,0,4,-20,1,9,6)
    box(g,0xeaeaea,0,1,-20,18,1,5)
    return g
  })
  return (t:number,camera:T.Camera)=>{
    sky.position.copy(camera.position)
    water.uniforms.time.value=t
    ships.forEach((g,i)=>{
      g.position.z=(t*8+i*648)%4500-1200
      g.position.y=.45*Math.sin(t+i)
    })
    jets.forEach((g,i)=>g.position.set(800*i-1200,1200+i*2800,(t*210+5500+i*2530)%12000-6000))
  }
}
