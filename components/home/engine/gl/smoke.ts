import * as THREE from "three";
import { clamp, mix, part, seeded, smooth, TAU } from "../math";
import { SPIN, wander } from "../drive";
import { sheet } from "../stage";

const MOST = 230;

interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** 0 to 1 over its life, in seconds. */
  age: number;
  life: number;
  size: number;
  turn: number;
  spin: number;
  shape: number;
  k: number;
  front: 0 | 1;
}
/** Wheelspin before it drives off: how hard, where the rear tires stand, and which way is back. */
export interface Burnout {
  k: number;
  at: THREE.Vector3[];
  back: THREE.Vector3;
}

/** Four lit puffs: big soft lobes at the back, small bright ones on the side the light hits. */
function cloudTexture() {
  const canvas = sheet(512, 512, (c) => {
    let n = 0;
    for (let t = 0; t < 4; t++) {
      const ox = (t & 1) * 256 + 128, oy = (t >> 1) * 256 + 128;
      for (let i = 0; i < 54; i++) {
        n++;
        const k = i / 54, a = seeded(n) * TAU, d = Math.sqrt(seeded(n + 300)) * (66 - k * 12), x = ox + Math.cos(a) * d - k * 8, y = oy + Math.sin(a) * d - k * 10;
        const R = mix(46, 17, k) * (0.8 + seeded(n + 600) * 0.5), lit = clamp(0.5 + (((-Math.cos(a) * 0.35 - Math.sin(a) * 0.65) * d) / 66) * 0.6 + k * 0.12);
        const color = [mix(176, 255, lit), mix(128, 248, lit), mix(122, 242, lit)].map(Math.round).join(), g = c.createRadialGradient(x - R * 0.2, y - R * 0.25, 0, x, y, R);
        g.addColorStop(0, `rgba(${color},${mix(0.42, 0.6, k)})`);
        g.addColorStop(0.55, `rgba(${color},${mix(0.24, 0.32, k)})`);
        g.addColorStop(1, `rgba(${color},0)`);
        c.fillStyle = g;
        c.fillRect(x - R, y - R, 2 * R, 2 * R);
      }
    }
  });
  const t = new THREE.CanvasTexture(canvas);
  t.premultiplyAlpha = true;
  return t;
}

