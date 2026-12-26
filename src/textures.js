import * as T from 'three';
import { crossing } from './crossing.js';
import { randomSequence, clamp, length } from './route.js';
import panoramaURL from '../assets/alpine.webp';
import spruceURL from '../assets/spruce.webp';
import understoryURL from '../assets/understory.webp';

async function loadImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
export async function loadLandscape() {
  const [sky, trees, plants] = await Promise.all([panoramaURL, spruceURL, understoryURL].map(loadImage));
  return { sky, trees, plants };
}

export const treeRects = [
  [2, 1, 506, 1017],
  [523, 1, 456, 1017],
  [991, 1, 543, 1017],
];
export const bushRects = [
  [3, 1, 492, 440],
  [507, 1, 521, 449],
  [1070, 1, 465, 452],
  [2, 490, 503, 505],
  [524, 485, 503, 510],
  [1044, 479, 488, 510],
];

function texture(image, repeat = true) {
  const map = new T.Texture(image);
  map.wrapS = map.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
function noiseMap() {
  const w = 512,
    rand = randomSequence(8172);
  const data = new Uint8Array(w * w * 4);
  for (let i = 0; i < w * w; i++) {
    const grain = (rand() + rand() + rand()) / 3;
    data[i * 4] = clamp((grain - 0.5) * 348 + 128, 0, 255);
    data[i * 4 + 1] = rand() * 255;
    data[i * 4 + 2] = rand() * 255;
    data[i * 4 + 3] = 255;
  }
  const map = new T.DataTexture(data, w, w);
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;
  return map;
}
function canopy(image) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 2048;
  const ctx = c.getContext('2d'),
    rand = randomSequence(68704);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  const layer = document.createElement('canvas');
  layer.width = c.width;
  layer.height = c.height;
  const t = layer.getContext('2d');
  for (let i = 0; i < 21; i++) {
    const base = rand() * 2048;
    const spread = 720 + rand() * 640;
    const w = spread * (0.23 + rand() * 0.15);
    const a = Math.PI / 2 - 0.31 - rand() * 0.44;
    const left = 115 + rand() * 170;
    const [x, y, sw, sh] = treeRects[i % 3];
    for (const dy of [-2048, 0, 2048]) {
      t.save();
      t.translate(left, base + dy);
      t.rotate(a);
      t.drawImage(image, x, y, sw, sh, -w / 2, -spread, w, spread);
      t.restore();
    }
  }
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = '#000';
  t.fillRect(0, 0, layer.width, layer.height);
  ctx.filter = 'blur(1.7px)';
  ctx.drawImage(layer, 0, 0);
  ctx.filter = 'none';
  // Read a small copy once so the rider and grips cross the same patches of shade as the road.
  const sample = document.createElement('canvas');
  sample.width = 128;
  sample.height = 256;
  const small = sample.getContext('2d');
  small.drawImage(c, 0, 0, 128, 256);
  const pixels = small.getImageData(0, 0, 128, 256).data;
  function sunlight(s, x, open) {
    const column = Math.floor(((x + 12) / 25) * 128);
    const row = 255 - (Math.floor((s / 58) * 256) % 256);
    const light = pixels[4 * (row * 128 + column)] / 255;
    return light + (1 - light) * open * 0.8;
  }
  return { map: texture(c), sunlight };
}

