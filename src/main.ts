import "./tailwind.css";
import "./interface/keyboard.css";
import { Color, PerspectiveCamera, Scene } from "three";
import { createRoomRenderer } from "./scene/rendering/renderer";
import { createInterface } from "./interface";
import type { Loading } from "./interface/loading";
import { bindRoomSwitch } from "./interface/room-switch";
import { bindRoomControls } from "./interface/controls";
import { assembleClubroom } from "./scene/clubroom";
import { createStaticBatcher } from "./scene/static-batches";
import { illuminate } from "./scene/lighting";
import type { RoomAssetLoader } from "./assets/loading";
import { loadMaterials } from "./scene/materials/library";
import { createRendering } from "./scene/rendering";
import { createView } from "./scene/view";
import { boardInspections } from "./scene/view/board";
import { NoticeTour } from "./scene/view/notice-tour";
import { observeViewport } from "./scene/viewport";
import { observeTokyoWeather } from "./weather/client";
import { weatherAt, type WeatherDay } from "./weather/schema";
import { createFrameMetrics } from "./scene/frame-metrics";
import { loadAreaLightTables } from "./scene/lighting/area-tables";
import { createBoardLoader } from "./scene/board/loading";
import { prepareBoardTextures } from "./scene/board/prepare-textures";
import { createComputerInterface } from "./interface/computer";
import { createContributionDisplay } from "./scene/board/contribution-display";
import { createIntroduction } from "./interface/introduction";
import { createDirectionControls } from "./interface/directions";
import type { WeatherAudio } from "./scene/audio";
import { bindSoundControl } from "./interface/sound";
import { bindHdrControl } from "./interface/hdr";
import { finishFirstFrame } from "./scene/rendering/first-frame";
import { createControlIntroduction } from "./interface/control-introduction";
import type { PaperPrinter } from "./scene/board/printing";
import { printInitialNotices } from "./scene/board/printing/initial";
import { createRoomPassages } from "./interface/passages";
import { observeDisplayVisibility } from "./scene/rendering/display-lifecycle";
import { createSky } from "./scene/daylight/sky";
import { createAtmosphereAnimation } from "./scene/daylight/atmosphere-animation";
import { FrameScheduler } from "./scene/rendering/frame-scheduler";
import { renderingDiagnostics, renderingSession } from "./scene/rendering/session";

