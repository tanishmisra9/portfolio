import * as THREE from "three";
import { mix, TAU } from "../math";

/** One cross-section of the bodywork: a rounded box, `n` says how square. */
interface Section {
  x?: number;
  y: number;
  z: number;
  w: number;
  h: number;
  n?: number;
}
type Point = [number, number, number];

/** A skin stretched over a row of cross-sections, closed at both ends. */
function loft(sections: Section[], material: THREE.Material, N = 30) {
  const v: number[] = [], index: number[] = [], M = N + 1;
  for (const s of sections) {
    const n = s.n ?? 2.6;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * TAU, c = Math.cos(a), q = Math.sin(a);
      v.push((s.x ?? 0) + Math.sign(c) * Math.abs(c) ** (2 / n) * s.w, s.y + Math.sign(q) * Math.abs(q) ** (2 / n) * s.h, s.z);
    }
  }
  for (let j = 0; j < sections.length - 1; j++) for (let i = 0; i < N; i++) {
    const a = j * M + i, b = a + 1, c = a + M, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  for (const [j, front] of [[0, true], [sections.length - 1, false]] as const) {
    const k = v.length / 3, s = sections[j];
    v.push(s.x ?? 0, s.y, s.z);
    for (let i = 0; i < N; i++) index.push(k, front ? j * M + i + 1 : j * M + i, front ? j * M + i : j * M + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

/** Catmull-Rom between the hand-placed sections, so the bodywork is smooth. */
function dense(s: Section[], k = 5): Section[] {
  const out: Section[] = [], n = s.length;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) {
    const t = j / k, four = [s[Math.max(0, i - 1)], s[i], s[i + 1], s[Math.min(n - 1, i + 2)]];
    const at = (q: "x" | "y" | "z" | "w" | "h") => {
      const [a, b, c, d] = four.map((e) => e[q] ?? 0);
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    };
    out.push({ x: at("x"), y: at("y"), z: at("z"), w: at("w"), h: at("h"), n: s[i].n });
  }
  return [...out, s[n - 1]];
}

/** The car, built from code: no model file. About 5.4 long, nose at +z, standing on y = 0. */
export function buildCarModel() {
  const car = new THREE.Group(), wheels: { hub: THREE.Group; tire: THREE.Group; front: boolean }[] = [];
  const paint = (color: string, roughness: number, o: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, ...o });
  const flat = (color: string, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color, side });
  const side = THREE.DoubleSide;
  const body = paint("#050506", 0.3, { clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 0.42, side });
  const carbon = paint("#0a0a0b", 0.55, { clearcoat: 0.4, envMapIntensity: 0.4, side });
  const rubber = paint("#0c0c0d", 0.85, { envMapIntensity: 0.45 }), cream = paint("#fff1e0", 0.35, { clearcoat: 0.8, side });
  const rim = paint("#232327", 0.3, { metalness: 0.7 }), gold = flat("#ffc928", side);

  const add = (g: THREE.BufferGeometry, m: THREE.Material, [x, y, z]: Point = [0, 0, 0], [rx, ry, rz]: Point = [0, 0, 0], to: THREE.Object3D = car) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    to.add(o);
    return o;
  };
  const rod = (a: Point, b: Point, r = 0.022, m: THREE.Material = carbon) => {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), o = add(new THREE.CylinderGeometry(r, r, p.distanceTo(q), 8), m);
    o.position.copy(p).lerp(q, 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
  };

  // Nose to gearbox, then the engine cover.
  car.add(loft(dense([
    { z: 2.8, w: 0.1, h: 0.05, y: 0.2 }, { z: 2.5, w: 0.14, h: 0.08, y: 0.25 }, { z: 1.75, w: 0.2, h: 0.14, y: 0.39 }, { z: 1, w: 0.27, h: 0.21, y: 0.47 }, { z: 0.5, w: 0.36, h: 0.24, y: 0.48 },
    { z: 0, w: 0.4, h: 0.25, y: 0.48 }, { z: -0.5, w: 0.33, h: 0.33, y: 0.56 }, { z: -1.1, w: 0.22, h: 0.32, y: 0.54 }, { z: -1.8, w: 0.13, h: 0.2, y: 0.44 }, { z: -2.4, w: 0.06, h: 0.1, y: 0.38 },
  ]), body));
  car.add(loft(dense([
    { z: -0.18, w: 0.12, h: 0.13, y: 0.93, n: 2.2 }, { z: -0.5, w: 0.16, h: 0.2, y: 0.86, n: 2.2 }, { z: -1.1, w: 0.08, h: 0.24, y: 0.76, n: 2 },
    { z: -1.8, w: 0.025, h: 0.2, y: 0.64, n: 2 }, { z: -2.15, w: 0.012, h: 0.12, y: 0.58, n: 2 },
  ]), body));
  add(new THREE.SphereGeometry(0.1, 20, 14), carbon, [0, 0.94, -0.15]).scale.set(1, 1, 0.35);

  for (const s of [1, -1]) {
    // Sidepod, its inlet, mirror, suspension, the ends of both wings.
    car.add(loft(dense([
      { x: s * 0.6, z: 0.42, w: 0.2, h: 0.13, y: 0.5, n: 4 }, { x: s * 0.61, z: 0.25, w: 0.26, h: 0.19, y: 0.46, n: 3.6 }, { x: s * 0.58, z: -0.4, w: 0.27, h: 0.19, y: 0.41, n: 3 },
      { x: s * 0.46, z: -1, w: 0.2, h: 0.14, y: 0.34 }, { x: s * 0.3, z: -1.6, w: 0.1, h: 0.08, y: 0.28 }, { x: s * 0.2, z: -1.95, w: 0.04, h: 0.04, y: 0.27 },
    ]), body));
    add(new THREE.PlaneGeometry(0.34, 0.18), flat("#000000"), [s * 0.6, 0.5, 0.425]);
    add(new THREE.BoxGeometry(0.2, 0.08, 0.07), body, [s * 0.56, 0.77, 0.56]);
    rod([s * 0.34, 0.66, 0.5], [s * 0.5, 0.75, 0.55], 0.012);
    for (const [y, z] of [[0.3, 2.05], [0.3, 1.6], [0.5, 1.95], [0.48, 1.55]]) rod([s * 0.2, y + 0.06, mix(z, 1.8, 0.25)], [s * 0.72, y, mix(z, 1.75, 0.75)]);
    for (const [y, z] of [[0.28, -1.4], [0.28, -2], [0.48, -1.45], [0.46, -2]]) rod([s * 0.14, y + 0.05, z], [s * 0.66, y, mix(z, -1.75, 0.7)]);
    add(new THREE.BoxGeometry(0.025, 0.27, 0.62), body, [s * 0.98, 0.24, 2.62], [0, s * -0.06, 0]);
    add(new THREE.BoxGeometry(0.025, 0.62, 0.62), body, [s * 0.6, 0.86, -2.38]);
    rod([s * 0.09, 0.42, -2.2], [s * 0.07, 0.95, -2.42], 0.02);

    for (const [wx, wz, width, radius, front] of [[0.82, 1.75, 0.34, 0.37, true], [0.8, -1.75, 0.44, 0.375, false]] as const) {
      const hub = new THREE.Group(), tire = new THREE.Group(), h = width / 2;
      hub.position.set(s * wx, 0.37, wz);
      car.add(hub);
      hub.add(tire);
      const profile = [[0.2, -h + 0.03], [0.25, -h], [radius - 0.05, -h], [radius - 0.012, -h + 0.03], [radius, -h + 0.09], [radius, h - 0.09], [radius - 0.012, h - 0.03], [radius - 0.05, h], [0.25, h], [0.2, h - 0.03]];
      add(new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a, b)), 48), rubber, [0, 0, 0], [0, 0, Math.PI / 2], tire);
      for (const q of [1, -1]) {
        add(new THREE.RingGeometry(0.272, 0.298, 48), gold, [q * (h + 0.004), 0, 0], [0, Math.PI / 2, 0], tire);
        add(new THREE.CylinderGeometry(0.225, 0.19, 0.03, 40), rim, [q * (h - 0.03), 0, 0], [0, 0, (q * -Math.PI) / 2], tire);
        for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(0.012, 0.17, 0.03), carbon, [q * (h - 0.01), 0, 0], [(k / 7) * TAU, 0, 0], tire).translateY(0.12);
        add(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 16), cream, [q * (h - 0.005), 0, 0], [0, 0, Math.PI / 2], tire);
      }
      wheels.push({ hub, tire, front });
    }
  }

  const outline: [number, number][] = [[0.3, 0.85], [0.72, 0.55], [0.8, 0.2], [0.8, -1.2], [0.56, -1.42], [0.5, -2.25]];
  const floor = new THREE.Shape([...outline, ...[...outline].reverse().map(([x, z]): [number, number] => [-x, z])].map(([x, z]) => new THREE.Vector2(x, z)));
  const floorShape = new THREE.ExtrudeGeometry(floor, { depth: 0.05, bevelEnabled: false });
  floorShape.rotateX(Math.PI / 2);
  add(floorShape, carbon, [0, 0.14, 0]);
  // Wing elements, swept back at the ends.
  const plate = (w: number, d: number, sweep: number) => {
    const g = new THREE.BoxGeometry(w, 0.025, d, 30, 1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const q = Math.abs(p.getX(i) / (w / 2)) ** 1.6;
      p.setY(i, p.getY(i) + q * 0.05 * sweep);
      p.setZ(i, p.getZ(i) - q * 0.2 * sweep);
    }
    g.computeVertexNormals();
    return g;
  };
  [[2.86, 0.12, 0.22, 0.05], [2.68, 0.17, 0.18, 0.22], [2.54, 0.23, 0.15, 0.38], [2.42, 0.3, 0.13, 0.52]].forEach(([z, y, d, a], i) => add(plate(1.94, d, 1), i === 3 ? cream : body, [0, y, z], [a, 0, 0]));
  add(plate(1.18, 0.34, 0), body, [0, 1.06, -2.36], [-0.16, 0, 0]);
  add(plate(1.18, 0.17, 0), cream, [0, 1.15, -2.54], [-0.6, 0, 0]);
  add(plate(1.1, 0.16, 0), carbon, [0, 0.62, -2.4], [-0.3, 0, 0]);

  // Halo, cockpit, helmet and visor, rain light.
  const halo = ([[-0.3, 0.72, -0.42], [-0.3, 0.87, -0.1], [-0.24, 0.93, 0.25], [0, 0.94, 0.5], [0.24, 0.93, 0.25], [0.3, 0.87, -0.1], [0.3, 0.72, -0.42]] as Point[]).map((p) => new THREE.Vector3(...p));
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(halo), 50, 0.034, 10), body);
  rod([0, 0.94, 0.5], [0, 0.66, 0.82], 0.026, body);
  add(new THREE.SphereGeometry(0.26, 28, 18), flat("#050505"), [0, 0.69, 0.16]).scale.set(1, 0.2, 1.5);
  add(new THREE.SphereGeometry(0.155, 28, 20), cream, [0, 0.8, 0.02]).scale.set(1, 1.02, 1.12);
  add(new THREE.SphereGeometry(0.158, 28, 12, 0, TAU, 1.25, 0.55), paint("#0a0a0a", 0.1, { clearcoat: 1 }), [0, 0.8, 0.03]).scale.set(1, 1, 1.13);
  add(new THREE.BoxGeometry(0.1, 0.07, 0.03), flat("#ff2a16"), [0, 0.36, -2.45]);

  // The body leans and squats on its own; the wheels stay down.
  const chassis = new THREE.Group();
  for (const o of [...car.children]) if (o instanceof THREE.Mesh) chassis.add(o);
  car.add(chassis);
  return { car, chassis, wheels, add };
}
