/**
 * The camera at the end of "How I got here": a black rangefinder. The body is a model, "Camera 01" from Poly Haven (CC0),
 * without its strap and its maker's names, darker, and with the worn brass turned to steel. Its lens has no glass of its own: the picture in it is drawn
 * by glass.ts, and this is put over that. One unit is the radius of the front glass, which is at 0,0,0; the camera reaches
 * back from there, about eight wide and four high. The screen on its back is ours: a true hole in the picture, where the
 * page behind is seen.
 */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { disposeScene } from ".";
import { seeded } from "../math";
import { FAR, SCREEN_AT, type Pose } from "./screen";

/** In the model's own units: the middle of the front of its lens, and the radius of the opening there. */
const LENS = [0.0099, 0.0338, 0.07], OPENING = 0.0186;

/** A black room with a few long lamps: on a gloss black body they are sharp lines of light that slide as it turns. */
function studio(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0.012, 0.012, 0.016);
  const lamp = (x: number, y: number, z: number, w: number, h: number, r: number, g: number, b: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  lamp(-7, 1, 3, 0.7, 11, 5, 5.4, 6);
  lamp(7, 2, 1, 0.5, 10, 5, 4.2, 3.4);
  lamp(0, 8, 2, 10, 1.2, 4, 4, 4.2);
  lamp(2.5, 1, 9, 0.35, 8, 2.2, 2.2, 2.4);
  lamp(-3, 2, -8, 7, 0.8, 2.4, 2.6, 3);
  lamp(4, -6, 3, 6, 0.5, 1.2, 1.1, 1);
  const maker = new THREE.PMREMGenerator(renderer), target = maker.fromScene(room, 0.015);
  maker.dispose();
  disposeScene(room);
  return target;
}

/** Points of light far behind the camera, each a lens's disc: something for it to turn in front of. */
function lights() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!, fill = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  fill.addColorStop(0, "rgba(255,255,255,0.55)");
  fill.addColorStop(0.82, "rgba(255,255,255,0.7)");
  fill.addColorStop(0.9, "rgba(255,255,255,1)");
  fill.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c), group = new THREE.Group();
  const HUES = [0x9fc4ff, 0xffc58a, 0x8fe0d0, 0xc3a6ff];
  for (let i = 0; i < 34; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, color: HUES[i % 4], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const z = -7 - 7 * seeded(i * 5 + 1);
    m.position.set((seeded(i * 5 + 2) - 0.5) * 30, (seeded(i * 5 + 3) - 0.5) * 18, z);
    m.scale.setScalar(0.25 + 1.1 * seeded(i * 5 + 4) ** 2);
    m.userData.bright = 0.04 + 0.13 * seeded(i * 5 + 5) ** 2;
    group.add(m);
  }
  return group;
}

export async function buildBody(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), model = new THREE.Group(), air = lights(), eye = new THREE.PerspectiveCamera();
  const room = studio(renderer), env = room.texture;
  /** Of the picture, in its own pixels. */
  const size = { value: new THREE.Vector2(1, 1) };
  scene.add(model, air);
  // Without it, the lens and the screen are still there.
  const file = await new GLTFLoader().loadAsync("/models/camera/camera.gltf").catch(() => null);
  if (file) {
    file.scene.scale.setScalar(1 / OPENING);
    file.scene.position.fromArray(LENS).multiplyScalar(-1 / OPENING);
    file.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const m = o.material as THREE.MeshStandardMaterial;
      // Its real glass would have the whole camera drawn a second time each frame, to be seen through it.
      if (m instanceof THREE.MeshPhysicalMaterial) {
        m.transmission = 0;
        m.color.set(0x050608);
      }
      m.envMap = env;
      // Worn leather and satin paint: the lamps are broad and soft in it, and its grain only shows close up.
      m.roughness = 0.95;
      m.envMapIntensity = 0.55;
      // Scaled, not set: the loader turned y round for this model, and setting it lights the grain inside out.
      m.normalScale.multiplyScalar(0.45);
      m.color.multiplyScalar(0.6);
      // But no mirrors: nearer one than this, the squares of the small picture of the room show in it.
      m.onBeforeCompile = (shader) => {
        shader.uniforms.size = size;
        shader.fragmentShader = `uniform vec2 size;\n${shader.fragmentShader}`
          .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, 0.36);")
          // What we look at is always in the middle of the window. Away from there it falls into the dark.
          .replace("#include <opaque_fragment>", "outgoingLight *= mix(1.0, 0.2, smoothstep(0.22, 0.85, length(gl_FragCoord.xy / size - 0.5) * 1.5));\n#include <opaque_fragment>");
      };
    });
    model.add(file.scene);
  }

  const paint = (color: number, roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env });
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    model.add(m);
    return m;
  };
  // The screen, in its frame. What is seen on it is the page itself.
  const { x, y, z, w, h } = SCREEN_AT;
  mesh(new RoundedBoxGeometry(w + 0.76, h + 0.64, 0.16, 4, 0.08), paint(0x0c0c0e, 0.3, 0.8), x, y, z + 0.11);
  mesh(new RoundedBoxGeometry(w + 0.52, h + 0.4, 0.04, 4, 0.02), paint(0x05070c, 0.05, 0.9), x, y, z + 0.02);
  mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0, opacity: 0, transparent: true, blending: THREE.NoBlending }), x, y, z - 0.01).rotation.y = Math.PI;

  // The lip inside the rim slopes back from the glass and caught a lamp, pale, as if there were a room behind it.
  mesh(new THREE.RingGeometry(0.97, 1.19, 96), new THREE.MeshBasicMaterial({ color: 0x020203 }), 0, 0, -0.02);

  // Nothing behind the front glass may be drawn over the picture in it: it is kept out by depth alone.
  mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ colorWrite: false })).renderOrder = -1;

  const light = (color: number, strength: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, strength);
    l.position.set(x, y, z);
    scene.add(l);
  };
  // From behind on both sides and above, for the edges. A little from the front, for the faces.
  light(0xbfd4ff, 4.2, -5, 3, -3);
  light(0xffe4c4, 2.8, 6, 2, -4);
  light(0xffffff, 1.1, -1, 7, -2);
  light(0xffffff, 0.22, -2, 3, 6);

  return {
    scene,
    eye,
    draw(renderer: THREE.WebGLRenderer, { x, y, z, R, angle, tilt, roll, air: lit }: Pose, W: number, V: number) {
      // Far enough that a unit at the front glass is `R` pixels, and it looks the same size however near it is.
      const far = FAR * R;
      eye.position.set(0, 0, far);
      eye.fov = (2 * Math.atan(V / 2 / far) * 180) / Math.PI;
      eye.aspect = W / V;
      eye.near = far * 0.2;
      eye.far = far * 3;
      eye.updateProjectionMatrix();
      model.position.set(x, y, z);
      model.scale.setScalar(R);
      model.rotation.set(tilt, angle, roll);
      // The lights hang much further back and turn only a little with it: they pass behind it.
      air.visible = lit > 0.01;
      air.position.set(x * 0.4, y * 0.4, 0);
      air.scale.setScalar(R);
      air.rotation.set(tilt * 0.12, Math.sin(angle) * 0.22, roll * 0.3);
      for (const m of air.children as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[]) m.material.opacity = m.userData.bright * lit;
      renderer.getDrawingBufferSize(size.value);
      renderer.clearDepth();
      renderer.render(scene, eye);
    },
    dispose() {
      disposeScene(scene);
      room.dispose();
    },
  };
}
