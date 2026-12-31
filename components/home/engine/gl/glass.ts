/**
 * The glass at the end of "How I got here". What was in view (the light, the headlines, the list) is first drawn again,
 * exactly where it was on the page and as sharp, so that the page can go without anything being seen to happen. Then that
 * one picture is looked at through a lens: as we back away it streaks outwards and bends, its edge goes out of focus and
 * splits into colors, and light is thrown back from the pieces of glass inside. The camera around it is camera.ts, and once
 * that has turned its back, only the camera is drawn.
 */
import * as THREE from "three";
import { clamp } from "../math";
import type { Shot } from "../scenes/memory";
import type { Stage } from "../stage";
import { buildBody } from "./camera";
import { compile, disposeScene, type Pause } from ".";

/** The picture reaches this much further than the window on each side: a lens takes in more than was seen. */
const ROOM = 0.3;

const WORDS_V = /* glsl */ `
uniform mat4 m; uniform vec4 box; uniform vec2 size, room;
varying vec2 at;
void main() {
  at = uv;
  vec4 p = m * vec4(box.xy + vec2(uv.x, 1.0 - uv.y) * box.zw, 0.0, 1.0);
  gl_Position = vec4((p.xy - size * 0.5 * p.w) * vec2(2.0, -2.0) / (size * room), 0.0, p.w);
}`;
const WORDS_F = /* glsl */ `
uniform sampler2D near, far; uniform float soft, seen, dusk; uniform vec3 tint;
varying vec2 at;
void main() {
  vec4 c = mix(texture2D(near, at), texture2D(far, at), soft);
  float a = c.a * seen;
  // By day the words are dark. In the glass they are light, like everything seen in one.
  gl_FragColor = vec4(mix(c.rgb, tint * c.a, dusk) * seen, a * (1.0 - dusk));
}`;
const FULL = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const GLASS_F = /* glsl */ `
precision highp float;
uniform sampler2D field; uniform vec2 size, room, c, c0; uniform vec3 color; uniform vec4 turn; uniform float ratio, R, R0, bend, glass, yaw, rush, sweep;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/* The picture ends up larger in the lens than it was on the page, so that it fills it. */
vec4 light(vec2 q, float lod) { q *= 1.0 - 0.42 * glass; return textureLod(field, ((c0 + q * R0) / size - 0.5) * vec2(1.0, -1.0) / room + 0.5, lod); }
/* A patch of light with soft edges, bent the way the front glass is. */
float patchOf(vec2 q, vec2 at, vec2 half_, float turn, float soft) {
  q -= at;
  q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
  q.y += q.x * q.x * 0.9;
  vec2 d = smoothstep(half_ + soft, half_ - soft, abs(q));
  return d.x * d.y;
}
/* The grain over the page (scenes/light.ts), which goes as this becomes a lens. */
vec3 film(vec3 col, vec2 p) { vec2 n = floor(p); return mix(col, vec3(step(0.5, hash(n))), hash(n + 31.0) * 0.05 * (1.0 - glass)); }
float ringOf(float r, float at, float w) { return exp(-pow((r - at) / w, 2.0)); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, 0.0) / ratio;
  p.y = size.y - gl_FragCoord.y / ratio;
  // Laid on the lens however that is turned.
  vec2 d0 = (p - c) / R, q = vec2(dot(turn.xy, d0), dot(turn.zw, d0));
  float r = length(q), a = atan(q.y, q.x), px = 1.0 / R;
  float inside = 1.0 - smoothstep(1.0 - px * 1.5, 1.0, r);
  if (inside <= 0.0) { gl_FragColor = vec4(color, 1.0); return; }
  // Still the view itself: each pixel as it was.
  if (bend <= 0.0 && glass <= 0.0 && rush <= 0.0) {
    vec4 l = light(q, 0.0);
    gl_FragColor = vec4(mix(color, film(color * (1.0 - l.a) + l.rgb, p), inside), 1.0);
    return;
  }

  // Bent, more and more towards the edge, and not the same on every side.
  float side = 0.5 + 0.5 * sin(a * 1.0 - 0.7) , r2 = r * r;
  vec2 b = q * (1.0 + bend * (0.16 * r2 + (0.55 + 0.35 * side) * pow(r, 7.0)));
  // Out of focus all over as we draw away, the middle too: it was sharp only while it was the view itself.
  float blur = r2 * (bend * 0.030 * r2 * (0.35 + side) + 0.004 * glass), split = bend * 0.022 * r2 * r2 * (0.4 + side) + 0.0015 * glass;
  // Few samples, each of them already soft: no grain, no rings.
  float lod = log2(max(1.0, max(blur, rush * 0.008 * r2 * r2) * R0 * 0.2 * ratio)), start = 0.4;
  vec4 sum = vec4(0.0); vec3 weight = vec3(0.0);
  for (int i = 0; i < 18; i++) {
    float k = (float(i) + 0.5) / 18.0, w = k * 2.0 - 1.0, ang = float(i) * 2.39996 + start;
    float o = fract(float(i) * 0.618034 + 0.31);
    vec4 l = light(b * (1.0 + split * (o * 2.0 - 1.0) + rush * (k - 0.5) * (0.08 * r2 * r2)) + vec2(cos(ang), sin(ang)) * sqrt(k) * blur, lod);
    vec3 hue = mix(vec3(1.0), clamp(vec3(1.7 - 2.6 * o, 1.35 - 2.2 * abs(o - 0.5) * 2.0, 2.6 * o - 0.9), 0.0, 1.7), clamp(split * 60.0, 0.0, 1.0));
    sum.rgb += l.rgb * hue; sum.a += l.a; weight += hue;
  }
  sum.rgb /= weight; sum.a /= 18.0;

  // Deep in a lens it is dark, with a trace of blue.
  vec3 deep = mix(vec3(0.030, 0.036, 0.052), vec3(0.004, 0.005, 0.008), smoothstep(0.0, 0.85, r));
  vec3 base = mix(color, deep, glass);
  // Where many lights lie on each other they stay a color, not a white patch.
  vec3 lights = sum.rgb * (1.0 + 0.35 * bend + 0.3 * glass);
  vec3 col = base * (1.0 - sum.a) + lights / (1.0 + 0.5 * bend * lights);

  vec2 v = vec2(yaw, -0.22);
  // The same light thrown back by the pieces inside: upside down, smaller, in the color of their coating.
  vec3 back = light(-q * 1.9 + v * 0.35, lod + 4.0).rgb * vec3(0.30, 0.62, 0.66) + light(-q * 3.4 - v * 0.5, lod + 5.0).rgb * vec3(0.75, 0.42, 0.22) + light(q * 2.6 - v * 0.9, lod + 4.5).rgb * vec3(0.44, 0.34, 0.72);
  col += back * 0.2 * glass * smoothstep(0.95, 0.3, r);
  // The barrel, and the edges of the pieces further in. They move against each other when we pass.
  float r1 = length(q - v * 0.05), rr = length(q - v * 0.10), r3 = length(q - v * 0.17);
  col *= mix(1.0, 1.0 - 0.72 * smoothstep(0.70, 0.93, r1), glass);
  float lit = pow(max(0.0, cos(a + 2.3)), 3.0), low = pow(max(0.0, cos(a - 0.75)), 5.0);
  col += glass * (vec3(0.34, 0.42, 0.52) * ringOf(r1, 0.80, 0.007) * (0.10 + 0.8 * low) + vec3(0.42, 0.34, 0.26) * ringOf(rr, 0.62, 0.006) * (0.06 + 0.55 * lit) + vec3(0.20, 0.34, 0.38) * ringOf(r3, 0.42, 0.012) * (0.10 + 0.45 * low));
  col *= mix(1.0, 0.45 + 0.55 * smoothstep(0.16, 0.30, r3), glass * 0.8);

  // A window somewhere to the left of us, and the sky low on the right.
  float w1 = patchOf(q, vec2(-0.40, -0.50) + v * 0.16, vec2(0.21, 0.13), -0.62, 0.035), bar = smoothstep(0.012, 0.03, abs(dot(q - vec2(-0.40, -0.50) - v * 0.16, vec2(0.82, -0.57))));
  float shine = glass * glass;
  col += shine * vec3(0.80, 0.86, 0.92) * w1 * bar * 0.15 * (0.55 + 0.45 * smoothstep(0.35, 0.8, r));
  col += shine * vec3(0.16, 0.10, 0.26) * smoothstep(0.55, 1.0, r) * low * 0.45;
  col += shine * vec3(0.10, 0.22, 0.26) * smoothstep(0.62, 0.98, r) * lit * 0.4;

  // The edge: dark, then a thin line where all of the light goes at once, split into its colors.
  float rim = smoothstep(0.90, 0.985, r) * bend;
  col *= 1.0 - 0.85 * rim;
  float w = 0.006 + 0.010 * side;
  vec3 line = vec3(ringOf(r, 0.972 - split * 0.10, w), ringOf(r, 0.978, w), ringOf(r, 0.984 + split * 0.06, w));
  col += line * bend * (0.10 + 0.75 * lit + 0.40 * low) * vec3(0.92, 0.96, 1.0);

  // A glint goes across the front of it as we back away.
  float across = dot(q, vec2(0.83, 0.56)) - mix(-1.5, 1.5, sweep), gone = sin(3.14159 * sweep);
  col += vec3(0.78, 0.86, 1.0) * gone * (exp(-across * across / 0.05) * 0.05);

  col = film(col, p);
  col += (hash(gl_FragCoord.xy + 7.0) - 0.5) * (1.6 / 255.0 + 0.012 * glass);
  // Around it, the dark: the page shows only through the camera's eyepiece.
  gl_FragColor = vec4(mix(color, clamp(col, 0.0, 1.0), inside), 1.0);
}`;

