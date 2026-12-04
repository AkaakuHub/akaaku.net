import type { Camera, Object3D, RenderTarget } from "three";
import type { Renderer } from "three/webgpu";

export async function preparePass(
  renderer: Pick<Renderer, "getRenderTarget" | "setRenderTarget" | "compileAsync">,
  object: Object3D,
  camera: Camera,
  target: RenderTarget,
): Promise<void> {
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try {
    await renderer.compileAsync(object, camera);
  } finally {
    renderer.setRenderTarget(previous);
  }
}
