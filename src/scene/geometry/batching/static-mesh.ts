import { Mesh } from "three";
import type { Box3, BufferGeometry, Frustum, Material, Sphere } from "three";

export class StaticBatchMesh extends Mesh<BufferGeometry, Material> {
  private readonly bounds: Box3;

  constructor(
    geometry: BufferGeometry,
    material: Material,
    bounds: Box3,
    private readonly sphere: Sphere,
  ) {
    super(geometry, material);
    // 結合時に頂点をワールド座標へ変換している。
    this.bounds = bounds.clone().expandByScalar(0.0001);
  }

  intersectsFrustum(frustum: Frustum): boolean {
    return frustum.intersectsSphere(this.sphere) && frustum.intersectsBox(this.bounds);
  }
}
