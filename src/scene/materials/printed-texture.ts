import {
  CanvasTexture,
  Texture,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
} from "three";

export function textureFromBitmap(bitmap: ImageBitmap): Texture<ImageBitmap> {
  const texture = new Texture(bitmap);
  texture.flipY = true;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.addEventListener("dispose", () => bitmap.close());
  texture.needsUpdate = true;
  return texture;
}

export function textureFromCanvas(context: CanvasRenderingContext2D): CanvasTexture {
  const texture = new CanvasTexture(context.canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
