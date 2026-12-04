import { WebGLBackend } from "three/webgpu";
import type { Renderer } from "three/webgpu";
import type { WebGLBackendParameters } from "three/src/renderers/webgl-fallback/WebGLBackend.js";

export class RoomWebGLBackend extends WebGLBackend {
  declare readonly parameters: WebGLBackendParameters & { context?: WebGL2RenderingContext };

  override async init(renderer: Renderer): Promise<void> {
    const attributes: WebGLContextAttributes = {
      antialias: renderer.currentSamples > 0,
      alpha: true,
      depth: renderer.depth,
      stencil: renderer.stencil,
    };
    let context = renderer.domElement.getContext("webgl2", attributes);
    if (!context) {
      await new Promise<void>((resolve) => setTimeout(resolve, 100));
      context = renderer.domElement.getContext("webgl2", attributes);
    }
    if (!context) throw new Error("WebGL 2を初期化できませんでした。");
    this.parameters.context = context;
    super.init(renderer);
  }
}
