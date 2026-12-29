/**
 * The glass at the end of "How I got here". First what is left of the words is drawn as light, exactly where it was on the
 * page. Then that picture is looked at through a lens: it bends and is pressed together towards the edge, which goes out of
 * focus unevenly and splits into colors, and light is thrown back from the pieces of glass inside. No text ever gets in here,
 * only the pictures of it that are furthest out of focus. The camera around it is drawn by scenes/camera.ts.
 */
import * as THREE from "three";
import { clamp } from "../math";
import type { Shot } from "../scenes/memory";
import type { Stage } from "../stage";
import { compile, disposeScene, type Pause } from ".";

/** The picture of the words reaches this much further than the window: a lens takes in more than was seen. */
const ROOM = 1.6;

const WORDS_V = /* glsl */ `
uniform mat4 m; uniform vec4 box; uniform vec2 size;
varying vec2 at;
void main() {
  at = uv;
  vec4 p = m * vec4(box.xy + vec2(uv.x, 1.0 - uv.y) * box.zw, 0.0, 1.0);
  gl_Position = vec4((p.xy - size * 0.5 * p.w) * vec2(2.0, -2.0) / (size * ${ROOM.toFixed(1)}), 0.0, p.w);
}`;
const WORDS_F = /* glsl */ `
uniform sampler2D near, far; uniform float soft, seen, dusk, bend; uniform vec3 tint; uniform vec4 box;
varying vec2 at;
float hash(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
void main() {
  vec4 c = mix(texture2D(near, at), texture2D(far, at), soft);
  // Then the brighter places in the words are all that is left, each a disc of its own size and strength.
  float wide = box.z / box.w, n = floor(wide * 2.6), melt = smoothstep(0.15, 0.85, bend);
  vec4 discs = vec4(0.0);
  for (int j = -2; j <= 2; j++) {
    float id = floor(at.x * n) + float(j), k = id * 5.0 + n;
    vec2 m = vec2((id + 0.15 + 0.7 * hash(k)) / n, 0.5 + (hash(k + 1.0) - 0.5) * 0.3);
    float d = length((at - m) * vec2(wide, 1.0)) / (0.12 + 0.24 * hash(k + 2.0));
    discs += texture2D(far, m) * (smoothstep(1.0, 0.86, d) * (0.62 + 0.38 * d * d)) * (0.25 + 1.5 * pow(hash(k + 3.0), 2.0));
  }
  c = mix(c, min(discs, 1.0), melt);
  float a = c.a * seen;
  // By day the words are dark. In the glass they are light, like everything seen in one.
  gl_FragColor = vec4(mix(c.rgb, tint * c.a, dusk) * seen, a * (1.0 - dusk));
}`;
const FULL = /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const GLASS_F = /* glsl */ `
precision highp float;
uniform sampler2D field, photo; uniform vec2 size, c, c0; uniform vec3 color; uniform float ratio, R, R0, slim, bend, glass, red, yaw;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/* The words end up larger in the lens than they were on the page, so that they fill it. */
vec4 light(vec2 q, float lod) { q *= 1.0 - 0.42 * glass; return textureLod(field, ((c0 + q * R0) / size - 0.5) * vec2(1.0, -1.0) / ${ROOM.toFixed(1)} + 0.5, lod); }
/* A patch of light with soft edges, bent the way the front glass is. */
float patchOf(vec2 q, vec2 at, vec2 half_, float turn, float soft) {
  q -= at;
  q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
  q.y += q.x * q.x * 0.9;
  vec2 d = smoothstep(half_ + soft, half_ - soft, abs(q));
  return d.x * d.y;
}
float ringOf(float r, float at, float w) { return exp(-pow((r - at) / w, 2.0)); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, 0.0) / ratio;
  p.y = size.y - gl_FragCoord.y / ratio;
  vec2 q = (p - c) / (R * vec2(slim, 1.0));
  float r = length(q), a = atan(q.y, q.x), px = 1.0 / R;
  float inside = 1.0 - smoothstep(1.0 - px * 1.5, 1.0, r);
  if (inside <= 0.0) { gl_FragColor = vec4(0.0); return; }

  // Bent, more and more towards the edge, and not the same on every side.
  float side = 0.5 + 0.5 * sin(a * 1.0 - 0.7) , r2 = r * r;
  vec2 b = q * (1.0 + bend * (0.16 * r2 + (0.55 + 0.35 * side) * pow(r, 7.0)));
  float blur = bend * (0.014 + 0.07 * r2 * (0.35 + side)) + 0.03 * glass, split = bend * 0.022 * r2 * (0.4 + side) + 0.004 * glass;
  // Few samples, each of them already soft: no grain, no rings.
  float lod = log2(max(1.0, blur * R0 * 0.2)), start = 0.4;
  vec4 sum = vec4(0.0); vec3 weight = vec3(0.0);
  for (int i = 0; i < 18; i++) {
    float k = (float(i) + 0.5) / 18.0, w = k * 2.0 - 1.0, ang = float(i) * 2.39996 + start;
    float o = fract(float(i) * 0.618034 + 0.31);
    vec4 l = light(b * (1.0 + split * (o * 2.0 - 1.0)) + vec2(cos(ang), sin(ang)) * sqrt(k) * blur, lod);
    vec3 hue = mix(vec3(1.0), clamp(vec3(1.7 - 2.6 * o, 1.35 - 2.2 * abs(o - 0.5) * 2.0, 2.6 * o - 0.9), 0.0, 1.7), clamp(split * 60.0, 0.0, 1.0));
    sum.rgb += l.rgb * hue; sum.a += l.a; weight += hue;
  }
  sum.rgb /= weight; sum.a /= 18.0;

  // Deep in a lens it is dark, with a trace of blue.
  vec3 deep = mix(vec3(0.030, 0.036, 0.052), vec3(0.004, 0.005, 0.008), smoothstep(0.0, 0.85, r));
  vec3 base = mix(color, deep, glass);
  // Where many lights lie on each other they stay a color, not a white patch.
  vec3 lights = sum.rgb * (1.0 + 0.9 * bend + 1.2 * glass);
  vec3 col = base * (1.0 - sum.a) + lights / (1.0 + 0.5 * bend * lights);

  vec2 v = vec2(yaw, -0.22);
  // The same light thrown back by the pieces inside: upside down, smaller, in the color of their coating.
  vec3 back = light(-q * 1.9 + v * 0.35, lod + 0.5).rgb * vec3(0.30, 0.62, 0.66) + light(-q * 3.4 - v * 0.5, lod + 1.5).rgb * vec3(0.75, 0.42, 0.22) + light(q * 2.6 - v * 0.9, lod + 1.0).rgb * vec3(0.44, 0.34, 0.72);
  col += back * 0.42 * glass * smoothstep(0.95, 0.3, r);
  // The barrel, and the edges of the pieces further in. They move against each other when we pass.
  float r1 = length(q - v * 0.05), rr = length(q - v * 0.10), r3 = length(q - v * 0.17);
  col *= mix(1.0, 1.0 - 0.72 * smoothstep(0.70, 0.93, r1), glass);
  float lit = pow(max(0.0, cos(a + 2.3)), 3.0), low = pow(max(0.0, cos(a - 0.75)), 5.0);
  col += glass * (vec3(0.34, 0.42, 0.52) * ringOf(r1, 0.80, 0.007) * (0.10 + 0.8 * low) + vec3(0.42, 0.34, 0.26) * ringOf(rr, 0.62, 0.006) * (0.06 + 0.55 * lit) + vec3(0.20, 0.34, 0.38) * ringOf(r3, 0.42, 0.012) * (0.10 + 0.45 * low));
  col *= mix(1.0, 0.45 + 0.55 * smoothstep(0.16, 0.30, r3), glass * 0.8);

  // What it is about to photograph, in the curve of the front glass: a color first, then nearly a picture.
  if (red > 0.0) {
    vec2 f = q - vec2(0.10 - yaw * 0.2, 0.34);
    f *= 1.0 + 0.55 * dot(f, f);
    f.y += f.x * f.x * 0.42;
    vec2 uv = f / vec2(1.62, 1.05) + 0.5;
    vec2 e = smoothstep(vec2(0.0), vec2(0.28), uv) * smoothstep(vec2(1.0), vec2(0.72), uv);
    vec3 seen = textureLod(photo, vec2(uv.x, 1.0 - uv.y), mix(6.0, 2.4, red)).rgb;
    col += seen * seen * 1.25 * e.x * e.y * smoothstep(0.0, 0.55, red) * smoothstep(0.97, 0.72, r) * (0.62 + 0.38 * smoothstep(0.1, 0.7, r));
  }

  // A window somewhere to the left of us, and the sky low on the right.
  float w1 = patchOf(q, vec2(-0.40, -0.50) + v * 0.16, vec2(0.21, 0.13), -0.62, 0.035), bar = smoothstep(0.012, 0.03, abs(dot(q - vec2(-0.40, -0.50) - v * 0.16, vec2(0.82, -0.57))));
  col += glass * vec3(0.80, 0.86, 0.92) * w1 * bar * 0.46 * (0.55 + 0.45 * smoothstep(0.35, 0.8, r));
  col += glass * vec3(0.16, 0.10, 0.26) * smoothstep(0.55, 1.0, r) * low * 0.9;
  col += glass * vec3(0.10, 0.22, 0.26) * smoothstep(0.62, 0.98, r) * lit * 0.8;

  // The edge: dark, then a thin line where all of the light goes at once, split into its colors.
  float rim = smoothstep(0.90, 0.985, r) * bend;
  col *= 1.0 - 0.85 * rim;
  float w = 0.006 + 0.010 * side;
  vec3 line = vec3(ringOf(r, 0.972 - split * 0.10, w), ringOf(r, 0.978, w), ringOf(r, 0.984 + split * 0.06, w));
  col += line * bend * (0.10 + 0.75 * lit + 0.40 * low) * vec3(0.92, 0.96, 1.0);

  col += (hash(gl_FragCoord.xy + 7.0) - 0.5) * (1.6 / 255.0 + 0.012 * glass);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * inside, inside);
}`;

