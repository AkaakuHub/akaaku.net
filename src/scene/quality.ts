const desktop = {
  compact: false,
  pixelBudget: 1920 * 1080,
  maxDimension: 1920,
  motionPixelBudget: 650_000,
  pixelRatio: 2,
  shadowSize: 2048,
  paperTextureSize: 2048,
  anisotropy: 4,
};
const mobile = {
  compact: true,
  pixelBudget: 850_000,
  maxDimension: 1440,
  motionPixelBudget: 320_000,
  pixelRatio: 1.6,
  shadowSize: 512,
  paperTextureSize: 1792,
  anisotropy: 2,
};

const recovery = {
  compact: false,
  pixelBudget: 650_000,
  maxDimension: 1920,
  motionPixelBudget: 220_000,
  pixelRatio: 1.5,
  shadowSize: 512,
  paperTextureSize: 2048,
  anisotropy: 1,
};

export function renderingProfile(recovering = false) {
  if (window.matchMedia("(pointer: coarse)").matches) return mobile;
  return recovering ? recovery : desktop;
}