export async function buildGlass(s: Stage, renderer: THREE.WebGLRenderer, pause: Pause) {
  const body = await buildBody(renderer);
  const eye = new THREE.Camera(), blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  const target = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const words = new THREE.Scene(), glass = new THREE.Scene(), plane = new THREE.PlaneGeometry(1, 1), full = new THREE.PlaneGeometry(2, 2);
  const TINTS = [[0.80, 0.86, 0.95], [0.95, 0.86, 0.72], [0.76, 0.88, 0.88]];
  const word = (i: number) => {
    const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      vertexShader: WORDS_V, fragmentShader: WORDS_F, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { m: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector4() }, size: { value: new THREE.Vector2() }, room: { value: new THREE.Vector2() }, near: { value: blank }, far: { value: blank }, soft: { value: 0 }, seen: { value: 0 }, dusk: { value: 0 }, tint: { value: new THREE.Vector3(...TINTS[i % 3]) } },
    }));
    m.frustumCulled = false;
    words.add(m);
    return m;
  };
  const list = [word(0)];
  const u = {
    field: { value: target.texture }, size: { value: new THREE.Vector2(1, 1) }, c: { value: new THREE.Vector2() }, c0: { value: new THREE.Vector2() }, color: { value: new THREE.Vector3() },
    ratio: { value: 1 }, R: { value: 1 }, R0: { value: 1 }, turn: { value: new THREE.Vector4(1, 0, 0, 1) }, bend: { value: 0 }, glass: { value: 0 }, yaw: { value: 0 }, room: { value: new THREE.Vector2(1, 1) }, rush: { value: 0 }, sweep: { value: 0 },
  };
  const pane = new THREE.Mesh(full, new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: GLASS_F, uniforms: u, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true, blending: THREE.NoBlending }));
  pane.frustumCulled = false;
  glass.add(pane);
  await compile(s, renderer, words, eye, pause);
  await compile(s, renderer, glass, eye, pause);
  await compile(s, renderer, body.scene, body.eye, pause);

  // One texture for each picture, for as long as that picture is used.
  const kept = new Map<HTMLCanvasElement, THREE.Texture>();
  const texture = (c: HTMLCanvasElement) => {
    let t = kept.get(c);
    if (!t) {
      kept.set(c, (t = new THREE.CanvasTexture(c)));
      t.premultiplyAlpha = true;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
    }
    return t;
  };
  // What is behind the menu, by day. The graphics card hands it over when it is done, a frame or two later: waiting for it
  // took longer than all of the drawing.
  const gl = renderer.getContext() as WebGL2RenderingContext, buffer = gl.createBuffer();
  let read: { sync: WebGLSync; w: number; h: number } | null = null, behind: Shot["behind"], pixels = new Uint8Array(0), known = "";
  const collect = (ratio: number) => {
    if (!read || gl.getSyncParameter(read.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    const { w, h } = read;
    if (pixels.length !== w * h * 4) pixels = new Uint8Array(w * h * 4);
    gl.deleteSync(read.sync);
    read = null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    behind = (x, y) => {
      // Around the point, not at it: the leather glints. From the bottom row up.
      let light = 0, solid = 0;
      for (let dy = -6; dy <= 6; dy += 3) for (let dx = -6; dx <= 6; dx += 3) {
        const i = ((h - 1 - clamp(Math.floor((y + dy) * ratio), 0, h - 1)) * w + clamp(Math.floor((x + dx) * ratio), 0, w - 1)) * 4;
        solid += pixels[i + 3];
        light += pixels[i] * 0.21 + pixels[i + 1] * 0.72 + pixels[i + 2] * 0.07;
      }
      return solid / 25 > 128 && light / 25 < 115;
    };
  };
  return {
    draw(shot: Shot) {
      const { W, V } = s, ratio = renderer.getPixelRatio();
      // The canvas's own pixels, with a whole number of them added on each side: in the middle one lands on one.
      const cw = Math.floor(W * ratio), ch = Math.floor(V * ratio), w = cw + 2 * Math.ceil(cw * ROOM), h = ch + 2 * Math.ceil(ch * ROOM);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      u.room.value.set(w / cw, h / ch);
      const used = new Set(shot.words.flatMap((o) => o.views));
      if (used.size) for (const [c, t] of kept) if (!used.has(c)) {
        t.dispose();
        kept.delete(c);
      }
      while (list.length < shot.words.length) list.push(word(list.length));
      list.forEach((mesh, i) => {
        const o = shot.words[i], v = mesh.material.uniforms;
        if (!(mesh.visible = !!o)) return;
        const last = o.views.length - 1, at = clamp(o.soft, 1, last + 1) - 1, low = Math.min(last - 1, Math.floor(at));
        v.near.value = texture(o.views[low]);
        v.far.value = texture(o.views[low + 1]);
        v.soft.value = at - low;
        v.seen.value = o.seen;
        v.dusk.value = shot.glass;
        v.room.value.copy(u.room.value);
        v.m.value.fromArray(o.m.toFloat32Array());
        v.box.value.set(...o.box);
        v.size.value.set(W, V);
      });
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(words, eye);
      renderer.setRenderTarget(null);
      u.size.value.set(W, V);
      u.c.value.set(shot.x, shot.y);
      u.c0.value.set(shot.x0, shot.y0);
      u.color.value.set(...shot.color).divideScalar(255);
      Object.assign(u.ratio, { value: ratio });
      for (const k of ["R0", "bend", "glass", "rush", "sweep"] as const) u[k].value = shot[k];
      // Its back turned, there is no glass to see: only the dark is painted, the same way as before.
      u.R.value = shot.lens ? shot.R : 0.001;
      u.turn.value.set(...(shot.lens ?? [1, 0, 0, 1]));
      // Which way the light moves over the glass, from how we are turned to it.
      u.yaw.value = 0.9 * (1 - shot.glass) - 2.4 * shot.body.angle;
      renderer.render(glass, eye);
      body.draw(renderer, shot.body, W, V);
      if (!s.look.day) return;
      // Through the screen's hole there is nothing, which is not dark.
      collect(ratio);
      shot.behind = behind;
      // At rest too, until the last picture has been read. The same one is not read twice.
      const key = [shot.R, shot.x, shot.y, shot.bend, shot.body.angle, W, V].join();
      if (read) return s.kick();
      if (key === known) return;
      known = key;
      const w1 = cw, h1 = Math.floor(s.nav * ratio);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, w1 * h1 * 4, gl.STREAM_READ);
      gl.readPixels(0, ch - h1, w1, h1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) read = { sync, w: w1, h: h1 };
      s.kick();
    },
    dispose() {
      disposeScene(words);
      disposeScene(glass);
      body.dispose();
      for (const t of kept.values()) t.dispose();
      target.dispose();
    },
  };
}
