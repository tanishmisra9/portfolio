import * as THREE from "three";
import { compile, type Pause } from "./index";
import type { RGB } from "../math";
import { SURFACE_POINTS, type LiquidLook } from "../scenes/liquid";
import type { Stage } from "../stage";
import { DEPTH, FILL } from "../timeline";

/** The coffee, in one shader: a wavy surface, and slow swirls of milk that thin out as you go down. */
export async function buildBrew(s: Stage, renderer: THREE.WebGLRenderer, pause: Pause) {
  const color = () => ({ value: new THREE.Vector3() });
  const u = {
    asp: { value: 1 },
    tall: { value: 1 },
    t: { value: 0 },
    s: { value: 0 },
    ys: { value: 1 },
    go: { value: 0 },
    milk: { value: 1 },
    eg: { value: new THREE.Vector4() },
    hs: { value: new Float32Array(SURFACE_POINTS) },
    c0: color(), c1: color(), c2: color(), c3: color(), c4: color(), f0: color(), f1: color(),
  };
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    blending: THREE.NoBlending,
    uniforms: u,
    // v runs 0 to 1 down the part of the page that is laid out, and a little further under a phone's address bar.
    vertexShader: "varying vec2 v;uniform float tall;void main(){v=vec2(uv.x,(1.-uv.y)*tall);gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `precision highp float;varying vec2 v;uniform float asp,t,s,ys,go,milk;uniform vec4 eg;uniform vec3 c0,c1,c2,c3,c4,f0,f1;uniform float hs[${SURFACE_POINTS}];
 float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 float N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
 float F(vec2 p){return N(p)*.62+N(p*2.03+7.1)*.38;}
 float sf(float x){float i=clamp(x,0.,1.)*${SURFACE_POINTS - 1}.;int n=int(min(${SURFACE_POINTS - 2}.,floor(i)));float X=x*asp;return mix(hs[n],hs[n+1],i-float(n))*clamp(asp,.5,1.)+.009*sin(X*6.+t*1.3)+.005*sin(X*13.-t*1.9);}
 vec3 ramp(float d){vec3 c=c0;float w=.17;c=mix(c,c1,smoothstep(eg.x-w,eg.x+w,d));c=mix(c,c2,smoothstep(eg.y-w,eg.y+w,d));c=mix(c,c3,smoothstep(eg.z-w,eg.z+w,d));return mix(c,c4,smoothstep(eg.w-.5,eg.w+.3,d));}
 void main(){
  float x=v.x,y=v.y,X=x*asp;
  float f=ys+sf(x),d=y-f;                                             /* the near edge of the surface */
  float b=ys-.034+sf(clamp(1.-x,0.,1.))*.55-.012*sin(X*4.3-t*.9+1.);  /* the far edge, seen across the top */
  float px=1.5*fwidth(y);
  float near=smoothstep(-px,px,d),far=smoothstep(-px,px,y-b)*step(b,f+.2);
  float D=(s+y)*1.22*${(5 / (DEPTH - FILL)).toFixed(3)};
  /* swirls: noise bent by noise, sliding slower than the scroll */
  vec2 q=vec2(X*1.5,(y+s*.62)*1.9);vec2 w=vec2(F(q+vec2(0.,t*.045)),F(q+vec2(5.2,1.3)-t*.035));
  float m=F(q*vec2(1.,.8)+3.1*w+vec2(t*.03,-t*.05));
  float thin=max(1.-smoothstep(2.2,4.9,D),step(.9,milk)*.6);
  vec3 c=ramp(D+(m-.5)*1.15+(w.x-.5)*.35);
  float rib=1.-abs(m-.5)*2.;rib=smoothstep(.74,1.,rib);rib*=rib;
  c+=vec3(.10,.10,.09)*rib*thin*milk*(.35+.65*w.y);                       /* threads of milk */
  float lit=clamp((dFdx(m)*-.5-dFdy(m))/max(fwidth(y),1e-5)*.03,-.035,.05);c+=lit*vec3(1.,.86,.66)*(.25+.75*thin); /* light on the folds */
  float glow=exp(-max(d,0.)*9.);c+=vec3(.10,.085,.06)*glow*go*milk;
  c=mix(c,vec3(.985,.93,.82),go*.75*milk*exp(-pow((d-.0035)/.0032,2.)));    /* the bright line where it meets the air */
  c*=1.-go*.10*exp(-pow((d-.013)/.007,2.));
  vec3 top=mix(f0,f1,smoothstep(b,f,y));  /* the top of the drink, between far and near */
  /* the last of it goes dark along the swirls, not along a line, and is all dark where the candle's room begins */
  float dusk=clamp((D-4.8)/1.25,0.,1.);c=mix(c,c4,smoothstep(0.,.75,dusk*1.75-smoothstep(.22,.78,m)));
  float al=max(near,far*(1.-near));gl_FragColor=vec4(mix(top,c,near)*al,al);
 }`,
  });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  scene.add(plane);
  await compile(s, renderer, scene, camera, pause);
  return {
    scene,
    draw(l: LiquidLook) {
      const { look } = s, set = (to: { value: THREE.Vector3 }, c: RGB) => to.value.set(...c);
      u.asp.value = s.W / s.H;
      u.tall.value = s.V / s.H;
      u.t.value = s.time;
      u.s.value = l.depth;
      u.ys.value = l.top;
      u.go.value = l.surface;
      u.milk.value = look.milk;
      u.eg.value.set(...l.shades);
      u.hs.value = l.heights;
      [u.c0, u.c1, u.c2, u.c3, u.c4].forEach((c, i) => set(c, look.brew[i]));
      set(u.f0, look.foam[0]);
      set(u.f1, look.foam[1]);
      renderer.render(scene, camera);
    },
  };
}
