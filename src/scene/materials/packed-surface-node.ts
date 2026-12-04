import { DataTexture, MeshStandardMaterial, Vector3 } from "three";
import { ConvertNode, MeshStandardNodeMaterial } from "three/webgpu";

import { materialReference, mix, vec3, vec4 } from "three/tsl";

const neutral = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
neutral.needsUpdate = true;

const input = new ConvertNode<"vec4">(materialReference("roomSurfaceMap", "texture"), "vec4");
const weights = new ConvertNode<"vec3">(materialReference("roomSurfaceWeights", "vec3"), "vec3");
const painted = new ConvertNode<"float">(materialReference("painted", "float"), "float");
const roughness = new ConvertNode<"float">(materialReference("roughness", "float"), "float");
const metalness = new ConvertNode<"float">(materialReference("metalness", "float"), "float");
const channels = input.toVar();

const colorInput = new ConvertNode<"vec4">(materialReference("roomColorMap", "texture"), "vec4");
const usesEmissiveMap = new ConvertNode<"float">(
  materialReference("usesEmissiveMap", "float"),
  "float",
);
const diffuseColor = new ConvertNode<"vec3">(materialReference("color", "color"), "vec3");
const emissiveColor = new ConvertNode<"vec3">(materialReference("emissive", "color"), "vec3");
const intensity = new ConvertNode<"float">(
  materialReference("emissiveIntensity", "float"),
  "float",
);
const colorSample = colorInput.toVar();

export class PackedSurfaceMaterial extends MeshStandardMaterial {
  override readonly type = "PackedSurfaceMaterial";
  painted = 0;

  override copy(source: MeshStandardMaterial): this {
    super.copy(source);
    this.painted = source instanceof PackedSurfaceMaterial ? source.painted : 0;
    return this;
  }

  private readonly weights = new Vector3();

  get roomColorMap() {
    if (this.emissiveMap && this.emissiveMap !== this.map)
      throw new Error("拡散色と発光色に使う画像が一致しません。");
    return this.map ?? neutral;
  }

  get usesEmissiveMap(): number {
    return this.emissiveMap ? 1 : 0;
  }

  get roomSurfaceMap() {
    const { aoMap, roughnessMap, metalnessMap } = this;
    const packed = aoMap ?? roughnessMap ?? metalnessMap;
    if (
      (aoMap && aoMap !== packed) ||
      (roughnessMap && roughnessMap !== packed) ||
      (metalnessMap && metalnessMap !== packed)
    )
      throw new Error("遮蔽・粗さ・金属度に使う画像が一致しません。");
    return packed ?? neutral;
  }

  get roomSurfaceWeights(): Vector3 {
    return this.weights.set(
      this.aoMap ? this.aoMapIntensity : 0,
      this.roughnessMap ? 1 : 0,
      this.metalnessMap ? 1 : 0,
    );
  }
}

export class PackedSurfaceNodeMaterial extends MeshStandardNodeMaterial {
  constructor() {
    super();
    const surfaceMetalness = metalness.mul(mix(1, channels.b, weights.b)).toVar();
    this.colorNode = vec4(mix(diffuseColor, vec3(1), surfaceMetalness.mul(painted)), 1).mul(
      colorSample,
    );
    this.emissiveNode = emissiveColor
      .mul(intensity)
      .mul(mix(vec3(1), colorSample.rgb, usesEmissiveMap));
    this.aoNode = channels.r.sub(1).mul(weights.r).add(1);
    this.roughnessNode = roughness.mul(mix(1, channels.g, weights.g));
    this.metalnessNode = surfaceMetalness;
  }
}
