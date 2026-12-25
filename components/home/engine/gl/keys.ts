import * as THREE from "three";
import type { KeyIcon, SkillGroup } from "../../content";
import { clamp, easeOut, mix, part, smooth } from "../math";
import type { KeyState } from "../scenes/skills";
import { sheet, type Stage } from "../stage";
import { Z } from "../timeline";
import { compile, disposeScene, type Pause } from "./index";

/** 24 by 24 outlines for the keys that carry a mark. */
const ICONS: Record<KeyIcon, string> = {
  claude: "M20.998 10.949H24v3.102h-3v3.028h-1.487V20H18v-2.921h-1.487V20H15v-2.921H9V20H7.488v-2.921H6V20H4.487v-2.921H3V14.05H0V10.95h3V5h17.998v5.949zM6 10.949h1.488V8.102H6v2.847zm10.51 0H18V8.102h-1.49v2.847z",
  codex: "M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z",
  book: "M2 4.5C5 3.6 8.6 3.8 11.2 5.6V20.4C8.600 18.900 5 18.700 2 19.500ZM22 4.500C19 3.600 15.400 3.800 12.800 5.600V20.400C15.400 18.900 19 18.700 22 19.500Z",
};
const TEXT = 0.4, GAP = 0.08, ROW = 1.08, LABEL = 150;
const FIELD = 26, HALF = Math.tan((FIELD / 2) * (Math.PI / 180));

/** A rounded slab, lying flat, `h` thick. */
function slab(w: number, d: number, h: number, r: number, bevel = 0.05) {
  const s = new THREE.Shape(), x = w / 2 - bevel, y = d / 2 - bevel;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r);
  s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 8 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, bevel, 0);
  return g;
}

/**
 * One keyboard, every key a skill. Keys are as wide as their word and flow into rows, so the same board comes out tall on a
 * phone and long on a desktop. Which key is down, and which group is lit, is decided in scenes/skills.ts.
 */
