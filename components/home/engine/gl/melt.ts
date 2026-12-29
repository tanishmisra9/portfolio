import * as THREE from "three";
import { compile } from "./index";
import { hex } from "../math";
import { LETTERS } from "../letters";
import { EM, SKIN_POINTS, type Letter, type Melt } from "../scenes/name";
import { sheet, type Stage } from "../stage";
import type { Pause } from "./index";

/** Room around each letter in its field, in the units of a 200px font. */
const PAD = 60;

/** One line of the exact distance transform (Felzenszwalb and Huttenlocher), in place. */
function distances(f: Float64Array, offset: number, stride: number, n: number, v: Uint16Array, z: Float64Array, d: Float64Array) {
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  d[0] = f[offset];
  for (let q = 1, k = 0; q < n; q++) {
    d[q] = f[offset + q * stride];
    let t: number;
    do {
      const p = v[k];
      t = (d[q] - d[p] + q * q - p * p) / (q - p) / 2;
    } while (t <= z[k] && --k > -1);
    k++;
    v[k] = q;
    z[k] = t;
    z[k + 1] = 1e20;
  }
  for (let q = 0, k = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const p = v[k];
    f[offset + q * stride] = d[p] + (q - p) ** 2;
  }
}

/**
 * The melting name. Each letter is kept as a distance field: how far every point is from the letter's edge. Fields can be
 * blended, so two letters that come close grow a neck like two drops do, and the edge stays sharp at any size.
 */
