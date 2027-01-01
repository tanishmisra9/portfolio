import * as THREE from "three";
import type { Drive } from "../drive";
import type { Letter } from "../scenes/name";
import type { LiquidLook } from "../scenes/liquid";
import type { SkillGroup } from "../../content";
import type { Shot } from "../scenes/memory";
import type { Stage } from "../stage";
import { buildBrew } from "./brew";
import { buildCar } from "./car";
import { buildGlass } from "./glass";
import { buildKeys } from "./keys";
import { buildMelt } from "./melt";

/** Lets the page breathe between two pieces of work. Rejects once the work is no longer wanted. */
export type Pause = () => Promise<void>;

/** A soft studio: big lights the car's paint and the keys reflect. The car stands in a red one, as its floor is. */
function studio(renderer: THREE.WebGLRenderer, red = false) {
  const room = new THREE.Scene();
  room.background = red ? new THREE.Color(0.62, 0.04, 0.025) : new THREE.Color(0.5, 0.5, 0.51);
  const light = (x: number, y: number, z: number, w: number, h: number, i: number, glow = false) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: glow && red ? new THREE.Color(2.6, 0.12, 0.05) : new THREE.Color(i, i, i), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  light(-6, 3, 4, 3, 9, 3.4);
  light(6, 5, 2, 2, 8, 2.4);
  light(0, 9, 0, 9, 6, 2.6);
  light(0, -7, 0, 12, 12, 0.1, true);
  light(3, 1, -8, 6, 3, 1.2, true);
  const maker = new THREE.PMREMGenerator(renderer), target = maker.fromScene(room, 0.03);
  maker.dispose();
  disposeScene(room);
  return target;
}

/**
 * Gets a scene ready before it is needed. The graphics card finishes a shader only when it is first drawn with, which would
 * be in the middle of a scroll, so each scene is drawn once into a single pixel. three's own compileAsync does this wait on a
 * timer that cannot be stopped, and throws when the page is left meanwhile.
 */
export async function compile(s: Stage, renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, pause: Pause) {
  renderer.compile(scene, camera);
  const programs = () => (renderer.info.programs ?? []) as (THREE.WebGLProgram & { isReady(): boolean })[];
  do await pause();
  while (programs().some((p) => !p.isReady()));
  renderer.setViewport(0, 0, 1, 1);
  renderer.render(scene, camera);
  renderer.setViewport(0, 0, s.W, s.V);
  renderer.clear();
  // That wiped whatever was showing. It is drawn again before the next frame.
  s.kick();
}

export function disposeScene(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of [o.material].flat() as THREE.Material[]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose();
      m.dispose();
    }
  });
}

interface Parts {
  melt?: Awaited<ReturnType<typeof buildMelt>>;
  car?: Awaited<ReturnType<typeof buildCar>>;
  brew?: Awaited<ReturnType<typeof buildBrew>>;
  keys?: Awaited<ReturnType<typeof buildKeys>>;
  glass?: Awaited<ReturnType<typeof buildGlass>>;
}

/**
 * The five 3D scenes: the melting name, the car, the coffee, the keyboard, the lens. No two are ever on screen together, so they take
 * turns in one canvas and one WebGL context. Loaded after the first view; until a part is ready the page draws without it.
 */
export async function createDeep(s: Stage, context: WebGL2RenderingContext, letters: Letter[], drive: Drive, skills: SkillGroup[]) {
  const renderer = new THREE.WebGLRenderer({ canvas: context.canvas, context });
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  // Asking for the errors makes the page wait for the graphics card.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  const parts: Parts = {};
  let env: THREE.WebGLRenderTarget | null = null, redEnv: THREE.WebGLRenderTarget | null = null, ratio = 0, w = 0, h = 0;

  /** Sizes the drawing buffer for the scene whose turn it is. */
  const take = (r: number) => {
    if (r !== ratio || w !== s.W || h !== s.V) {
      ratio = r;
      w = s.W;
      h = s.V;
      renderer.setDrawingBufferSize(w, h, r);
    }
    renderer.clear();
  };

  let lensing: Promise<void> | null = null;

  return {
    parts,
    canvas: context.canvas as HTMLCanvasElement,
    async build(pause: Pause) {
      await pause();
      take(s.dpr);
      await pause();
      parts.melt = await buildMelt(s, renderer, letters, pause);
      s.kick();
      await pause();
      env = studio(renderer);
      await pause();
      redEnv = studio(renderer, true);
      await pause();
      parts.car = await buildCar(s, renderer, redEnv.texture, drive, pause);
      await pause();
      parts.brew = await buildBrew(s, renderer, pause);
      await pause();
      parts.keys = await buildKeys(s, renderer, env.texture, skills, pause);
      s.kick();
    },
    /** The camera and its lens: a few megabytes, so after the rest, and only where it can appear. Asked again, the same wait. */
    lens(pause: Pause) {
      return (lensing ??= buildGlass(s, renderer, pause).then((glass) => void (parts.glass = glass)));
    },
    /** Everything that depends on the size of the window and is slow to make. */
    async resize(pause: Pause) {
      await parts.car?.resize(pause);
      await pause();
      await parts.keys?.resize(pause);
    },
    draw: {
      melt(m: Parameters<NonNullable<Parts["melt"]>["draw"]>[0]) {
        take(s.dpr);
        parts.melt?.draw(m);
      },
      car() {
        take(s.dpr);
        parts.car?.draw();
      },
      // Only the surface has a sharp edge. Once it has left the top, soft swirls need far fewer pixels.
      brew(l: LiquidLook) {
        take(l.top < -0.42 ? Math.min(s.dpr, 0.6) : Math.min(s.dpr, s.wide ? 1.25 : 1.5));
        parts.brew?.draw(l);
      },
      keys() {
        take(s.dpr);
        parts.keys?.draw();
      },
      // One size all the way: making the canvas anew in the middle of the flight stopped it for a moment.
      glass(shot: Shot) {
        take(s.dpr);
        parts.glass?.draw(shot);
      },
    },
    dispose(lost = false) {
      parts.car?.dispose();
      parts.keys?.dispose();
      parts.glass?.dispose();
      if (parts.melt) disposeScene(parts.melt.scene);
      if (parts.brew) disposeScene(parts.brew.scene);
      env?.dispose();
      redEnv?.dispose();
      renderer.dispose();
      // Browsers allow only a few contexts at a time. Hand this one back now, not whenever it is collected.
      if (!lost) renderer.forceContextLoss();
    },
  };
}
export type Deep = Awaited<ReturnType<typeof createDeep>>;
