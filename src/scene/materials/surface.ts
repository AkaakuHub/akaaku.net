import { MeshPhysicalMaterial } from "three";
import type {
  MeshPhysicalMaterialParameters,
  MeshStandardMaterial,
  MeshStandardMaterialParameters,
} from "three";
import { PackedSurfaceMaterial } from "./packed-surface-node";
import type { PbrMaps } from "./library";

export function surfaceParameters(maps: PbrMaps): MeshStandardMaterialParameters {
  return {
    map: maps.map,
    normalMap: maps.normalMap,
    aoMap: maps.aoMap,
    roughnessMap: maps.roughnessMap,
    alphaMap: maps.alphaMap,
    roughness: 1,
    metalness: 0,
  };
}

export function scannedSurface(
  maps: PbrMaps,
  parameters: MeshStandardMaterialParameters = {},
): MeshStandardMaterial {
  return new PackedSurfaceMaterial({ ...surfaceParameters(maps), ...parameters });
}

export function physicalSurface(
  maps: PbrMaps,
  parameters: MeshPhysicalMaterialParameters,
): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({ ...surfaceParameters(maps), ...parameters });
}
