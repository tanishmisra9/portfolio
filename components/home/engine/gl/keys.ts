import * as THREE from "three";
import type { SkillGroup } from "../../content";
import { clamp, easeOut, mix, part, smooth } from "../math";
import type { KeyState } from "../scenes/skills";
import { sheet, type Stage } from "../stage";
import { Z } from "../timeline";
import { ICONS } from "./icons";
import { compile, disposeScene, type Pause } from "./index";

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

  const label = (text: string, w: number) => {
    const icon = ICONS[text];
    const t = new THREE.CanvasTexture(sheet(w * LABEL, 0.8 * LABEL, (c) => {
      c.font = `600 ${TEXT * LABEL}px ${s.sans}`;
      c.textBaseline = "middle";
      c.fillStyle = "#fff";
      const mark = icon ? 0.52 * LABEL : 0, x = (c.canvas.width - c.measureText(text).width - mark) / 2, y = c.canvas.height / 2;
      if (icon) {
        c.save();
        c.translate(x, y - 0.2 * LABEL);
        c.scale((0.4 * LABEL) / 24, (0.4 * LABEL) / 24);
        c.fill(new Path2D(icon), "evenodd");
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
      const all = skills.flatMap((g) => g.keys).map((k, i) => ({ ...k, i, w: Math.max(1.05, (measure.measureText(k.label).width / 100) * TEXT + 0.52 + (ICONS[k.label] ? 0.55 : 0)) }));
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
          const map = label(k.label, w - 0.24), ink = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, map });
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
        await wait().catch((stopped) => {
          // Given up half-way: these keys never reach the board, so nothing else would free them.
          for (const made of next) disposeScene(made.group);
          throw stopped;
        });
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
      // Between two groups only this moves, so the scroll always does something.
      const drift = s.still ? 0 : 0.07 * (0.5 - part(s.r, ...s.tl.hold.keys));
      camera.setViewOffset(W, H, 0, -H * (drop + drift), W, V);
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
