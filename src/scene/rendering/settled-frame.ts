import { DepthTexture, HalfFloatType, Matrix4, RenderTarget } from "three";
import type { PerspectiveCamera } from "three";

export class SettledFrame {
  readonly depth = new DepthTexture(1, 1);
  readonly target = new RenderTarget(1, 1, { type: HalfFloatType, depthTexture: this.depth });
  private readonly world = new Matrix4();
  private readonly projection = new Matrix4();
  revision = 0;
  initialized = false;

  setSize(width: number, height: number): void {
    this.target.setSize(width, height);
    this.initialized = false;
    this.revision = 0;
  }

  matches(camera: PerspectiveCamera): boolean {
    return (
      this.revision !== 0 &&
      this.world.equals(camera.matrixWorld) &&
      this.projection.equals(camera.projectionMatrix)
    );
  }

  remember(camera: PerspectiveCamera, revision: number): void {
    this.world.copy(camera.matrixWorld);
    this.projection.copy(camera.projectionMatrix);
    this.revision = revision;
    this.initialized = true;
  }
}
