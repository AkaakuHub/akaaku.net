import { ColorManagement, HalfFloatType, NoToneMapping, RenderTarget } from "three";
import type { Texture } from "three";
import { ConvertNode, MeshBasicNodeMaterial, QuadMesh, WebGPUBackend } from "three/webgpu";
import type { Node } from "three/webgpu";
import type { RoomRenderer } from "./room-renderer";
import { positionGeometry, sRGBTransferOETF, texture, uniform, uv, vec4 } from "three/tsl";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { DisplayState } from "./display-state";
import { displayTone } from "./display-tone";

const hdrHeadroom = 4;

function fullscreenQuad(fragment: Node<"vec4">): QuadMesh {
  const material = new MeshBasicNodeMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  material.vertexNode = vec4(positionGeometry.xy, 0, 1);
  material.fragmentNode = fragment;
  return new QuadMesh(material);
}

class DisplayAntialias {
  private readonly staticTarget = new RenderTarget(1, 1, {
    type: HalfFloatType,
    depthBuffer: false,
  });
  private readonly motion:
    | { target: RenderTarget; filteredTarget: RenderTarget; output: QuadMesh }
    | undefined;
  private readonly source = texture(this.staticTarget.texture, uv());
  // 隣接画素を直接取得するため、FXAAの入出力を同じ解像度にそろえる。
  private readonly filtered = new ConvertNode<"vec4">(fxaa(this.source), "vec4");
  private readonly pipeline = fullscreenQuad(vec4(this.filtered.rgb, 1));

  constructor(compact: boolean) {
    if (compact) return;
    const target = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    const filteredTarget = new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    this.motion = {
      target,
      filteredTarget,
      output: fullscreenQuad(texture(filteredTarget.texture)),
    };
  }

  resize(width: number, height: number, motionWidth: number, motionHeight: number): void {
    this.staticTarget.setSize(width, height);
    this.motion?.target.setSize(motionWidth, motionHeight);
    this.motion?.filteredTarget.setSize(motionWidth, motionHeight);
  }

  async prepare(renderer: RoomRenderer, composite: QuadMesh): Promise<void> {
    renderer.setRenderTarget(this.staticTarget);
    await renderer.compileAsync(composite, composite.camera);
    renderer.setRenderTarget(null);
    await renderer.compileAsync(this.pipeline, this.pipeline.camera);
    if (!this.motion) {
      await renderer.compileAsync(composite, composite.camera);
      return;
    }
    renderer.setRenderTarget(this.motion.filteredTarget);
    await renderer.compileAsync(this.pipeline, this.pipeline.camera);
    renderer.setRenderTarget(null);
    await renderer.compileAsync(this.motion.output, this.motion.output.camera);
  }

  render(renderer: RoomRenderer, composite: QuadMesh, moving: boolean): void {
    const motion = moving ? this.motion : undefined;
    if (moving && !motion) {
      renderer.setRenderTarget(null);
      renderer.render(composite, composite.camera);
      return;
    }
    const target = motion?.target ?? this.staticTarget;
    renderer.setRenderTarget(target);
    renderer.render(composite, composite.camera);
    this.source.value = target.texture;
    renderer.setRenderTarget(motion?.filteredTarget ?? null);
    renderer.render(this.pipeline, this.pipeline.camera);
    if (motion) {
      renderer.setRenderTarget(null);
      renderer.render(motion.output, motion.output.camera);
    }
  }
}

function useEncodedOutput(renderer: RoomRenderer): () => void {
  const depth = renderer.depth;
  const toneMapping = renderer.toneMapping;
  const colorSpace = renderer.outputColorSpace;
  const xr = renderer.xr.enabled;
  renderer.depth = false;
  renderer.toneMapping = NoToneMapping;
  renderer.outputColorSpace = ColorManagement.workingColorSpace;
  renderer.xr.enabled = false;
  return () => {
    renderer.depth = depth;
    renderer.toneMapping = toneMapping;
    renderer.outputColorSpace = colorSpace;
    renderer.xr.enabled = xr;
  };
}

export class DisplayPass {
  private readonly exposure = uniform(1);
  private readonly headroom = uniform(1);
  private readonly composite: QuadMesh;
  private readonly antialias: DisplayAntialias;
  private readonly source;
  private readonly state = new DisplayState();

  constructor(
    private readonly renderer: RoomRenderer,
    source: Texture,
  ) {
    this.source = texture(source);
    const headroom = renderer.backend instanceof WebGPUBackend ? this.headroom : undefined;
    const mapped = displayTone(this.source.rgb, this.exposure, headroom);
    const encoded = new ConvertNode<"vec3">(sRGBTransferOETF(mapped), "vec3");
    this.composite = fullscreenQuad(vec4(encoded, 1));
    this.antialias = new DisplayAntialias(renderer.profile.compact);
  }

  async prepare(): Promise<void> {
    const renderer = this.renderer;
    const target = renderer.getRenderTarget();
    const restore = useEncodedOutput(renderer);
    performance.mark("room-display-shaders-start");
    try {
      await this.antialias.prepare(renderer, this.composite);
      performance.mark("room-display-shaders-ready");
    } finally {
      renderer.setRenderTarget(target);
      restore();
    }
  }

  invalidate(): void {
    this.state.invalidate();
  }

  resizeTargets(width: number, height: number, motionWidth: number, motionHeight: number): void {
    this.antialias.resize(width, height, motionWidth, motionHeight);
    this.invalidate();
  }

  render(source: Texture, revision: number, changing: boolean, moving: boolean): void {
    const renderer = this.renderer;
    this.source.value = source;
    this.exposure.value = renderer.toneMappingExposure;
    this.headroom.value = renderer.hdrActive ? hdrHeadroom : 1;
    if (
      !this.state.update(
        {
          source,
          revision,
          exposure: this.exposure.value,
          headroom: this.headroom.value,
        },
        changing,
      )
    )
      return;
    const restore = useEncodedOutput(renderer);
    try {
      this.antialias.render(renderer, this.composite, moving);
    } finally {
      restore();
    }
  }
}