export async function buildGlass(s: Stage, renderer: THREE.WebGLRenderer, pause: Pause) {
  const eye = new THREE.Camera(), blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  blank.needsUpdate = true;
  const target = new THREE.WebGLRenderTarget(2, 2, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const words = new THREE.Scene(), glass = new THREE.Scene(), plane = new THREE.PlaneGeometry(1, 1), full = new THREE.PlaneGeometry(2, 2);
  const TINTS = [[0.80, 0.86, 0.95], [0.95, 0.86, 0.72], [0.76, 0.88, 0.88]];
  const word = (i: number) => {
    const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      vertexShader: WORDS_V, fragmentShader: WORDS_F, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { m: { value: new THREE.Matrix4() }, box: { value: new THREE.Vector4() }, size: { value: new THREE.Vector2() }, near: { value: blank }, far: { value: blank }, soft: { value: 0 }, seen: { value: 0 }, dusk: { value: 0 }, bend: { value: 0 }, tint: { value: new THREE.Vector3(...TINTS[i % 3]) } },
    }));
    m.frustumCulled = false;
    words.add(m);
    return m;
  };
  const list = [word(0)];
  const u = {
    field: { value: target.texture }, photo: { value: blank as THREE.Texture }, size: { value: new THREE.Vector2(1, 1) }, c: { value: new THREE.Vector2() }, c0: { value: new THREE.Vector2() }, color: { value: new THREE.Vector3() },
    ratio: { value: 1 }, R: { value: 1 }, R0: { value: 1 }, slim: { value: 1 }, bend: { value: 0 }, glass: { value: 0 }, red: { value: 0 }, yaw: { value: 0 },
  };
  const pane = new THREE.Mesh(full, new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader: GLASS_F, uniforms: u, depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true, blending: THREE.NoBlending }));
  pane.frustumCulled = false;
  glass.add(pane);
  await compile(s, renderer, words, eye, pause);
  await compile(s, renderer, glass, eye, pause);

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
  let photo: THREE.Texture | null = null;
  /** The photo the camera ends up behind (photos.ts). Small: it is only a reflection. */
  const seen = () => {
    if (photo) return photo;
    const all = [...s.el("wall").querySelectorAll<HTMLImageElement>("[data-ratio]:not([hidden]) img")], img = all.find((e) => e.closest("[data-hero]"));
    if (!img?.complete || !img.naturalWidth) return blank;
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    c.getContext("2d")!.drawImage(img, 0, 0, 256, 256);
    photo = new THREE.CanvasTexture(c);
    photo.minFilter = THREE.LinearMipmapLinearFilter;
    return photo;
  };

  return {
    draw(shot: Shot) {
      const { W, V } = s, ratio = renderer.getPixelRatio();
      const w = Math.ceil((W * ROOM) / 2), h = Math.ceil((V * ROOM) / 2);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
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
        v.bend.value = shot.bend;
        v.m.value.fromArray(o.m.toFloat32Array());
        v.box.value.set(...o.box);
        v.size.value.set(W, V);
      });
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(words, eye);
      renderer.setRenderTarget(null);
      u.photo.value = seen();
      u.size.value.set(W, V);
      u.c.value.set(shot.x, shot.y);
      u.c0.value.set(shot.x0, shot.y0);
      u.color.value.set(...shot.color).divideScalar(255);
      Object.assign(u.ratio, { value: ratio });
      for (const k of ["R", "R0", "slim", "bend", "glass", "yaw"] as const) u[k].value = shot[k];
      u.red.value = u.photo.value === blank ? 0 : shot.red;
      renderer.render(glass, eye);
    },
    dispose() {
      disposeScene(words);
      disposeScene(glass);
      for (const t of kept.values()) t.dispose();
      photo?.dispose();
      target.dispose();
    },
  };
}
