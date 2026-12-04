import { noticeMaterial } from "../lighting/notice-light";
import type { PropMaterials } from "../materials/props";
import { Float32BufferAttribute, Group, Mesh } from "three";
import type { Material } from "three";
import { MeshPhysicalNodeMaterial } from "three/webgpu";
import { box } from "../primitives";
import { HardwareBatch, metricCylinderGeometry } from "../details/hardware";
import { roundedBoxGeometry } from "../geometry/rounded-box";
import type { MetalMaterials } from "../materials/metal";
import { chamferedBox } from "../geometry/chamfered-box";
import { createBoardLettering } from "./heading";

function roundBox(
  parent: Group,
  size: readonly [number, number, number],
  position: readonly [number, number, number],
  material: Material,
  radius: number,
): Mesh {
  const mesh = new Mesh(roundedBoxGeometry(size, radius, 3), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function caster(
  parent: Group,
  hardware: HardwareBatch,
  x: number,
  z: number,
  frame: Material,
  rubber: Material,
): void {
  box(parent, [0.025, 0.034, 0.025], [x, 0.12, z], frame);
  box(parent, [0.05, 0.008, 0.046], [x, 0.103, z], frame);
  for (const side of [-1, 1]) {
    box(parent, [0.008, 0.066, 0.046], [x + side * 0.021, 0.074, z], frame);
  }
  const wheel = new Mesh(metricCylinderGeometry(0.047, 0.032), rubber);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(x, 0.047, z);
  wheel.castShadow = true;
  wheel.receiveShadow = true;
  parent.add(wheel);
  const hub = metricCylinderGeometry(0.023, 0.034);
  hardware.add(hub, frame, [x, 0.047, z], [0, 0, Math.PI / 2]);
  for (const side of [-1, 1])
    hardware.bolt(frame, [x + side * 0.027, 0.047, z], [0, (side * Math.PI) / 2, 0]);
  hub.dispose();
}

export function createFrame(metals: MetalMaterials, props: PropMaterials): Group {
  const frame = new Group();
  const hardware = new HardwareBatch();
  const aluminum = metals.aluminum;
  const coating = metals.enamel;
  const rubber = metals.rubber;
  const backing = metals.ivory;
  const ceramic = noticeMaterial(
    new MeshPhysicalNodeMaterial({
      map: createBoardLettering(),
      normalMap: metals.aluminum.normalMap,
      aoMap: backing.aoMap,
      metalness: 0,
      color: "#f0f2e9",
      roughness: 0.78,
      normalScale: backing.normalScale.clone().set(0.08, 0.08),
      clearcoat: 0.08,
      clearcoatRoughness: 0.6,
    }),
  );
  roundBox(frame, [2.64, 1.8, 0.075], [0, 1.5, 0], aluminum, 0.026);
  const surface = roundBox(frame, [2.56, 1.72, 0.012], [0, 1.5, 0.039], ceramic, 0.014);
  surface.geometry = surface.geometry.clone();
  const positions = surface.geometry.getAttribute("position");
  const letteringUv = new Float32Array(positions.count * 2);
  for (let index = 0; index < positions.count; index++) {
    letteringUv[index * 2] = positions.getX(index) / 2.56 + 0.5;
    letteringUv[index * 2 + 1] = positions.getY(index) / 1.72 + 0.5;
  }
  surface.geometry.setAttribute("uv1", new Float32BufferAttribute(letteringUv, 2));
  box(frame, [2.5, 1.66, 0.015], [0, 1.5, -0.045], backing);
  for (const x of [-1.32, 1.32]) {
    roundBox(frame, [0.052, 1.67, 0.065], [x, 0.99, -0.012], coating, 0.012);
    roundBox(frame, [0.066, 0.056, 0.68], [x, 0.153, 0], coating, 0.014);
    for (const z of [-0.285, 0.285]) caster(frame, hardware, x, z, aluminum, rubber);
    const knob = metricCylinderGeometry(0.045, 0.065, 96);
    const positions = knob.getAttribute("position");
    for (let index = 0; index < positions.count; index++) {
      const x = positions.getX(index);
      const z = positions.getZ(index);
      const grip = 1 + Math.cos(Math.atan2(z, x) * 12) * 0.035;
      positions.setXYZ(index, x * grip, positions.getY(index), z * grip);
    }
    knob.computeVertexNormals();
    const pivot = new Mesh(knob, coating);
    pivot.rotation.z = Math.PI / 2;
    pivot.position.set(x, 1.5, 0);
    pivot.castShadow = true;
    frame.add(pivot);
    const side = Math.sign(x);
    hardware.bolt(aluminum, [x + side * 0.034, 1.5, 0], [0, (side * Math.PI) / 2, 0]);
    for (const y of [0.24, 0.42, 1.18]) hardware.bolt(aluminum, [x, y, 0.022]);
    for (const z of [-0.338, 0.338])
      roundBox(frame, [0.069, 0.058, 0.014], [x, 0.153, z], rubber, 0.005);
    const cap = roundBox(frame, [0.055, 0.008, 0.068], [x, 1.828, -0.012], rubber, 0.004);
    cap.name = "stand-tube-endcap";
    const brace = chamferedBox(frame, [0.026, 0.78, 0.027], [x, 0.54, -0.13], coating, 0.0008);
    brace.rotation.x = 0.3;
  }
  chamferedBox(frame, [2.56, 0.035, 0.035], [0, 0.42, -0.06], coating, 0.001);
  roundBox(frame, [1.78, 0.025, 0.13], [0.15, 0.585, 0.08], aluminum, 0.008);
  box(frame, [1.78, 0.035, 0.012], [0.15, 0.595, 0.142], coating);
  for (const x of [-0.61, 0.91]) hardware.screw(aluminum, [x, 0.583, 0.149]);
  for (const x of [-1.302, 1.302])
    for (const y of [0.66, 2.34]) hardware.screw(aluminum, [x, y, 0.0385]);
  const eraser = new Group();
  eraser.position.set(0.76, 0.5975, 0.075);
  eraser.rotation.y = -0.12;
  roundBox(eraser, [0.145, 0.009, 0.067], [0, 0.0045, 0], props.felt, 0.002);
  roundBox(eraser, [0.145, 0.026, 0.067], [0, 0.022, 0], props.plasticGraphite, 0.006);
  for (const z of [-0.016, 0, 0.016])
    roundBox(eraser, [0.1, 0.001, 0.003], [0, 0.0355, z], props.plasticGraphite, 0.0004);
  frame.add(eraser);
  for (const [index, color] of ["#6c4036", "#314c55"].entries()) {
    const marker = new Mesh(metricCylinderGeometry(0.009, 0.145, 12), props.plasticIvory);
    marker.rotation.z = Math.PI / 2;
    marker.position.set(0.41 - index * 0.22, 0.608, 0.08);
    marker.castShadow = true;
    frame.add(marker);
    const cap = props.plasticIvory.clone();
    cap.color.set(color);
    box(frame, [0.035, 0.019, 0.019], [marker.position.x + 0.058, 0.608, 0.08], cap);
  }
  hardware.finish(frame);
  return frame;
}
