import { Frustum, Group, InstancedMesh, Light, Matrix4, Mesh } from "three";
import type { Box3, Camera, Scene, Sphere } from "three";
import { BundleGroup } from "three/webgpu";

interface Bundle {
  group: BundleGroup;
  mesh: Mesh;
  bounds: { sphere: Sphere; box: Box3 } | null;
}

export class StaticSceneBundles {
  readonly root = new Group();
  private readonly bundles: Bundle[] = [];
  private readonly lights: { light: Light; visible: boolean }[] = [];
  private readonly frustum = new Frustum();
  private readonly projection = new Matrix4();

  constructor(scene: Scene) {
    scene.updateMatrixWorld(true);
    const collect = (parent: Group | Scene): void => {
      for (const object of parent.children) {
        if (!object.visible || object.matrixAutoUpdate) continue;
        if (object instanceof Group) collect(object);
        if (
          object instanceof Mesh &&
          !(object instanceof InstancedMesh) &&
          object.children.length === 0 &&
          !Array.isArray(object.material) &&
          !object.material.transparent &&
          object.onBeforeRender === Mesh.prototype.onBeforeRender
        ) {
          const geometry = object.geometry;
          let bounds: Bundle["bounds"] = null;
          if (object.frustumCulled) {
            if (!geometry.boundingSphere) geometry.computeBoundingSphere();
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            if (!geometry.boundingSphere || !geometry.boundingBox)
              throw new Error("固定部材の範囲を計算できません。");
            bounds = {
              sphere: geometry.boundingSphere.clone().applyMatrix4(object.matrixWorld),
              box: geometry.boundingBox
                .clone()
                .applyMatrix4(object.matrixWorld)
                .expandByScalar(0.0001),
            };
          }
          this.bundles.push({ group: new BundleGroup(), mesh: object, bounds });
        }
      }
    };
    collect(scene);
    scene.traverse((object) => {
      if (object instanceof Light) this.lights.push({ light: object, visible: object.visible });
    });

    this.root.name = "static-room-bundles";
    scene.add(this.root);
    for (const { group, mesh } of this.bundles) {
      group.matrixAutoUpdate = false;
      this.root.add(group);
      group.attach(mesh);
      mesh.frustumCulled = false;
    }
    this.root.updateMatrixWorld(true);
    this.root.matrixAutoUpdate = false;

    const beforeRender = scene.onBeforeRender;
    scene.onBeforeRender = (...args) => {
      beforeRender.call(scene, ...args);
      if (this.root.visible) this.update(args[2]);
    };
  }

  invalidate(): void {
    for (const { group } of this.bundles) group.needsUpdate = true;
  }

  updateLights(): void {
    let changed = false;
    for (const state of this.lights) {
      if (state.visible === state.light.visible) continue;
      state.visible = state.light.visible;
      changed = true;
    }
    if (changed) this.invalidate();
  }

  update(camera: Camera): void {
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(
      this.projection,
      camera.coordinateSystem,
      camera.reversedDepth,
    );
    for (const { group, mesh, bounds } of this.bundles)
      group.visible =
        mesh.layers.test(camera.layers) &&
        (!bounds ||
          (this.frustum.intersectsSphere(bounds.sphere) && this.frustum.intersectsBox(bounds.box)));
  }
}