export async function startRoom(
  root: HTMLElement,
  loading: Loading,
  weatherReady: Promise<WeatherDay>,
  assets: RoomAssetLoader,
  audio: WeatherAudio,
  avatarReady: Promise<Blob>,
  printer: PaperPrinter,
  fontsReady: Promise<void>,
) {
  const ui = createInterface(root);
  const boardLoader = createBoardLoader(async (state) => {
    const printed = await board.setState(state);
    for (const map of printed) renderer.initTexture(map);
    controls.syncNotices();
    invalidate();
    if (view.state.mode === "notice") ui.setView(view.state, noticeList[view.state.index]);
  });
  boardLoader.preload();
  const batchStaticMeshes = createStaticBatcher();
  let deviceLost = false;
  let prepared = false;
  const recoverRendering = (error: unknown): void => {
    if (deviceLost) return;
    renderingDiagnostics.record(error, "Render recovery");
    deviceLost = true;
    if (!renderingSession.recover(error) && !renderingSession.retryWebGL()) loading.recover(error);
  };
  const rendererReady = createRoomRenderer(ui.canvas, recoverRendering);
  const scene = new Scene();
  const camera = new PerspectiveCamera(62, 1, 0.05, 40);
  camera.position.set(0, 1.55, 0.45);
  const { materials, paperReady, loadRemaining } = loadMaterials(assets);
  const imageDecodeReady = Promise.race([paperReady, assets.packReady]);
  const skyReady = imageDecodeReady.then(() => createSky(assets));
  const lightTablesReady = loadAreaLightTables(rendererReady, assets);
  const printedNotices = printInitialNotices(
    printer,
    assets.paperStock,
    avatarReady,
    boardLoader.takeReady,
  );
  const clubroomReady = assembleClubroom(
    scene,
    materials,
    paperReady,
    printedNotices,
    fontsReady,
    batchStaticMeshes,
    printer,
  );
  const [
    renderer,
    initialWeather,
    { board, privacy, door, windowOpening, lightSwitch, rocker, computer },
    sky,
  ] = await Promise.all([
    rendererReady,
    weatherReady,
    clubroomReady,
    skyReady,
    imageDecodeReady.then(loadRemaining).then(() => performance.mark("room-textures-ready")),
    lightTablesReady,
    assets.packReady,
  ]);
  const viewport = ui.canvas.getBoundingClientRect();
  if (viewport.width > 0 && viewport.height > 0) camera.aspect = viewport.width / viewport.height;
  camera.coordinateSystem = renderer.coordinateSystem;
  camera.updateProjectionMatrix();
  performance.mark("room-assets-and-geometry-ready");
  const frameMetrics = import.meta.env.DEV ? createFrameMetrics(renderer) : undefined;
  loading.rendering(1, 4);
  const initialSample = weatherAt(initialWeather, Date.now());
  const lighting = illuminate(scene, renderer, initialSample, computer.monitor, sky);
  const contributions = createContributionDisplay(board.contributions);
  const noticeList = [...board.notices.values()];
  const inspections = boardInspections(board.notices);
  let introduction: ReturnType<typeof createIntroduction> | undefined;
  let updateDirections: ReturnType<typeof createDirectionControls> | undefined;
  const view = createView(
    camera,
    inspections,
    computer,
    privacy,
    (state) => {
      ui.setView(state, state.mode === "notice" ? noticeList[state.index] : undefined);
      ui.setMoving(true);
      introduction?.update();
      updateDirections?.(state);
    },
    requestFrame,
    () => ui.inspectionViewport(),
    new NoticeTour(localStorage, inspections.length - 1),
  );
  const rendering = await createRendering(
    renderer,
    scene,
    camera,
    computer.monitor,
    computer.fanSurfaces,
    contributions.object,
    sky,
    (value) => loading.rendering(1 + value, 4),
  ).catch((error: unknown) => {
    recoverRendering(error);
    throw error;
  });
  loading.rendering(2, 4);
  const atmosphere = createAtmosphereAnimation(sky, rendering, lighting, requestFrame);
  introduction = createIntroduction(root, view);
  updateDirections = createDirectionControls(root, view);
  updateDirections(view.state);
  const controlIntroduction = createControlIntroduction(root);
  bindSoundControl(root, audio, controlIntroduction);
  bindHdrControl(root, rendering, requestFrame, ui.announce);
  const computerInterface = createComputerInterface(
    computer,
    view,
    invalidate,
    requestFrame,
    lighting.setMonitorPower,
  );
  const requestPassageFrame = (geometryChanged: boolean): void => {
    if (geometryChanged) {
      lighting.invalidateShadows();
      rendering.invalidateGeometry();
      requestFrame();
    } else requestFrame();
  };
  const passages = createRoomPassages(
    root,
    camera,
    view,
    { door, windowOpening },
    requestPassageFrame,
    ui.announce,
  );
  const roomSwitch = bindRoomSwitch(lightSwitch, rocker, lighting.setRoomLights, invalidate);
  let controls: ReturnType<typeof bindRoomControls>;
  const frames = new FrameScheduler(render, completeFrame, recoverRendering);
  let ready = false;
  let displayActive = true;
  const weather = observeTokyoWeather(
    initialWeather,
    (current) => {
      const sample = weatherAt(current, Date.now());
      audio.updateWeather(sample);
      lighting.update(new Date(), sample);
      if (scene.background instanceof Color) rendering.weather.update(sample, scene.background);
      invalidate();
    },
    loading.fail,
  );

  const observeSize = observeViewport(ui.canvas, camera, renderer, rendering, () => {
    if (computer.orientDisplay(camera.aspect < 1)) {
      computer.resizeInspection();
      lighting.setMonitorPower(computerInterface.isPowered());
      lighting.invalidateShadows();
    }
    view.resize();
    rendering.invalidateGeometry();
    invalidate();
  });

  function updateTime() {
    if (document.hidden) return;
    if (Date.now() >= weather.current.expiresAt) {
      void weather.refresh();
      return;
    }
    const sample = weatherAt(weather.current, Date.now());
    audio.updateWeather(sample);
    lighting.update(new Date(), sample);
    if (scene.background instanceof Color) rendering.weather.update(sample, scene.background);
    lighting.invalidateShadows();
    invalidate();
  }
  setInterval(updateTime, 60_000);

  function render(time: number, seconds: number): boolean {
    if (document.hidden || !displayActive || !prepared || deviceLost) return false;
    const viewMoving = view.update(seconds);
    let passageMoving = false;
    for (const passage of passages) passageMoving = passage.update(seconds) || passageMoving;
    const moving = viewMoving || passageMoving;
    atmosphere.advance(time);
    audio.updateCamera(camera);
    ui.setMoving(moving);
    computerInterface.update(time);
    frameMetrics?.begin(moving);
    const animation = contributions.update(camera, time);
    const precipitation = rendering.render({
      moving,
      computerActive: computerInterface.isPowered(),
      contributionsActive: !contributions.revealed,
    });
    frameMetrics?.end(moving);
    return atmosphere.finishFrame(precipitation) || moving || animation;
  }
  async function completeFrame(): Promise<void> {
    const completed = renderer.completedFrame();
    if (ready || document.hidden || !displayActive || deviceLost) return completed;
    ready = true;
    await completed;
    if (deviceLost) return;
    finishFirstFrame();
    loading.complete();
    audio.start();
    controlIntroduction.start();
    introduction?.start();
    void prepareBoardTextures(renderer, board.papers.slice(1), () => {
      if (deviceLost) return "stopped";
      return !document.hidden && displayActive && !view.moving && !view.locked
        ? "ready"
        : "waiting";
    }).catch((error: unknown) => {
      renderingDiagnostics.record(error, "Board texture preparation");
      renderingSession.recover(error);
    });
    void boardLoader.refresh(false).catch(loading.fail);
    void contributions.load().then(requestFrame).catch(loading.fail);
  }
  function invalidate() {
    rendering.invalidate();
    requestFrame();
  }
  function requestFrame() {
    if (document.hidden || !displayActive || deviceLost) return;
    frames.request();
  }
  audio.updateWeather(initialSample);
  if (scene.background instanceof Color) rendering.weather.update(initialSample, scene.background);
  loading.rendering(3, 4);
  controls = bindRoomControls(
    root,
    ui,
    view,
    camera,
    scene,
    board.notices,
    computerInterface,
    roomSwitch,
    () => void boardLoader.refresh(true),
    passages,
    privacy,
  );
  loading.rendering(4, 4);
  prepared = true;
  observeSize();
  observeDisplayVisibility((active) => {
    if (deviceLost) return;
    displayActive = active;
    frames.setActive(active);
    if (active) {
      rendering.resume();
      updateTime();
      invalidate();
    }
  });
  requestFrame();
}
