import * as THREE from "three";
import { clamp, follow, hex, mix, overshoot, part, seeded, smooth, TAU } from "../math";
import { angleAt, away, burn, entering, leaving, lettersIn, lettersSize, snake, SPIN, tail, wander, type Drive } from "../drive";
import { F } from "../timeline";
import { sheet, type Stage } from "../stage";
import { buildCarModel } from "./car-model";
import { compile, disposeScene, type Pause } from "./index";
import { buildSmoke, smokeGone, type Burnout } from "./smoke";

const FRONT_AXLE = 1.75;
/** The camera looks straight down from here, so one view is this tall on the floor. */
const DISTANCE = 16, VIEW = 2 * DISTANCE * Math.tan(Math.PI / 12);
/** Steps in the rubber left while driving off, and how many of the first to leave out. */
const EXIT_STEPS = 130, EXIT_SKIP = 4;
/** The floor is this much bigger than the view, so its edges never show. */
const FLOOR = 1.5;

const turned = (x: number, y: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

/** The car over moving type: it drives in, turns once, and wipes the letters off the floor as it leaves. */
export async function buildCar(s: Stage, renderer: THREE.WebGLRenderer, env: THREE.Texture, drive: Drive, pause: Pause) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80), world = new THREE.Group(), pad = new THREE.Group();
  scene.environment = env;
  camera.position.set(0, 0, DISTANCE);
  const { car, chassis, wheels, add } = buildCarModel();
  await pause();
  scene.add(world);
  world.add(car, pad);
  const key = new THREE.DirectionalLight("#ffe6d6", 2.1), rim = new THREE.DirectionalLight("#ff5a3c", 3);
  key.position.set(-4, 7, 9);
  rim.position.set(6, 3, -5);
  // The floor is red and all around it: its light comes up along the flanks, and under everything that faces away from us.
  const bounce = new THREE.HemisphereLight("#ffd9cc", "#ff1e0c", 1.5), flank = new THREE.DirectionalLight("#ff3a20", 2.4);
  bounce.position.set(0, 0, 1);
  flank.position.set(-7, -4, 1.5);
  scene.add(key, rim, bounce, flank);
  const shade = new THREE.CanvasTexture(sheet(128, 256, (c) => {
    c.scale(1, 2);
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 64);
    g.addColorStop(0, "rgba(20,0,0,.85)");
    g.addColorStop(0.45, "rgba(20,0,0,.5)");
    g.addColorStop(1, "rgba(20,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }));
  shade.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.PlaneGeometry(4.4, 8), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: shade }), [0, -0.35, 0], [-Math.PI / 2, 0, 0]).renderOrder = -1;

  /* The floor: moving type, drawn in one shader. */
  const v3 = () => ({ value: new THREE.Vector3() });
  const u = {
    ta: { value: null as THREE.Texture | null }, asp: { value: 0.5 }, t: { value: 0 }, edge: { value: 0 }, even: { value: 0 }, vel: { value: 0 }, spin: { value: 0 }, inn: { value: 0 }, k: { value: 1 },
    cA: v3(), cB: v3(), cE: v3(), cL: v3(), car: { value: new THREE.Vector2(0.5, 0.5) },
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    depthWrite: false, transparent: true, uniforms: u,
    vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `precision highp float;varying vec2 v;uniform sampler2D ta;uniform float asp,t,edge,even,vel,spin,inn,k;uniform vec2 car;uniform vec3 cA,cB,cE,cL;
  void main(){
   vec2 u=(v-.5)*k+.5;vec2 c=u-car;c.x*=asp;float r=length(c);
   vec3 col=mix(cA,cB,smoothstep(.05,.8,length((u-.5)*vec2(asp,1.))));
   float a=spin*exp(-r*r*9.);mat2 m=mat2(cos(a),-sin(a),sin(a),cos(a));vec2 q=m*c;q*=1.-.16*exp(-r*r*14.);
   vec2 w=car+q/vec2(asp,1.);vec2 eg=smoothstep(vec2(0.),vec2(.34,.2),min(u,1.-u));w=u+(w-u)*eg.x*eg.y;float g=1.+min(2.5,abs(vel)*3.);
   w.x+=(sin(w.y*7.+t*1.15)*.007+sin(w.y*15.-t*.9)*.002)*g;
   w.y+=(sin(w.x*4.2+t*.95)*.010+sin(w.x*9.-t*1.3)*.002)*g;
   vec2 wa=w;wa.y+=(1.-inn)*(.35+.5*(1.-w.y));
   float A=texture2D(ta,wa).a*step(0.,wa.y)*step(wa.y,1.);
   col=mix(col,cE,even);
   gl_FragColor=vec4(mix(col,cL,A*.92*smoothstep(.05,.4,inn)*smoothstep(edge-.16,edge+.05,u.y)),1.);}`,
  }));
  floor.renderOrder = -5;
  floor.position.z = -4;
  world.add(floor);

  /* Rubber on the floor. Whatever the car wipes off as it leaves fades out from the bottom up, rubber included. */
  const rub = { value: -1 }, rubHeight = { value: 1 }, rubFrom = { value: 0 };
  const rubberTexture = new THREE.CanvasTexture(sheet(64, 256, (c) => {
    for (let i = 0; i < 30; i++) {
      c.fillStyle = `rgba(255,255,255,${(0.25 + 0.75 * seeded(i)) * Math.min(1, Math.min(i, 29 - i) / 3) * 0.8})`;
      c.fillRect(4 + (i / 30) * 56, 0, 2.4, 256);
    }
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 70; i++) {
      c.fillStyle = `rgba(0,0,0,${0.15 + seeded(i + 5) * 0.4})`;
      c.fillRect(seeded(i) * 64, seeded(i + 50) * 256, 1 + seeded(i + 7) * 3, 8 + seeded(i + 90) * 40);
    }
  }));
  rubberTexture.colorSpace = THREE.SRGBColorSpace;
  rubberTexture.anisotropy = 4;
  rubberTexture.wrapS = rubberTexture.wrapT = THREE.RepeatWrapping;
  const strip = (position: number[], uv: number[], steps: number, opacity: number) => {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    for (let i = 0; i < steps; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const m = new THREE.MeshBasicMaterial({ color: "#120102", map: rubberTexture, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    m.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, { rub, rubHeight, rubFrom });
      p.fragmentShader = `uniform float rub,rubHeight,rubFrom;${p.fragmentShader.replace(/}\s*$/, "gl_FragColor.a*=smoothstep(rub-.5,rub-.2,(gl_FragCoord.y-rubFrom)/rubHeight);}")}`;
    };
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = -3;
    mesh.frustumCulled = false;
    pad.add(mesh);
    return mesh;
  };
  /** The circle each tire draws. */
  const circle = (tx: number, tz: number, width: number, opacity: number, seed: number) => {
    const N = 560, x = tx - SPIN.x, z = tz - SPIN.z, end = SPIN.turns * TAU + 0.5, R = Math.hypot(x, z), p: number[] = [], uv: number[] = [];
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * end, y = SPIN.yaw + a, c = Math.cos(y), q = Math.sin(y), [ox, oz] = wander(a), h = (width * (0.82 + 0.3 * Math.sin(a * 1.7 + seed))) / 2, X = x * c + z * q, Z = -x * q + z * c;
      for (const e of [-1, 1]) {
        const k = (R + e * h) / R;
        p.push(X * k + ox, 0, Z * k + oz);
        uv.push((e + 1) / 2, a * 0.42);
      }
    }
    return { mesh: strip(p, uv, N, opacity), opacity, perRadian: N / end };
  };
  const circles = [-1, 1].flatMap((side) => [circle(side * SPIN.rearX, SPIN.rearZ, 0.36, 0.62, side), circle(side * 0.82, 1.75, 0.2, 0.24, side)]);
  let exits: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  await pause();
  const smoke = buildSmoke(pad);
  await pause();

  const fit = () => (VIEW * Math.min(s.W / s.H, 0.62)) / 4.15;
  /** Where the pivot of the car is, relative to its origin: it turns round a point ahead of the cockpit, and leaves round its front axle. */
  const pivot = (spin: number, q: THREE.Quaternion, q1: THREE.Quaternion, scale: number) =>
    new THREE.Vector3(SPIN.x * spin, 0.4 * (1 - spin), mix(0.1, SPIN.z, spin)).applyQuaternion(q)
      .add(new THREE.Vector3(0, 0, FRONT_AXLE).applyQuaternion(q1)).sub(new THREE.Vector3(0, 0, FRONT_AXLE).applyQuaternion(q)).multiplyScalar(scale);

  /** The path the rear tires really take through the last turn and out of the top, in floor coordinates. */
  const buildExits = () => {
    for (const m of exits) {
      pad.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    const scale = fit() * 0.76, points: number[][] = [[], []], uvs: number[][] = [[], []], last: (THREE.Vector3 | null)[] = [null, null], run = [0, 0];
    for (let i = 0; i <= EXIT_STEPS; i++) {
      const go = i / EXIT_STEPS, angle = angleAt(mix(...F.go, go)), turn = smooth(part(go, 0, 0.75)), spin = 1 - turn;
      const ground = turned(0, 0, -0.08 * spin).multiply(turned(mix(0.98, 1.45, turn), 0, 0)), q0 = ground.clone().multiply(turned(0, SPIN.yaw + angle, 0)), q = ground.clone().multiply(turned(0, SPIN.yaw + angle + snake(go), 0));
      const [wx, wz] = wander(angle), at = new THREE.Vector3(wx * spin, 0, wz * spin).applyQuaternion(ground).multiplyScalar(scale).sub(pivot(spin, q0, q, scale));
      at.y += away(go) * VIEW;
      const back = ground.clone().invert();
      for (const k of [0, 1]) {
        const edges = [-0.2, 0.2].map((d) => new THREE.Vector3((k ? 0.8 : -0.8) + d, 0.01, -1.75).applyQuaternion(q).multiplyScalar(scale).add(at).applyQuaternion(back).divideScalar(scale));
        run[k] += last[k]?.distanceTo(edges[0]) ?? 0;
        last[k] = edges[0];
        edges.forEach((p, j) => {
          points[k].push(p.x, p.y, p.z);
          uvs[k].push(j, run[k] * 0.17);
        });
      }
    }
    exits = [0, 1].map((k) => {
      const m = strip(points[k], uvs[k], EXIT_STEPS, 0.85);
      m.visible = false;
      return m;
    });
  };

  /** The words on the floor, each row stretched to the full width. */
  const buildLetters = () => {
    const { W, H, wide, nav } = s, rows = wide ? ["FORMULA", "ONE"] : ["FORM", "ULA", "ONE"], margin = wide ? 0.05 : 0.055, w = wide ? 2048 : 1024, h = Math.min(2048, Math.round((w * H) / W)), y0 = (nav + 6) / H;
    const t = new THREE.CanvasTexture(sheet(w, h, (c) => {
      const row = ((0.965 - y0) * h) / rows.length;
      c.fillStyle = "#fff";
      c.font = `800 200px ${s.sans}`;
      rows.forEach((text, i) => {
        const m = c.measureText(text), l = m.actualBoundingBoxLeft;
        c.save();
        c.translate(w * margin, y0 * h + i * row + row * 0.03);
        c.scale((w * (1 - 2 * margin)) / (l + m.actualBoundingBoxRight), (row * 0.94) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
        c.fillText(text, l, m.actualBoundingBoxAscent);
        c.restore();
      });
    }));
    t.anisotropy = 8;
    u.ta.value?.dispose();
    u.ta.value = t;
    u.asp.value = W / H;
    u.k.value = FLOOR;
    const tall = 2 * (DISTANCE + 4) * Math.tan(Math.PI / 12);
    floor.scale.set(((tall * W) / H) * FLOOR, tall * FLOOR, 1);
    renderer.initTexture(t);
  };

  const aim = () => {
    camera.aspect = s.W / s.H;
    camera.setViewOffset(s.W, s.H, 0, 0, s.W, s.V);
  };
  let speed = 0, burnout: Burnout | null = null;
  const rear = new THREE.Vector3();

  const me = {
    smoke,
    async resize(wait: Pause) {
      aim();
      buildLetters();
      await wait();
      buildExits();
    },
    /** One step of everything that lives by the clock. */
    step(dt: number) {
      speed += (clamp(s.dr * 14, -1, 1) - speed) * follow(dt, 7.67);
      smoke.step(dt, angleAt(s.f), s.still, burnout);
    },
    draw() {
      const { f, time, look, still } = s, { heat, slip } = drive;
      const { settle, level } = entering(f), go = leaving(f), up = part(f, ...F.up), scaleTo = fit();
      const turn = smooth(part(go, 0, 0.75)), spin = smooth(part(f, SPIN.from - 0.1, 3.3)) * (1 - turn), angle = angleAt(f), slide = slip * spin;
      const smoking = still ? 0 : burn(go), fish = tail(go, time, still), buzz = still ? 0 : Math.max(spin * (0.35 + heat), smoking * 1.5);
      // Drives in nose up, does one circle, leaves by the top.
      const pitch = mix(mix(1.5, 0.98, level), 1.45, turn), roll = -0.08 * level * (1 - turn), ground = turned(0, 0, roll).multiply(turned(pitch, 0, 0));
      const q = ground.clone().multiply(turned(0, SPIN.yaw + angle + (drive.turn + slide) * (1 - turn), 0)), q1 = q.clone().multiply(turned(0, fish, 0));
      const scale = scaleTo * mix(1.12, 0.76, smooth(part(f, 2.7, 3.3))) * mix(1.25, 1, settle), gone = away(go) * VIEW, y = mix(-VIEW * 1.05, -VIEW * 0.015, overshoot(settle)) + Math.sin(time * 31) * 0.008;
      const mid = pivot(spin, q, q1, scale), [wx, wz] = wander(angle), drift = new THREE.Vector3(wx * spin, 0, wz * spin).applyQuaternion(ground).multiplyScalar(scale);
      car.visible = go < 1;
      car.quaternion.copy(q1);
      car.scale.setScalar(scale);
      car.position.set(drift.x - mid.x + Math.sin(time * 37) * 0.006 + Math.sin(time * 71) * 0.007 * buzz, drift.y + y + gone - mid.y + Math.sin(time * 83) * 0.007 * buzz, drift.z + 1 - mid.z);
      // The body leans out of the turn and squats on the power; the wheels stay down.
      chassis.rotation.set(-0.022 * spin * (0.6 + heat * 0.6) - 0.03 * smoking + Math.sin(time * 59) * 0.002 * buzz, 0, 0.05 * spin * (0.7 + heat * 0.5) + slide * 0.16 + fish * 0.5);
      chassis.position.y = 0.012 * spin + Math.sin(time * 67) * 0.004 * buzz;
      for (const w of wheels) {
        w.tire.rotation.x = f * 26 + (w.front ? 0 : angle * 5 + time * (23 * spin + 38 * smoking));
        if (w.front) w.hub.rotation.y = -spin * (0.42 + 0.09 * Math.sin(angle * 2.3) + clamp(slide * 1.3, -0.35, 0.35)) - fish * 1.6;
      }

      pad.position.set(0, y + up * VIEW * 1.06, 1);
      pad.scale.setScalar(scale);
      pad.quaternion.copy(ground);
      const marks = 1 - smooth(part(go, 0.8, 1));
      for (const c of circles) {
        c.mesh.visible = angle > 0.02;
        c.mesh.geometry.setDrawRange(0, Math.floor(angle * c.perRadian) * 6);
        c.mesh.material.opacity = c.opacity * marks;
      }
      for (const m of exits) {
        m.visible = go > 0 && marks > 0;
        m.material.opacity = 0.85 * marks;
        m.geometry.setDrawRange(EXIT_SKIP * 6, Math.max(0, Math.floor(go * EXIT_STEPS) - EXIT_SKIP) * 6);
      }
      smoke.draw(smokeGone(go));
      burnout = null;
      if (smoking > 0.05) {
        const back = ground.clone().invert();
        burnout = {
          k: smoking,
          at: [-1, 1].map((side) => new THREE.Vector3(side * 0.8, -0.2, -1.95).applyQuaternion(q1).multiplyScalar(scale).add(car.position).sub(pad.position).applyQuaternion(back).divideScalar(scale)),
          back: new THREE.Vector3(0, 0, -1).applyQuaternion(q1).applyQuaternion(back),
        };
      }
      world.position.set(Math.sin(time * 47) * 0.022 * spin * heat, Math.sin(time * 53 + 1) * 0.022 * spin * heat, 0);

      u.cA.value.set(...look.floor[0]);
      u.cB.value.set(...look.floor[1]);
      u.cL.value.set(...look.floor[2]);
      u.cE.value.set(...(hex(look.red).map((c) => c / 255) as [number, number, number]));
      u.t.value = time;
      u.vel.value = speed;
      u.inn.value = lettersIn(f);
      u.k.value = FLOOR * lettersSize(f);
      // The letters go above its rear wing. Heights here run 0 at the bottom of the layout to 1 at its top.
      const wing = 1 - ((1 - rear.set(0, 0.6, -2.75).applyQuaternion(car.quaternion).multiplyScalar(scale).add(car.position).project(camera).y) / 2) * (s.V / s.H);
      const wiped = go <= 0 ? 0 : go >= 1 ? 1.2 : Math.max(0, mix(-0.02, wing, part(go, 0, 0.3)));
      drive.wake = Math.min(wiped, 1.05) + 0.75 * smooth(part(f, mix(...F.go, 0.55), F.up[0]));
      u.edge.value = drive.wake;
      rub.value = go > 0 ? drive.wake : -1;
      rubHeight.value = s.H * s.dpr;
      rubFrom.value = (s.V - s.H) * s.dpr;
      u.even.value = smooth(part(go, 0.1, 0.7));
      u.spin.value = 0.55 * Math.sin(angle / 2) * (1 - turn) + speed * spin * 0.8;
      u.car.value.set(0.5, 0.5 + y / VIEW);
      renderer.render(scene, camera);
    },
    dispose() {
      rubberTexture.dispose();
      for (const t of smoke.textures) t.dispose();
      disposeScene(scene);
    },
  };
  await me.resize(pause);
  await pause();
  // Every part must be visible once, or its shader is compiled in the middle of a scroll.
  await compile(s, renderer, scene, camera, pause);
  for (const t of [shade, rubberTexture, ...smoke.textures]) renderer.initTexture(t);
  return me;
}