const common = `
  varying vec2 vUV;
  varying vec3 vWorld;
  varying vec3 vLight;
  uniform sampler2D uNoise;
  uniform sampler2D uShade;
  uniform float uTime;
  uniform float uMist;
  uniform float uSight;
  float sat(float v){return clamp(v,0.,1.);}
  float field(vec2 p) {
    return texture2D(uNoise,p*.00091).g*.48+texture2D(uNoise,p*.00391).g*.30+
        texture2D(uNoise,p*.0127).g*.15+texture2D(uNoise,p*.057).g*.07;
  }
  float shadow(vec2 p) {
    return texture2D(uShade,vec2((p.x+12.)/25.,p.y/58.)).r;
  }
  vec3 skyColor(vec3 dir);
  vec3 atmosphere(vec3 col) {
    float d=distance(cameraPosition,vWorld);
    vec3 dir=normalize(vWorld-cameraPosition);
    float lowMist=1.-smoothstep(.02,.34,dir.y);
    float haze=1.-exp(-.014*uMist*max(0.,d-5.)*(.82+.2*lowMist));
    vec3 fog=mix(vec3(.31,.56,.76),vec3(.68,.83,.94),smoothstep(32.,uSight,d));
    vec3 sun=normalize(vec3(-.62,.56,-.8));
    float alignment=max(0.,dot(dir,sun));
    float glow=pow(alignment,12.);
    fog+=vec3(.29,.165,.03)*glow;
    // Narrow openings in the canopy catch light above the road.
    vec2 plane=dir.xy/max(.45,-dir.z);
    float slope=(plane.x+.77)/max(.12,.77-plane.y);
    float scatter=smoothstep(5.,35.,d)*(1.-smoothstep(72.,155.,d));
    float opening=exp(-2.8*abs(slope-.53))*smoothstep(-.24,.35,plane.y);
    float shaft=pow(.5+.5*sin(36.*slope+sin(11.*slope)*1.75+cameraPosition.z*.034),4.);
    float fine=pow(.5+.5*sin(113.*slope+sin(49.*slope)+cameraPosition.z*.042),9.);
    col+=vec3(1.,.83,.48)*(glow*.14+scatter*opening*(.12+.22*shaft+.09*fine));
    vec3 shaded=mix(col,fog,haze*.96);
    if(d>uSight*.68)shaded=mix(shaded,skyColor(dir),smoothstep(uSight*.68,uSight*.98,d));
    return shaded;
  }
  float softLine(float p,float radius) {
    float aa=max(fwidth(p)*.75,.002);
    return 1.-smoothstep(radius-aa,radius+aa,abs(p));
  }
`;

const vertex = `
  attribute vec3 tint;
  varying vec3 vLight;
  varying vec2 vUV;
  varying vec3 vWorld;
  void main() {
    vLight=tint;
    vUV=uv;
    vWorld=position;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }
`;
const road = `
  uniform vec2 uBike;
  uniform float uWalker;
  void main() {
    float x=abs(vUV.x);
    float s=vUV.y;
    vec2 p=vUV;
    vec3 grain=texture2D(uNoise,p/3.6).rgb;
    vec3 aggregate=texture2D(uNoise,p/13.).rgb;
    float variation=field(p*vec2(1.3,.54));
    float light=mix(.035,1.,shadow(p));
    light=mix(light,1.,vLight.y*.65);
    light=mix(light,.92,vLight.z);
    float wear=smoothstep(.68,.96,cos(4.15*x+variation*.36+2.39));
    vec3 col=mix(vec3(.12,.155,.218),vec3(.425,.408,.374),light);
    col+=vec3(.22,.21,.19)*(grain.r-.5)+.106*(aggregate.r-.5)+.112*(variation-.5);
    col+=.029*wear+.011*sin(x*6.2+variation);
    float specks=smoothstep(.85,.99,aggregate.g)*(.4+.6*grain.b);
    col+=vec3(.075,.065,.05)*specks;
    // Grazing sunlight on worn asphalt leaves the edges dark and granular.
    vec3 viewDir=normalize(cameraPosition-vWorld);
    float glint=pow(1.-sat(viewDir.y),5.)*sat(.4+viewDir.x);
    col+=vec3(.19,.163,.105)*glint*light*(.7+variation);
    col-=vec3(.075,.056,.038)*smoothstep(3.47,4.14,x);
    float edge=softLine(x-3.68,.065);
    float nearCrossing=s-${crossing.center.toFixed(1)};
    float centre=softLine(x-.122,.052)*smoothstep(2.6,2.7,abs(nearCrossing));
    float passing=smoothstep(375.,396.,s)*(1.-smoothstep(600.,630.,s));
    float dash=1.-smoothstep(3.6,3.7,mod(s,6.4));
    if(vUV.x>0.) centre*=mix(1.,dash,passing);
    vec3 yellow=mix(vec3(.9,.59,.125),vec3(1.,.76,.24),light);
    vec3 white=mix(vec3(.63,.75,.85),vec3(.97,.97,.90),light);
    float paint=1.-.19*smoothstep(.72,.97,aggregate.b);
    col=mix(col,yellow+(.5-grain.g)*.09,centre*.98*paint);
    col=mix(col,white+(.5-grain.b)*.05,edge*.96*paint);
    float margin=smoothstep(3.84,4.18,x+(grain.g-.5)*.13);
    col=mix(col,vec3(.48,.44,.38)*(.64+.38*light)+vec3((grain.r-.5)*.37),margin*.96);
    if(vLight.z>.85) col*=1.-.27*softLine(mod(s+.1,11.)-.1,.032);
    // Each guiding mark lies flat on the road, so its motion and foreshortening are physical.
    float local=mod(s+65.,72.)-6.;
    float ax=abs(vUV.x-1.64);
    float arrows=0.;
    float halo=0.;
    for(int i=0;i<3;i++) {
      float dy=local-1.8*float(i)-1.9+ax*1.08;
      float shape=softLine(dy,.33)*(1.-smoothstep(.80,.84,ax));
      arrows=max(arrows,shape);
      halo+=exp(-abs(dy)*2.6)*(1.-smoothstep(.72,1.1,ax));
    }
    float guide=smoothstep(12.,14.,abs(nearCrossing));
    col=mix(col,vec3(.24,1.,.915),arrows*.84*guide);
    col+=vec3(.06,.42,.38)*halo*(.85+.15*sin(uTime*2.5))*guide;
    // Paint directly into the asphalt so the stripes follow the grade,
    // share the forest shade and cannot flicker against the road mesh.
    if (abs(nearCrossing)<6.) {
      float stripe=1.-smoothstep(.193,.230,abs(mod(vUV.x+.34,.68)-.34));
      float bars=stripe*softLine(nearCrossing,${(crossing.stripeEnd - crossing.center).toFixed(1)})*step(x,3.6);
      float stopLine=softLine(nearCrossing+4.1,.16)*softLine(vUV.x-1.91,1.68);
      col=mix(col,white+(.5-grain.g)*.065,max(bars,stopLine)*paint*.985);
      vec2 shade=vec2((vUV.x-uWalker-.2)*1.7,(nearCrossing+.06)*4.3);
      col*=1.-.5*exp(-dot(shade,shade));
    }
    if(abs(s-${length.toFixed(1)})<1. && x<3.62) {
      float check=mod(floor((vUV.x+4.)*2.)+floor((s+1.)*2.),2.);
      col=mix(col,mix(vec3(.095,.15,.18),vec3(.96,.98,.97),check),.88);
    }
    vec2 delta=vUV-uBike;
    vec2 contact=vec2(delta.x*11.,(abs(delta.y)-.51)*4.5);
    vec2 ambient=delta*vec2(2.6,1.15);
    col*=1.-.55*exp(-dot(contact,contact))-.24*exp(-dot(ambient,ambient));
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(atmosphere(col),1.)));
  }
`;

