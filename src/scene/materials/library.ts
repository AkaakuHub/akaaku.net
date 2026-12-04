import type { Texture } from "three";
import { materialDefinitions } from "../../assets/materials";
import type { MetalDefinition, SurfaceDefinition } from "../../assets/materials";
import { createTextureLoader } from "./textures";
import type { RoomAssetLoader } from "../../assets/loading";

export interface PbrMaps {
  map: Texture<ImageBitmap | null>;
  normalMap: Texture<ImageBitmap | null>;
  roughnessMap: Texture<ImageBitmap | null>;
  aoMap: Texture<ImageBitmap | null> | null;
  alphaMap: Texture<ImageBitmap | null> | null;
}

export type MetalMaps = Pick<PbrMaps, "normalMap">;

export function loadMaterials(assets: RoomAssetLoader) {
  const loader = createTextureLoader(assets);
  const { texture } = loader;
  function loadSet({ id, meters, format }: SurfaceDefinition): PbrMaps {
    const packed = format === "arm";
    return {
      map: texture(id, "color", meters),
      normalMap: texture(id, "normal", meters),
      roughnessMap: texture(id, packed ? "arm" : "roughness", meters),
      aoMap: packed ? texture(id, "arm", meters) : null,
      alphaMap: null,
    };
  }
  function loadMetal({ id, meters }: MetalDefinition): MetalMaps {
    const normalMap = texture(id, "normal", meters);
    return { normalMap };
  }
  const materials = {
    floor: loadSet(materialDefinitions.floor),
    plaster: loadSet(materialDefinitions.plaster),
    ceiling: loadSet(materialDefinitions.ceiling),
    oak: loadSet(materialDefinitions.oak),
    walnut: loadSet(materialDefinitions.walnut),
    fabric: loadSet(materialDefinitions.fabric),
    aluminum: loadSet(materialDefinitions.aluminum),
    paint: loadSet(materialDefinitions.paint),
    steel: loadMetal(materialDefinitions.steel),
    powder: loadMetal(materialDefinitions.powder),
    paper: loadSet(materialDefinitions.paper),
    plastic: loadSet(materialDefinitions.plastic),
  };
  const loadPaper = loader.pending.get(materials.paper.map);
  if (!loadPaper) throw new Error("紙の画像が登録されていません。");
  const paperReady = loadPaper().then(() => {
    const stock = materials.paper.map.image;
    if (!stock) throw new Error("紙の画像が準備されていません。");
    return stock;
  });
  return {
    materials,
    paperReady,
    async loadRemaining(): Promise<void> {
      await Promise.all([...loader.pending.values()].map((load) => load()));
    },
  };
}

export type MaterialLibrary = ReturnType<typeof loadMaterials>["materials"];