/** Soft noise that tiles, for the edges of the smoke. */
function noiseTexture() {
  const N = 128, d = new Uint8Array(N * N * 4);
  const layer = (x: number, y: number, f: number, seed: number) => {
    const X = (x / N) * f, Y = (y / N) * f, i = Math.floor(X), j = Math.floor(Y), u = smooth(X - i), v = smooth(Y - j);
    const h = (a: number, b: number) => seeded((a % f) * 57 + (b % f) * 131 + seed);
    return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v);
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = layer(x, y, 4, 1) * 0.45 + layer(x, y, 8, 2) * 0.28 + layer(x, y, 16, 3) * 0.17 + layer(x, y, 32, 4) * 0.1, o = (y * N + x) * 4;
    d[o] = d[o + 1] = d[o + 2] = 255 * clamp((v - 0.2) / 0.6);
    d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * Tire smoke. The rear tires put it out for as long as the car really turns, either way. Every puff then lives by the
 * clock: thrown out, slows, swells, lifts and breaks up. Stop scrolling and the air clears in about two seconds.
 */
export function buildSmoke(floor: THREE.Object3D) {
  const puffs: Puff[] = [];
  let count = 0, from: number | null = null, owed = 0;
  const uniforms = { map: { value: cloudTexture() }, nz: { value: noiseTexture() }, fade: { value: 0 } };
  // One quad per puff. Fronts sit over the car, backs under it.
  const meshes = [0, 1].map((front) => {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute("position", quad.attributes.position);
    g.setAttribute("uv", quad.attributes.uv);
    for (const k of ["pa", "pb", "pc"]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms, premultipliedAlpha: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // pa: where it is and how big. pb: how old (0 to 1), how turned, which of the four shapes, how dense.
      // pc: which way it is thrown over the floor, and how far that draws it out.
      vertexShader: `attribute vec4 pa,pb,pc;varying vec2 v,n,e;varying float ag,al;
   void main(){ag=pb.x;al=pb.w*smoothstep(0.,.07,ag)*(1.-smoothstep(.45,1.,ag));float t=pb.z;vec2 q=position.xy;e=q;q=vec2(q.x*cos(pb.y)-q.y*sin(pb.y),q.x*sin(pb.y)+q.y*cos(pb.y));v=(q*.94+.5+vec2(mod(t,2.),floor(t*.5)))*.5;n=vec2(uv.x*.42-ag*.14,uv.y*.8)+vec2(pb.w*7.3+t*.31,pb.w*3.1+t*.17);
    vec2 d=(modelViewMatrix*vec4(pc.x,0.,pc.y,0.)).xy;d=length(d)>1e-4?normalize(d):vec2(1.,0.);vec2 c=position.xy*pa.w*vec2(1.+pc.z,1.-.3*pc.z);c=c.x*d+c.y*vec2(-d.y,d.x);float sc=length(modelMatrix[0].xyz);vec4 mv=modelViewMatrix*vec4(pa.xyz,1.);mv.xy+=c*sc;gl_Position=projectionMatrix*mv;}`,
      // Noise drawn out along the way it is thrown tears it into streaks from the start, and eats more of it with age.
      // Its shaded side is lit by the floor, which is red.
      fragmentShader: `precision mediump float;uniform sampler2D map,nz;uniform float fade;varying vec2 v,n,e;varying float ag,al;
   void main(){vec4 t=texture2D(map,v);float w=texture2D(nz,n).r*.65+texture2D(nz,n*2.3+.37).r*.35,cut=mix(.04,.64,ag);t*=smoothstep(cut,cut+.4,w)*(1.-smoothstep(.34,.5,length(e)));float lit=smoothstep(.62,.95,t.g/max(t.a,.001));t.rgb*=mix(vec3(.86,.4,.35),vec3(1.,.9,.87),lit*mix(.55,1.,w))*mix(vec3(1.),vec3(.92,.7,.67),smoothstep(.15,.9,ag));gl_FragColor=t*al*fade;}`,
    }));
    m.renderOrder = front ? 4 : -2;
    m.frustumCulled = false;
    floor.add(m);
    return m;
  });

  return {
    textures: Object.values(uniforms).flatMap((u) => (u.value instanceof THREE.Texture ? [u.value] : [])),
    get live() {
      return puffs.length > 0;
    },
    clear() {
      puffs.length = 0;
      from = null;
    },
    /** `angle`: how far round the car is now. */
    step(dt: number, angle: number, still: boolean, burnout: Burnout | null) {
      if (from === null || still || Math.abs(angle - from) > 1.4) {
        puffs.length = 0;
        from = angle;
        return;
      }
      for (const p of puffs) {
        p.age += dt / p.life;
        const slow = Math.exp(-dt * 1.9);
        p.vx *= slow;
        p.vz *= slow;
        p.x += (p.vx + 0.16 * Math.sin(p.k * 40 + p.age * 5)) * dt;
        p.z += (p.vz + 0.16 * Math.cos(p.k * 53 + p.age * 4)) * dt;
        p.y += p.vy * dt;
        p.vy *= Math.exp(-dt * 0.5);
        p.turn += p.spin * dt;
      }
      while (puffs.length && (puffs[0].age >= 1 || puffs.length > MOST)) puffs.shift();
      const gap = 0.06, way = Math.sign(angle - from);
      let n = 0;
      while (Math.abs(angle - from) >= gap && n++ < 24) {
        from += way * gap;
        if (from < 0.05) continue;
        const a = from, y = SPIN.yaw + a, [ox, oz] = wander(a);
        for (const side of [-1, 1]) {
          const k = seeded(++count), k2 = seeded(count + 500), px = side * SPIN.rearX - SPIN.x, pz = SPIN.rearZ - SPIN.z;
          const qx = px * Math.cos(y) + pz * Math.sin(y), qz = -px * Math.sin(y) + pz * Math.cos(y), l = Math.hypot(qx, qz), ux = qx / l, uz = qz / l, out = 0.5 + k * 1.7, back = way * (0.5 + k2 * 1.3);
          puffs.push({
            x: qx + ox + ux * (k2 - 0.5) * 0.3, y: 0.14, z: qz + oz + uz * (k2 - 0.5) * 0.3, vx: ux * out + uz * back, vz: uz * out - ux * back, vy: 0.35 + k * 0.75,
            age: 0, life: 1.5 + k2 * 1.1, size: 0.75 + k * 0.5, turn: k * TAU, spin: (k - 0.5) * 1.1, shape: count % 4, k: k2, front: count % 5 === 1 ? 1 : 0,
          });
        }
      }
      if (Math.abs(angle - from) >= gap) from = angle;
      if (!burnout) return;
      // Wheelspin: thrown straight back from both rear tires, and rolling out to the sides.
      owed += dt * 30 * burnout.k;
      while (owed >= 1) {
        owed--;
        burnout.at.forEach((p, i) => {
          const k = seeded(++count), k2 = seeded(count + 500), b = burnout.back, speed = 1.3 + k * 2, side = (i ? 1 : -1) * (k2 - 0.25) * 1.7;
          puffs.push({
            x: p.x + (k2 - 0.5) * 0.25, y: 0.14, z: p.z + (k - 0.5) * 0.2, vx: b.x * speed - b.z * side, vz: b.z * speed + b.x * side, vy: 0.35 + k * 0.8,
            age: 0, life: 1.1 + k2 * 0.9, size: 0.6 + k * 0.45, turn: k * TAU, spin: (k - 0.5) * 1.4, shape: count % 4, k: k2, front: count % 4 === 1 ? 1 : 0,
          });
        });
      }
    },
    draw(fade: number) {
      uniforms.fade.value = fade;
      meshes.forEach((m, front) => {
        const [a, b, d] = ["pa", "pb", "pc"].map((k) => m.geometry.attributes[k] as THREE.InstancedBufferAttribute);
        let n = 0;
        for (const p of puffs) {
          if (p.front !== front || n >= MOST) continue;
          a.setXYZW(n, p.x, p.y, p.z, p.size * (0.75 + 2.9 * Math.sqrt(p.age)));
          b.setXYZW(n, p.age, p.turn, p.shape, 0.4 + 0.3 * p.k);
          d.setXYZW(n, p.vx, p.vz, 0.55 * Math.min(1, Math.hypot(p.vx, p.vz) / 1.1), 0);
          n++;
        }
        m.geometry.instanceCount = n;
        a.needsUpdate = b.needsUpdate = d.needsUpdate = true;
        m.visible = n > 0;
      });
    },
  };
}
export const smokeGone = (go: number) => 1 - part(go, 0.62, 1);
