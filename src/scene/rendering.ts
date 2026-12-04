import { DepthTexture, HalfFloatType, NoToneMapping, RenderTarget } from "three";
import type { Mesh, Object3D, PerspectiveCamera, Scene } from "three";
import { WebGPUBackend } from "three/webgpu";
import type { RoomRenderer, HdrObserver } from "./rendering/room-renderer";
import { WeatherPass } from "./weather";
import { ScenePass } from "./rendering/scene-pass";
import { DynamicSurfacePass } from "./rendering/dynamic-pass";
import { DisplayPass } from "./rendering/display-pass";
import { fitPixelBudget } from "./rendering/resolution";
import { SceneTransforms } from "./rendering/scene-transforms";
import { SkyPass } from "./rendering/sky-pass";
import type { createSky } from "./daylight/sky";
import { StaticSceneBundles } from "./rendering/static-bundles";
import { prepareScene } from "./rendering/prepare-scene";
import { SettledFrame } from "./rendering/settled-frame";

export async function createRendering(
  renderer: RoomRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  monitor: Mesh,
  fanSurfaces: readonly Mesh[],
  contributions: Object3D,
  sky: Awaited<ReturnType<typeof createSky>>,
  progress: (value: number) => void,
) {
  renderer.toneMapping = NoToneMapping;
  const frame = new SettledFrame();
  const motionFrame = new RenderTarget(1, 1, {
    type: HalfFloatType,
    depthTexture: new DepthTexture(1, 1),
  });
  scene.add(sky.horizon);
  await prepareScene(renderer, scene, camera, frame.target, progress);
  const bundles =
    renderer.backend instanceof WebGPUBackend ? new StaticSceneBundles(scene) : undefined;
  const transforms = new SceneTransforms(scene);
  const dynamic = new DynamicSurfacePass(
    monitor,
    fanSurfaces,
    contributions,
    scene,
    camera,
    bundles?.root,
  );
  const skyPass = new SkyPass(sky.object, camera);
  const surfaces = new ScenePass(
    scene,
    camera,
    [monitor, ...fanSurfaces, contributions],
    (renderer, target) => {
      dynamic.renderStatic(renderer, target);
      if (!sky.moving && skyPass.visible) skyPass.render(renderer, target);
    },
    frame,
  );
  const weather = new WeatherPass(camera);
  const display = new DisplayPass(renderer, frame.target.texture);
  if (skyPass.visible) await skyPass.prepare(renderer, frame.target);
  await display.prepare();
  return {
    weather,
    get skyVisible() {
      return skyPass.visible;
    },
    observeHdr: (observer: HdrObserver) => renderer.observeHdr(observer),
    toggleHdr() {
      const enabled = renderer.toggleHdr();
      display.invalidate();
      return enabled;
    },
    invalidate() {
      bundles?.updateLights();
      surfaces.invalidate();
    },
    invalidateGeometry() {
      transforms.invalidate();
      surfaces.invalidate();
    },
    resume() {
      bundles?.invalidate();
      renderer.refreshDisplay();
      display.invalidate();
      surfaces.invalidate();
      transforms.invalidate();
    },
    setSize(width: number, height: number) {
      const size = fitPixelBudget(
        width,
        height,
        renderer.profile.pixelBudget,
        renderer.profile.maxDimension,
      );
      const motion = fitPixelBudget(
        size.width,
        size.height,
        renderer.profile.motionPixelBudget,
        renderer.profile.maxDimension,
      );
      motionFrame.setSize(motion.width, motion.height);
      surfaces.setSize(size.width, size.height);
      display.resizeTargets(size.width, size.height, motion.width, motion.height);
    },
    render({
      moving,
      computerActive,
      contributionsActive,
    }: {
      moving: boolean;
      computerActive: boolean;
      contributionsActive: boolean;
    }) {
      transforms.update();
      const finishContributions =
        !moving && dynamic.finishingContributions(computerActive, contributionsActive);
      if (dynamic.setActive(computerActive, contributionsActive)) {
        if (finishContributions)
          surfaces.renderIntoCurrentFrame((target) =>
            dynamic.renderContributions(renderer, target),
          );
        else surfaces.invalidate();
      }
      const precipitation = weather.active;
      const drawSky = skyPass.visible && (moving || sky.moving);
      // 空は深度を書き換えず、同じ視点なら直前の空に上書きすることができる。
      const compose = (!moving && dynamic.visible) || precipitation;
      const input = surfaces.render(renderer, motionFrame, moving, compose);
      if (drawSky) skyPass.render(renderer, input);
      if (compose) {
        if (!moving) dynamic.render(renderer, input);
        if (precipitation) weather.render(renderer, input);
      }
      const autoClear = renderer.autoClear;
      renderer.autoClear = true;
      try {
        display.setSize(input.width, input.height, moving);
        display.render(input.texture, surfaces.revision, drawSky || compose);
      } finally {
        renderer.autoClear = autoClear;
      }
      return precipitation;
    },
  };
}
