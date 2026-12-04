import { ColorManagement, PCFShadowMap } from "three";
import {
  ExtendedSRGBColorSpace,
  ExtendedSRGBColorSpaceImpl,
} from "three/addons/math/ColorSpaces.js";
import { RoomRenderer } from "./room-renderer";
import { WebGPUBackend } from "three/webgpu";
import { renderingSession } from "./session";
import { bindRenderingErrors } from "./errors";
import { RenderingUnavailableError } from "./recovery";

export async function createRoomRenderer(
  canvas: HTMLCanvasElement,
  recover: (error: unknown) => void,
): Promise<RoomRenderer> {
  ColorManagement.define({ [ExtendedSRGBColorSpace]: ExtendedSRGBColorSpaceImpl });
  const renderer = new RoomRenderer(canvas);
  try {
    await renderer.init();
  } catch (cause) {
    throw new RenderingUnavailableError("3D描画を初期化できませんでした。", { cause });
  }
  renderingSession.setWebGPUActive(renderer.backend instanceof WebGPUBackend);
  renderer.refreshDisplay();
  bindRenderingErrors(renderer, recover);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  performance.mark("room-renderer-ready");
  return renderer;
}