const meadow = `
  void main() {
    vec2 world=vWorld.xz;
    float macro=field(world*.55);
    vec3 grain=texture2D(uNoise,world/7.).rgb;
    float light=mix(.055,1.,shadow(vUV));
    light=mix(light,1.,vLight.y*.67);
    float contact=vLight.x;
    float w=abs(vUV.x);
    float sun=sat((macro-.18)*1.62+light*.53-.28);
    vec3 dark=vec3(.056,.169,.126);
    vec3 bright=vec3(.57,.69,.223);
    vec3 col=mix(dark,bright,sun);
    col*=(.8+.35*light)*contact;
    col+=vec3(.26,.26,.103)*(grain.r-.5)+vec3(.09,.106,.06)*(grain.b-.5);
    col=mix(col,vec3(.205,.294,.26),.55*smoothstep(10.,32.,w));
    col=mix(vec3(.41,.392,.304)*(.63+.37*light)+(grain.g-.5)*.17,col,smoothstep(4.,4.58,w+grain.r*.22));
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(atmosphere(col),1.)));
  }
`;

const foliage = `
  uniform sampler2D uLeaves;
  void main() {
    float d=distance(cameraPosition,vWorld);
    if(d>uSight)discard;
    vec4 sampleColor=texture2D(uLeaves,vUV,smoothstep(18.,85.,d)*1.48);
    if(sampleColor.a<.33) discard;
    vec3 col=sampleColor.rgb*vLight;
    float sun=field(vWorld.xz*.38+vWorld.y*.18);
    float variation=smoothstep(.36,.63,sun);
    float crown=smoothstep(4.,19.,vWorld.y-cameraPosition.y);
    vec3 tint=mix(vec3(.60,.75,.83),vec3(1.23,1.12,.87),mix(variation,1.,.4*crown));
    col*=tint;
    col=mix(vec3(dot(col,vec3(.299,.587,.114))),col,1.14);
    col=atmosphere(col);
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(col,1.)));
  }
`;

const litter = `
  void main() {
    float light=mix(shadow(vUV),1.,.16);
    vec3 col=vLight*mix(vec3(.44,.48,.55),vec3(1.,.94,.79),light);
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(atmosphere(col),1.)));
  }
`;

