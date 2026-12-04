import {
  DirectionalLight,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RectAreaLight,
  Texture,
} from "three";
import {
  MeshBasicNodeMaterial,
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  RectAreaLightNode,
} from "three/webgpu";
import { describe, expect, it } from "vite-plus/test";
import { RoomNodeLibrary } from "./node-library";
import { RoomDirectionalLightNode } from "../lighting/notice-light-nodes";
import { noticeMaterial, noticeSurface } from "../lighting/notice-light";
import { PackedSurfaceMaterial, PackedSurfaceNodeMaterial } from "../materials/packed-surface-node";

describe("部室の材質と光源の変換", () => {
  const library = new RoomNodeLibrary();

  it("背景にも使う基本材質の色と画像を引き継ぐ", () => {
    const material = new MeshBasicMaterial({ color: 0x254c72, map: new Texture() });
    const converted = library.fromMaterial(material);
    expect(converted).toBeInstanceOf(MeshBasicNodeMaterial);
    if (!(converted instanceof MeshBasicNodeMaterial))
      throw new Error("基本材質を変換できません。");
    expect(converted.color).toBe(material.color);
    expect(converted.map).toBe(material.map);
  });

  it("標準材質のPBR画像と表面の設定を引き継ぐ", () => {
    const material = new MeshStandardMaterial({
      normalMap: new Texture(),
      roughnessMap: new Texture(),
      aoMap: new Texture(),
      roughness: 0.73,
      metalness: 0.2,
    });
    const converted = library.fromMaterial(material);
    expect(converted).toBeInstanceOf(MeshStandardNodeMaterial);
    if (!(converted instanceof MeshStandardNodeMaterial))
      throw new Error("標準材質を変換できません。");
    expect(converted.normalMap).toBe(material.normalMap);
    expect(converted.roughnessMap).toBe(material.roughnessMap);
    expect(converted.aoMap).toBe(material.aoMap);
    expect(converted.roughness).toBe(0.73);
    expect(converted.metalness).toBe(0.2);
  });

  it("塗装材質の複製でも画像と各チャンネルの指定を引き継ぐ", () => {
    const image = new Texture();
    const material = new PackedSurfaceMaterial({
      aoMap: image,
      roughnessMap: image,
      metalnessMap: image,
    });
    material.painted = 1;

    const exterior = material.clone();
    exterior.roughnessMap = null;
    exterior.aoMapIntensity = 0.4;

    expect(library.fromMaterial(exterior)).toBeInstanceOf(PackedSurfaceNodeMaterial);
    expect(exterior.painted).toBe(1);
    expect(exterior.roomSurfaceMap).toBe(image);
    expect(exterior.roomSurfaceWeights.toArray()).toEqual([0.4, 0, 1]);
    expect(material.roomSurfaceWeights.toArray()).toEqual([1, 1, 1]);
  });

  it("物理材質の透過とコーティングと布の反射を維持する", () => {
    const material = new MeshPhysicalMaterial({
      clearcoat: 0.65,
      clearcoatRoughness: 0.32,
      transmission: 0.7,
      thickness: 0.002,
      sheen: 0.8,
      sheenColor: 0xc1b9a0,
    });
    const converted = library.fromMaterial(material);
    expect(converted).toBeInstanceOf(MeshPhysicalNodeMaterial);
    if (!(converted instanceof MeshPhysicalNodeMaterial))
      throw new Error("物理材質を変換できません。");
    expect(converted.clearcoat).toBe(0.65);
    expect(converted.clearcoatRoughness).toBe(0.32);
    expect(converted.transmission).toBe(0.7);
    expect(converted.thickness).toBe(0.002);
    expect(converted.sheen).toBe(0.8);
    expect(converted.sheenColor).toBe(material.sheenColor);
  });

  it("影や合成に使うノード材質を作り直さない", () => {
    const material = new MeshBasicNodeMaterial({ depthWrite: false, toneMapped: false });
    expect(library.fromMaterial(material)).toBe(material);
  });

  it("掲示面の照明設定を通常の材質と分けてシェーダーへ引き継ぐ", () => {
    const material = noticeMaterial(new MeshStandardMaterial());
    const converted = library.fromMaterial(material);
    expect(converted.name).toBe(noticeSurface);
    expect(converted.customProgramCacheKey()).toBe(noticeSurface);
    expect(converted.customProgramCacheKey()).not.toBe(
      new MeshStandardMaterial().customProgramCacheKey(),
    );
  });

  it("天体光と矩形光源にThree.jsの実装を使う", () => {
    expect(library.getLightNodeClass(DirectionalLight)).toBe(RoomDirectionalLightNode);
    expect(library.getLightNodeClass(RectAreaLight)).toBe(RectAreaLightNode);
  });
});
