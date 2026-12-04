import type { Object3D, PerspectiveCamera, RenderTarget, Scene } from "three";
import type { Renderer } from "three/webgpu";
import { SettledFrame } from "./settled-frame";

type SurfaceRenderer = Pick<
  Renderer,
  "autoClear" | "setRenderTarget" | "render" | "clear" | "copyTextureToTexture"
>;

export class ScenePass {
  private current = new SettledFrame();
  private previous: SettledFrame;
  private version = 0;
  private displayedRevision = 0;

  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly dynamicSurfaces: readonly Object3D[],
    private readonly renderStaticSurfaces: (
      renderer: SurfaceRenderer,
      target: RenderTarget,
    ) => void,
    previous: SettledFrame,
  ) {
    this.previous = previous;
  }

  invalidate(): void {
    this.current.revision = 0;
    this.previous.revision = 0;
  }
  get revision(): number {
    return this.displayedRevision;
  }
  setSize(width: number, height: number): void {
    this.current.setSize(width, height);
    this.previous.setSize(width, height);
  }

  render(
    renderer: SurfaceRenderer,
    motionTarget: RenderTarget,
    moving: boolean,
    composite: boolean,
  ): RenderTarget {
    this.camera.updateMatrixWorld();
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    try {
      if (moving) {
        renderer.setRenderTarget(motionTarget);
        renderer.render(this.scene, this.camera);
        this.displayedRevision = ++this.version;
        return motionTarget;
      }
      let matched = this.current.matches(this.camera);
      if (!matched) {
        matched = this.previous.matches(this.camera);
        if (matched || this.current.revision !== 0)
          [this.current, this.previous] = [this.previous, this.current];
      }
      const { target } = this.current;
      if (!matched) {
        this.current.revision = 0;
        const visibility = this.dynamicSurfaces.map((object) => ({
          object,
          visible: object.visible,
        }));
        for (const { object } of visibility) object.visible = false;
        try {
          renderer.setRenderTarget(target);
          renderer.render(this.scene, this.camera);
        } finally {
          for (const { object, visible } of visibility) object.visible = visible;
        }
        this.renderStaticSurfaces(renderer, target);
        this.current.remember(this.camera, ++this.version);
      }
      this.displayedRevision = this.current.revision;
      if (!composite) return target;
      this.previous.revision = 0;
      renderer.setRenderTarget(this.previous.target);
      if (!this.previous.initialized) {
        renderer.clear(true, true, false);
        this.previous.initialized = true;
      }
      renderer.copyTextureToTexture(target.texture, this.previous.target.texture);
      renderer.copyTextureToTexture(this.current.depth, this.previous.depth);
      return this.previous.target;
    } finally {
      renderer.autoClear = autoClear;
    }
  }
}