const groundDetail = `
  void main() {
    vec3 col=vLight*mix(vec3(.65,.8,.91),vec3(1.,.98,.78),smoothstep(.3,.64,field(vWorld.xz*.38)));
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(atmosphere(col),1.)));
  }
`;

const rock = `
  void main() {
    float substance=field(vWorld.xz+vWorld.y*1.4);
    float sand=texture2D(uNoise,(vWorld.xy+vWorld.z*.57)/5.).r;
    vec3 color=vLight*(.53+.4*substance)+(sand-.5)*.14;
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(atmosphere(color),1.)));
  }
`;
const skyVertex = `
  varying vec3 vDir;
  void main(){
    vDir=position;
    vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position=p.xyww;
  }
`;
const skyFunctions = `
  uniform sampler2D uSky;
  vec3 skyColor(vec3 dir) {
    float angle=atan(dir.x,-dir.z);
    vec2 uv=vec2(.562+angle*.385,.166+asin(clamp(dir.y,-1.,1.))*2.05);
    vec3 c=texture2D(uSky,uv).rgb;
    c=mix(c,vec3(.26,.59,.83),smoothstep(.82,1.,uv.y));
    c=mix(c,vec3(.61,.77,.91),.15);
    c=mix(c,vec3(.65,.9,1.),.13*(1.-smoothstep(.16,.67,uv.y)));
    return c;
  }
`;
const skyFragment =
  skyFunctions +
  `
  varying vec3 vDir;
  void main() {
    vec3 dir=normalize(vDir);
    vec3 c=skyColor(dir);
    float sun=pow(max(dot(normalize(vec3(-.62,.56,-.8)),dir),0.),21.);
    c+=vec3(1.,.83,.54)*.24*sun;
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(c,1.)));
  }
`;
const water = `
  void main() {
    vec3 dir=normalize(vWorld-cameraPosition);
    vec2 p=vWorld.xz*vec2(.2,1.5);
    float wave=texture2D(uNoise,p/57.+vec2(.0,uTime*.0025)).r;
    float wave2=texture2D(uNoise,p/19.-vec2(.0033*uTime,.0)).g;
    vec3 reflection=skyColor(normalize(vec3(dir.x,-dir.y+(wave-.5)*.16,dir.z)));
    vec3 c=mix(vec3(.055,.447,.55),reflection,.39+.22*(1.+dir.y));
    c+=vec3(.56,.85,1.)*(wave2-.5)*.18;
    c+=vec3(.6,.6,.54)*smoothstep(.78,.94,wave*.44+wave2*.56);
    float d=length(vWorld-cameraPosition);
    c=mix(c,vec3(.59,.874,.968),.7*smoothstep(25.,160.,d));
    gl_FragColor=linearToOutputTexel(sRGBTransferEOTF(vec4(c,1.)));
  }
`;

export function materials(images) {
  const uSky = texture(images.sky, false);
  uSky.wrapS = T.MirroredRepeatWrapping;
  const shade = canopy(images.trees);
  const uniforms = {
    uSky: { value: uSky },
    uBike: { value: new T.Vector2() },
    uWalker: { value: -4.64 },
    uNoise: { value: noiseMap() },
    uShade: { value: shade.map },
    uTime: { value: 0 },
    uMist: { value: 1 },
    uSight: { value: 170 },
  };
  const shader = (body, extra = {}) =>
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { ...uniforms, ...extra },
      vertexShader: vertex,
      fragmentShader: common + skyFunctions + body,
    });
  const treeMap = texture(images.trees, false),
    plantMap = texture(images.plants, false);
  const skyMat = new T.ShaderMaterial({
    uniforms,
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    depthTest: false,
    depthWrite: false,
    side: T.BackSide,
  });
  const skyDome = new T.Mesh(new T.SphereGeometry(1, 48, 26), skyMat);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -5;
  return {
    uniforms,
    skyDome,
    sunlight: shade.sunlight,
    road: shader(road),
    meadow: shader(meadow),
    rock: shader(rock),
    trees: shader(foliage, { uLeaves: { value: treeMap } }),
    plants: shader(foliage, { uLeaves: { value: plantMap } }),
    water: shader(water),
    detail: shader(groundDetail),
    litter: shader(litter),
    shadow: new T.ShadowMaterial({
      opacity: 0.54,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      color: 0x041029,
    }),
  };
}
