import { AlwaysDepth } from "three";
import type { Object3D, PerspectiveCamera, RenderTarget, Scene } from "three";
import { MeshBasicNodeMaterial, QuadMesh } from "three/webgpu";
import type { Renderer } from "three/webgpu";
import { positionGeometry, texture, vec4 } from "three/tsl";
import { preparePass } from "./prepare-pass";
import { SettledFrame } from "./settled-frame";

type SurfaceRenderer = Pick<Renderer, "autoClear" | "setRenderTarget" | "render">;

export class ScenePass {
  private current = new SettledFrame();
  private previous: SettledFrame;
  private version = 0;
  private displayedRevision = 0;
  private readonly color = texture(this.current.target.texture);
  private readonly depth = texture(this.current.depth);
  private readonly material = new MeshBasicNodeMaterial({
    depthFunc: AlwaysDepth,
    toneMapped: false,
  });
  private readonly quad = new QuadMesh(this.material);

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
    this.material.vertexNode = vec4(positionGeometry.xy, 0, 1);
    this.material.fragmentNode = this.color;
    this.material.depthNode = this.depth.r;
  }

  invalidate(): void {
    this.current.revision = 0;
    this.previous.revision = 0;
  }
  async prepare(
    renderer: Pick<Renderer, "getRenderTarget" | "setRenderTarget" | "compileAsync">,
    target: RenderTarget,
  ): Promise<void> {
    await preparePass(renderer, this.quad, this.quad.camera, target);
  }
  get revision(): number {
    return this.displayedRevision;
  }
  setSize(width: number, height: number): void {
    this.current.target.setSize(width, height);
    this.previous.target.setSize(width, height);
    this.invalidate();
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
      this.color.value = target.texture;
      this.depth.value = this.current.depth;
      renderer.setRenderTarget(this.previous.target);
      renderer.render(this.quad, this.quad.camera);
      return this.previous.target;
    } finally {
      renderer.autoClear = autoClear;
    }
  }
}