export async function buildMelt(s: Stage, renderer: THREE.WebGLRenderer, letters: Letter[], pause: Pause) {
  const n = letters.length;
  const cw = Math.ceil(Math.max(...letters.map((o) => o.w0))) + 2 * PAD, ch = Math.ceil(Math.max(...letters.map((o) => o.h0))) + 2 * PAD;
  const data = new Uint16Array(cw * ch * n), longest = Math.max(cw, ch);
  const v = new Uint16Array(longest), z = new Float64Array(longest + 1), d = new Float64Array(longest);
  const transform = (f: Float64Array) => {
    for (let i = 0; i < cw; i++) distances(f, i, cw, ch, v, z, d);
    for (let j = 0; j < ch; j++) distances(f, j * cw, 1, cw, v, z, d);
  };
  const done = new Map<string, number>();
  for (const [i, { char }] of letters.entries()) {
    const twin = done.get(char);
    if (twin !== undefined) {
      data.copyWithin(i * cw * ch, twin * cw * ch, (twin + 1) * cw * ch);
      continue;
    }
    done.set(char, i);
    const outside = new Float64Array(cw * ch), inside = new Float64Array(cw * ch);
    sheet(cw, ch, (c) => {
      c.translate(PAD, PAD);
      c.scale(EM, EM);
      c.fill(new Path2D(LETTERS[char].d));
      const px = c.getImageData(0, 0, cw, ch).data;
      for (let j = 0; j < cw * ch; j++) {
        const a = px[j * 4 + 3] / 255, e = 0.5 - a;
        outside[j] = a === 1 ? 0 : a === 0 ? 1e20 : Math.max(0, e) ** 2;
        inside[j] = a === 1 ? 1e20 : a === 0 ? 0 : Math.max(0, -e) ** 2;
      }
    }, { willReadFrequently: true });
    transform(outside);
    transform(inside);
    for (let j = 0; j < cw * ch; j++) data[i * cw * ch + j] = THREE.DataUtils.toHalfFloat(Math.sqrt(outside[j]) - Math.sqrt(inside[j]));
    await pause();
  }
  const field = new THREE.DataTexture(data, cw, ch * n, THREE.RedFormat, THREE.HalfFloatType);
  field.minFilter = field.magFilter = THREE.LinearFilter;
  field.needsUpdate = true;

  const u = {
    T: { value: field },
    cell: { value: new THREE.Vector2(cw, ch) },
    sz: { value: letters.map((o) => new THREE.Vector2(o.w0, o.h0)) },
    box: { value: letters.map(() => new THREE.Vector4()) },
    H: { value: 1 },
    px: { value: 1 },
    turn: { value: new Float32Array(n) },
    k: { value: 0 },
    grow: { value: 0 },
    moat: { value: 0 },
    m0: { value: 0 },
    t0: { value: 0 },
    pool: { value: new THREE.Vector4(0, 0, 1, 1) },
    skin: { value: new Float32Array(SKIN_POINTS) },
    amp: { value: 0 },
    ink: { value: new THREE.Vector3() },
    paper: { value: new THREE.Vector3() },
  };
  /** The first letter of the second row: fields blend a little inside each name, and a lot between the two. */
  const second = letters.findIndex((o) => o.row === 1);
  const material = new THREE.ShaderMaterial({
    uniforms: u,
    depthTest: false,
    blending: THREE.NoBlending,
    vertexShader: "void main(){gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `precision highp float;
uniform sampler2D T;uniform vec2 cell,sz[${n}];uniform vec4 box[${n}];uniform float H,px,k,grow,moat,m0,t0,turn[${n}];uniform vec4 pool;uniform vec3 ink,paper;uniform float skin[${SKIN_POINTS}],amp;
float rim(float g){float x=mod(g/6.2831853*${SKIN_POINTS}.+${SKIN_POINTS}.,${SKIN_POINTS}.),i=floor(x+.5),f=x-i;int b=int(mod(i,${SKIN_POINTS}.)),a=int(mod(i+${SKIN_POINTS - 1}.,${SKIN_POINTS}.)),c=int(mod(i+1.,${SKIN_POINTS}.));return skin[a]*.5*(.5-f)*(.5-f)+skin[b]*(.75-f*f)+skin[c]*.5*(.5+f)*(.5+f);}
void main(){
 vec2 p=vec2(gl_FragCoord.x/px,H-gl_FragCoord.y/px);float d=1e4,top=1e4;
 for(int i=0;i<${n};i++){
  /* the letter is turned about its middle: look the point up turned back the other way */
  vec4 b=box[i];vec2 mid=sz[i]*b.zw*.5,o=p-b.xy-mid;float cs=cos(turn[i]),sn=sin(turn[i]);vec2 q=(vec2(cs*o.x+sn*o.y,cs*o.y-sn*o.x)+mid)/b.zw,c=clamp(q,vec2(-${PAD - 1}.),sz[i]+${PAD - 1}.);
  float e=(texture2D(T,vec2((c.x+${PAD}.)/cell.x,(c.y+${PAD}.+float(i)*cell.y)/(cell.y*${n}.))).r+length(q-c))*b.z,s=k*.16,h=max(s-abs(d-e),0.)/max(s,.001);
  if(i==${second}){top=d;d=e;}else d=min(d,e)-h*h*s*.25;
 }
 float h=max(k-abs(top-d),0.)/max(k,.001);d=min(top,d)-h*h*k*.25;
 /* the letters turn into one pool: at m0 = 1 nothing of them is left */
 if(m0>0.){
  vec2 q=p-pool.xy;q.y+=sin(p.x/pool.z*2.2+t0)*pool.w*.09;q.x+=sin(p.y/pool.w*1.7+t0*.8)*min(pool.w*.06,6.);
  float rr=min(pool.z,pool.w);vec2 b=abs(q)-pool.zw+rr;
  float e=length(max(b,0.))+min(max(b.x,b.y),0.)-rr+(1.-smoothstep(0.,.62,m0))*rr*1.05,j=rr*.6*min(1.,m0*3.)+.001,s;
  d+=smoothstep(.78,1.,m0)*rr*1.6;s=max(j-abs(d-e),0.)/j;d=min(d,e)-s*s*j*.25*(1.-m0);
 }
 d-=grow;
 if(amp>0.){vec2 q=(p-pool.xy)/pool.zw;d-=rim(atan(q.y,q.x))*amp*smoothstep(.1,.6,length(q));}
 float w=max(fwidth(d),1e-4),a=clamp(.5-d/w,0.,1.),m=moat>0.?smoothstep(moat,moat*.4,d):0.;
 gl_FragColor=vec4(mix(paper,ink,a)*max(a,m),max(a,m));
}`,
  });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  scene.add(plane);
  renderer.initTexture(field);
  await compile(s, renderer, scene, camera, pause);
  const set = (to: THREE.Vector3, h: string) => to.set(...(hex(h).map((c) => c / 255) as [number, number, number]));
  return {
    scene,
    draw(m: Melt) {
      m.boxes.forEach((b, i) => {
        u.box.value[i].set(b.x, b.y, b.kx, b.ky);
        u.turn.value[i] = b.a;
      });
      u.H.value = s.V;
      u.px.value = renderer.getPixelRatio();
      u.k.value = m.neck;
      u.grow.value = m.grow;
      u.moat.value = m.moat;
      u.m0.value = m.pooled;
      u.t0.value = m.phase;
      u.pool.value.set(m.pool.x, m.pool.y, m.pool.w, m.pool.h);
      u.skin.value = m.skin as Float32Array<ArrayBuffer>;
      u.amp.value = m.amp;
      set(u.ink.value, s.look.ink);
      set(u.paper.value, s.look.paper);
      renderer.render(scene, camera);
    },
  };
}