export async function buildKeys(s: Stage, renderer: THREE.WebGLRenderer, env: THREE.Texture, skills: SkillGroup[], pause: Pause) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FIELD, 1, 0.1, 90), board = new THREE.Group(), ray = new THREE.Raycaster();
  scene.environment = env;
  scene.add(board);
  let keys: { group: THREE.Group; cap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>; label: THREE.MeshBasicMaterial; state: KeyState }[] = [];
  let tray: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial> | null = null, width = 1, depth = 1, heading = 0;
  const capColor = new THREE.Color(), labelColor = new THREE.Color();

  const label = (text: string, icon: KeyIcon | undefined, w: number) => {
    const t = new THREE.CanvasTexture(sheet(w * LABEL, 0.8 * LABEL, (c) => {
      c.font = `600 ${TEXT * LABEL}px ${s.sans}`;
      c.textBaseline = "middle";
      c.fillStyle = "#fff";
      const mark = icon ? 0.52 * LABEL : 0, x = (c.canvas.width - c.measureText(text).width - mark) / 2, y = c.canvas.height / 2;
      if (icon) {
        c.save();
        c.translate(x, y - 0.2 * LABEL);
        c.scale((0.4 * LABEL) / 24, (0.4 * LABEL) / 24);
        c.fill(new Path2D(ICONS[icon]), "evenodd");
        c.restore();
      }
      c.fillText(text, x + mark, y + 0.02 * LABEL);
    }));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  const me = {
    /** What the keys do: kept across layouts, so a resize never drops a pressed key. */
    states: skills.flatMap((g, kind) => g.keys.map((): KeyState => ({ kind, x: 0, z: 0, down: 0, v: 0, lit: 0, held: false, at: -9 }))),
    get width() {
      return width;
    },
    async resize(wait: Pause) {
      const block = s.el("skills").querySelector<HTMLElement>(".text"), title = block?.querySelector("h2");
      heading = block && title ? block.offsetTop + title.offsetTop + title.offsetHeight : 0;
      const { W, H, wide } = s, measure = sheet(1, 1, (c) => (c.font = `600 100px ${s.sans}`)).getContext("2d")!;
      const all = skills.flatMap((g) => g.keys).map((k, i) => ({ ...k, i, w: Math.max(1.05, (measure.measureText(k.label).width / 100) * TEXT + 0.52 + (k.icon ? 0.55 : 0)) }));
      const flow = (room: number) => {
        const rows: (typeof all)[] = [[]];
        let x = 0;
        for (const k of all) {
          if (x + k.w > room && x) {
            rows.push([]);
            x = 0;
          }
          rows[rows.length - 1].push(k);
          x += k.w + GAP;
        }
        return rows;
      };
      // The row length whose board comes closest to the shape of the space, without a short last row.
      const shape = wide ? 2.5 : (W - 20) / (H * 0.7);
      let best = { error: Infinity, room: 1, rows: flow(1) };
      for (let room = 4.6; room < 34; room += 0.2) {
        const rows = flow(room), last = rows[rows.length - 1].reduce((a, k) => a + k.w + GAP, 0);
        const error = Math.abs(Math.log(room / (rows.length * ROW) / shape)) + (last < room * 0.72 ? 0.25 : 0);
        if (error < best.error) best = { error, room, rows };
      }
      const next: typeof keys = [], w0 = best.room, d0 = best.rows.length * ROW;
      for (const [j, row] of best.rows.entries()) {
        const stretch = (w0 - GAP * (row.length - 1)) / row.reduce((a, k) => a + k.w, 0);
        let x = -w0 / 2;
        for (const k of row) {
          const w = k.w * stretch, group = new THREE.Group(), geometry = slab(w, 1, 0.62, 0.2, 0.07), p = geometry.attributes.position;
          // Narrower at the top, like a real keycap.
          for (let i = 0; i < p.count; i++) {
            const t = clamp(p.getY(i) / 0.62);
            p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * 0.09 * t);
            p.setZ(i, p.getZ(i) - Math.sign(p.getZ(i)) * 0.08 * t);
          }
          geometry.computeVertexNormals();
          const cap = new THREE.Mesh(geometry, new THREE.MeshPhysicalMaterial({ color: "#fff", roughness: 0.6, clearcoat: 0.1 }));
          const map = label(k.label, k.icon, w - 0.24), ink = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map });
          const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.24, 0.8), ink);
          face.rotation.x = -Math.PI / 2;
          face.position.y = 0.625;
          group.add(cap, face);
          renderer.initTexture(map);
          const state = me.states[k.i];
          state.x = x + w / 2;
          state.z = (j - (best.rows.length - 1) / 2) * ROW;
          next.push({ group, cap, label: ink, state });
          x += w + GAP;
        }
        await wait();
      }
      // Swapped in one go, so a frame never shows half a board.
      for (const k of keys) {
        board.remove(k.group);
        disposeScene(k.group);
      }
      if (tray) {
        board.remove(tray);
        disposeScene(tray);
      }
      keys = next;
      width = w0;
      depth = d0;
      tray = new THREE.Mesh(slab(width + 0.5, depth + 0.5, 0.5, 0.35, 0.1), new THREE.MeshPhysicalMaterial({ roughness: 0.7 }));
      board.add(tray, ...keys.map((k) => k.group));
    },
    /** Index of the key under a point on the stage, or -1. */
    at(x: number, y: number) {
      ray.setFromCamera(new THREE.Vector2((x / s.W) * 2 - 1, 1 - (y / s.V) * 2), camera);
      const hit = ray.intersectObjects(keys.map((k) => k.cap))[0];
      return hit ? keys.findIndex((k) => k.cap === hit.object) : -1;
    },
    draw() {
      if (!tray) return;
      const { u, W, H, V, wide, look } = s, here = part(u, ...Z.keyIn), gone = part(u, ...Z.drop);
      const away = gone * gone + (1 - easeOut(here)) ** 2;
      board.rotation.x = mix(-0.45, 0, smooth(here));
      // On a low screen the heading takes more of the height: the board gets smaller and moves down, clear of it.
      const top = heading / H, room = Math.min(wide ? 0.7 : 0.72, 0.95 - top), drop = Math.max(wide ? 0.125 : H < 680 ? 0.115 : 0.085, top / 2);
      const pitch = 1.22, far = Math.max((width + (wide ? 0.7 : 0.95)) / ((2 * HALF * W) / H) + depth * 0.2, (depth + 0.9) / (2 * HALF * room));
      camera.aspect = W / H;
      camera.position.set(0, Math.sin(pitch) * far, Math.cos(pitch) * far);
      camera.lookAt(0, 0, 0);
      camera.setViewOffset(W, H, 0, -H * drop, W, V);
      // It comes up from below in one piece and leaves the same way.
      tray.position.set(0, -0.55 - away * 9, away * 17);
      tray.material.color.set(look.tray);
      capColor.set(look.cap);
      labelColor.set(look.label);
      for (const { group, cap, label: ink, state } of keys) {
        group.position.set(state.x, 0.18 - state.down * 0.3 - away * 9, state.z + away * 17);
        const lit = smooth(part(state.lit, 0.3, 0.6));
        cap.material.color.copy(capColor).lerp(labelColor, lit);
        ink.color.copy(lit > 0.45 ? capColor : labelColor);
      }
      renderer.render(scene, camera);
    },
    dispose() {
      disposeScene(scene);
    },
  };
  await me.resize(pause);
  await compile(s, renderer, scene, camera, pause);
  return me;
}
