import type { MeshStandardMaterialParameters } from "three";
import { PackedSurfaceMaterial } from "./packed-surface-node";
import type { PbrMaps } from "./library";
import { surfaceParameters } from "./surface";

export function paintedSurface(
  maps: PbrMaps,
  parameters: MeshStandardMaterialParameters,
): PackedSurfaceMaterial {
  const material = new PackedSurfaceMaterial({
    ...surfaceParameters(maps),
    metalness: 1,
    metalnessMap: maps.roughnessMap,
    ...parameters,
  });
  material.painted = 1;
  return material;
}
