import type { Object3D, PerspectiveCamera, RenderTarget, Scene } from "three";
import type { Renderer } from "three/webgpu";
import { SettledFrame } from "./settled-frame";

type SurfaceRenderer = Pick<
  Renderer,
  "autoClear" | "setRenderTarget" | "render" | "clear" | "copyTextureToTexture"
>;

export class ScenePass {
  private readonly frames: [SettledFrame, SettledFrame, SettledFrame];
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
    prepared: SettledFrame,
  ) {
    this.frames = [new SettledFrame(), new SettledFrame(), prepared];
  }

  invalidate(): void {
    for (const frame of this.frames) frame.revision = 0;
  }

  renderIntoCurrentFrame(render: (target: RenderTarget) => void): void {
    this.camera.updateMatrixWorld();
    const [current] = this.frames;
    const matched = current.matches(this.camera);
    this.invalidate();
    if (!matched) return;
    render(current.target);
    current.remember(this.camera, ++this.version);
  }

  get revision(): number {
    return this.displayedRevision;
  }
  setSize(width: number, height: number): void {
    for (const frame of this.frames) frame.setSize(width, height);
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
      const [latest, previous, oldest] = this.frames;
      const matched = this.frames.find((frame) => frame.matches(this.camera));
      const current = matched ?? this.frames.find((frame) => frame.revision === 0) ?? oldest;
      if (current === previous) [this.frames[0], this.frames[1]] = [previous, latest];
      if (current === oldest)
        [this.frames[0], this.frames[1], this.frames[2]] = [oldest, latest, previous];
      const { target } = current;
      if (!matched) {
        current.revision = 0;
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
        current.remember(this.camera, ++this.version);
      }
      this.displayedRevision = current.revision;
      if (!composite) return target;
      const working = this.frames[2];
      working.revision = 0;
      renderer.setRenderTarget(working.target);
      if (!working.initialized) {
        renderer.clear(true, true, false);
        working.initialized = true;
      }
      renderer.copyTextureToTexture(target.texture, working.target.texture);
      renderer.copyTextureToTexture(current.depth, working.depth);
      return working.target;
    } finally {
      renderer.autoClear = autoClear;
    }
  }
}
