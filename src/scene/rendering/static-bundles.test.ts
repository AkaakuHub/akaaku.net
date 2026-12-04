import {
  BoxGeometry,
  DirectionalLight,
  Frustum,
  Group,
  Mesh,
  MeshBasicMaterial,
  Matrix4,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  Vector3,
} from "three";
import { BundleGroup } from "three/webgpu";
import { describe, expect, it } from "vite-plus/test";
import { StaticSceneBundles } from "./static-bundles";

function fixture() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(60, 1, 0.05, 40);
  const mesh = new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
  mesh.position.z = -3;
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);
  return { scene, camera, mesh };
}

describe("静止した部材の描画命令", () => {
  it("キャッシュした空間の範囲で、拡大・回転した部材も従来と同じ視野判定をする", () => {
    const { scene, camera, mesh } = fixture();
    mesh.rotation.set(0.2, 0.4, 0.1);
    mesh.scale.set(2, 0.5, 1.5);
    mesh.updateMatrix();
    const bundles = new StaticSceneBundles(scene);
    const group = mesh.parent;
    if (!(group instanceof BundleGroup)) throw new Error("描画命令のグループがありません。");
    for (const x of [0, 0.1, 7, 8, 0, -7]) {
      camera.position.x = x;
      camera.updateMatrixWorld();
      const expected = new Frustum()
        .setFromProjectionMatrix(
          new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
          camera.coordinateSystem,
        )
        .intersectsObject(mesh);
      bundles.update(camera);
      expect(group.visible).toBe(expected);
    }
  });

  it("視野から出入りしても部材の描画命令を再構築しない", () => {
    const { scene, camera, mesh } = fixture();
    const bundles = new StaticSceneBundles(scene);
    const group = mesh.parent;
    if (!(group instanceof BundleGroup)) throw new Error("描画命令のグループがありません。");
    bundles.update(camera);
    const version = group.version;
    expect(group.visible).toBe(true);
    camera.rotation.y = Math.PI;
    camera.updateMatrixWorld();
    bundles.update(camera);
    expect(group.visible).toBe(false);
    const shadowCamera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 10);
    shadowCamera.updateMatrixWorld();
    bundles.update(shadowCamera);
    expect(group.visible).toBe(true);
    expect(group.version).toBe(version);
    bundles.invalidate();
    expect(group.version).toBeGreaterThan(version);
  });

  it("入れ子の部材の位置を保ち、可動部と透過面は通常の描画へ残す", () => {
    const { scene, mesh } = fixture();
    const parent = new Group();
    parent.position.set(2, 1, -1);
    parent.rotation.y = 0.4;
    parent.updateMatrix();
    parent.matrixAutoUpdate = false;
    parent.add(mesh);
    const animated = new Mesh(mesh.geometry, mesh.material);
    const animatedGroup = new Group();
    const animatedChild = new Mesh(mesh.geometry, mesh.material);
    animatedChild.matrixAutoUpdate = false;
    animatedGroup.add(animatedChild);
    const transparent = new Mesh(mesh.geometry, new MeshBasicMaterial({ transparent: true }));
    transparent.matrixAutoUpdate = false;
    scene.add(parent, animated, animatedGroup, transparent);
    scene.updateMatrixWorld(true);
    const position = mesh.getWorldPosition(new Vector3());
    const bundles = new StaticSceneBundles(scene);
    expect(mesh.getWorldPosition(new Vector3()).distanceTo(position)).toBeLessThan(1e-6);
    expect(mesh.parent).toBeInstanceOf(BundleGroup);
    expect(animated.parent).toBe(scene);
    expect(animatedChild.parent).toBe(animatedGroup);
    expect(transparent.parent).toBe(scene);
    expect(bundles.root.matrixAutoUpdate).toBe(false);
  });

  it("光量の変更では描画命令を使い続け、表示する光源が変わったときは再構築する", () => {
    const { scene, mesh } = fixture();
    const sun = new DirectionalLight();
    scene.add(sun);
    const bundles = new StaticSceneBundles(scene);
    const group = mesh.parent;
    if (!(group instanceof BundleGroup)) throw new Error("描画命令のグループがありません。");
    const version = group.version;
    sun.intensity *= 0.5;
    bundles.updateLights();
    expect(group.version).toBe(version);
    sun.visible = false;
    bundles.updateLights();
    expect(group.version).toBeGreaterThan(version);
  });
});
