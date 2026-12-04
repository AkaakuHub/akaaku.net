import { BackSide, DirectionalLight, FrontSide, Group, Mesh } from "three";
import type { Material, Scene, Side } from "three";
import { NodeMaterial, ShadowNode } from "three/webgpu";
import type { Renderer } from "three/webgpu";

type ShadowCompiler = Pick<Renderer, "getRenderTarget" | "setRenderTarget" | "compileAsync">;

function opaque(material: Material): boolean {
  return (
    !material.transparent &&
    material.opacity === 1 &&
    material.alphaTest === 0 &&
    !material.alphaHash &&
    !("alphaMap" in material && material.alphaMap) &&
    !("transmission" in material && material.transmission) &&
    !("displacementMap" in material && material.displacementMap) &&
    !(
      material instanceof NodeMaterial &&
      (material.positionNode ||
        material.castShadowPositionNode ||
        material.castShadowNode ||
        material.maskShadowNode ||
        material.maskNode ||
        material.depthNode ||
        ("transmissionNode" in material && material.transmissionNode) ||
        material.backdropNode)
    )
  );
}

export async function prepareShadows(renderer: ShadowCompiler, scene: Scene): Promise<void> {
  const lights: DirectionalLight[] = [];
  const castersBySide = new Map<Side, Group>();
  scene.traverseVisible((object) => {
    if (object instanceof DirectionalLight && object.castShadow && object.shadow.map)
      lights.push(object);
    if (
      object instanceof Mesh &&
      object.castShadow &&
      !Array.isArray(object.material) &&
      opaque(object.material)
    ) {
      const { material } = object;
      const side =
        material.shadowSide ??
        (material.side === FrontSide
          ? BackSide
          : material.side === BackSide
            ? FrontSide
            : material.side);
      let batch = castersBySide.get(side);
      if (!batch) {
        batch = new Group();
        batch.matrixWorldAutoUpdate = false;
        castersBySide.set(side, batch);
      }
      // 元の親子関係とワールド座標を保ったまま描画対象だけをまとめる。
      batch.children.push(object);
    }
  });
  if (lights.length === 0 || castersBySide.size === 0) return;
  const target = renderer.getRenderTarget();
  const override = scene.overrideMaterial;
  scene.updateMatrixWorld(true);
  performance.mark("room-shadow-shaders-start");
  try {
    for (const light of lights) {
      const shadow = light.shadow;
      shadow.updateMatrices(light);
      const material = new ShadowNode(light, shadow).getShadowMaterial();
      const side = material.side;
      try {
        scene.overrideMaterial = material;
        renderer.setRenderTarget(shadow.map);
        for (const [shadowSide, casters] of castersBySide) {
          material.side = shadowSide;
          await renderer.compileAsync(casters, shadow.camera, scene);
        }
      } finally {
        material.side = side;
      }
    }
    performance.mark("room-shadow-shaders-ready");
  } finally {
    scene.overrideMaterial = override;
    renderer.setRenderTarget(target);
  }
}
