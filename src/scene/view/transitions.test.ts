import { Object3D, PerspectiveCamera } from "three";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createView } from "./index";
import { NoticeTour } from "./notice-tour";
import { roomPose } from "./targets";

function createFixture(reducedMotion = false, compact = false) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reducedMotion }) });
  const camera = new PerspectiveCamera(62, 1, 0.05, 40);
  const target = {
    object: new Object3D(),
    width: 1.08,
    height: 0.91,
    depth: 0,
    offsetY: 0,
    topAligned: false,
  };
  const next = new Object3D();
  next.position.x = 1;
  const view = createView(
    camera,
    [target, { ...target, object: next }],
    { ...target, screen: target },
    target,
    () => {},
    () => {},
    () => ({
      width: 390,
      height: 844,
      insetX: 12,
      insetY: 12,
    }),
    new NoticeTour({ getItem: () => "true", setItem: () => {} }, 1),
    compact,
  );
  return { camera, view };
}

function settle(view: ReturnType<typeof createView>): void {
  for (let frame = 0; frame < 240; frame++) view.update(1 / 60);
}

afterEach(() => vi.unstubAllGlobals());

describe("視点を切り替えるアニメーション", () => {
  it("スマホでは次の描画から目的の向きを表示し、中間のフレームを描かない", () => {
    const { camera, view } = createFixture(false, true);
    view.select(1);
    expect(view.moving).toBe(true);
    expect(view.update(1 / 60)).toBe(false);
    const destination = roomPose(1, 1, camera.aspect);
    expect(camera.quaternion.angleTo(destination.quaternion)).toBeLessThan(0.000001);
    expect(view.moving).toBe(false);
  });

  it("スマホで次の掲示を選ぶと最初の描画で用紙を正面に表示する", () => {
    const { camera, view } = createFixture(false, true);
    view.advanceNotice(1);
    expect(view.state).toEqual({ mode: "notice", index: 1 });
    expect(camera.position.x).toBe(0);
    expect(view.update(1 / 60)).toBe(false);
    expect(camera.position.x).toBe(1);
  });

  it("スマホで連続するズーム入力は次の描画にまとめる", () => {
    const { camera, view } = createFixture(false, true);
    const position = camera.position.clone();
    view.zoom(1.2, false);
    view.zoom(1.2, false);
    expect(camera.position.equals(position)).toBe(true);
    expect(view.update(1 / 60)).toBe(false);
    expect(view.zoomFactor).toBeCloseTo(1.44);
    expect(camera.position.equals(position)).toBe(false);
  });

  it("フォーカス解除では通常画質を保ち部屋の回転中だけ解像度を下げる", () => {
    const { view } = createFixture();
    view.back();
    expect(view.moving).toBe(true);
    expect(view.rotating).toBe(false);
    settle(view);
    view.select(1);
    expect(view.rotating).toBe(true);
    view.lock();
    expect(view.rotating).toBe(false);
    view.unlock();
    settle(view);
    expect(view.rotating).toBe(false);
    view.inspectComputer();
    expect(view.moving).toBe(true);
    expect(view.rotating).toBe(false);
    settle(view);
    view.back();
    expect(view.rotating).toBe(false);
  });

  it("動きを減らす設定では向きを切り替えても解像度を下げない", () => {
    const { view } = createFixture(true);
    view.back();
    settle(view);
    view.select(1);
    expect(view.rotating).toBe(false);
  });

  it("20fpsでも60fpsと同じ時間で視点が進む", () => {
    const smooth = createFixture();
    const slow = createFixture();
    smooth.view.back();
    slow.view.back();
    for (let frame = 0; frame < 12; frame++) smooth.view.update(1 / 60);
    for (let frame = 0; frame < 4; frame++) slow.view.update(1 / 20);
    expect(smooth.camera.position.distanceTo(slow.camera.position)).toBeLessThan(0.000001);
    expect(smooth.camera.quaternion.angleTo(slow.camera.quaternion)).toBeLessThan(0.000001);
    for (let frame = 0; frame < 3; frame++) slow.view.update(1 / 20);
    expect(slow.view.moving).toBe(false);
  });

  it("描画が遅れても移動時間を引き延ばさない", () => {
    const { camera, view } = createFixture();
    const destination = roomPose(0, 0, camera.aspect);
    view.back();
    expect(view.update(0.8)).toBe(false);
    expect(camera.position.distanceTo(destination.position)).toBeLessThan(0.000001);
    view.select(1);
    expect(view.update(0.8)).toBe(false);
    expect(view.rotating).toBe(false);
  });

  it("移動中に表示サイズが変わっても途中の視点を保つ", () => {
    const { camera, view } = createFixture();
    view.back();
    view.update(1 / 60);
    const position = camera.position.clone();
    const quaternion = camera.quaternion.clone();
    camera.aspect = 0.5;
    view.resize();
    expect(view.moving).toBe(true);
    expect(camera.position.distanceTo(position)).toBeLessThan(0.000001);
    expect(camera.quaternion.angleTo(quaternion)).toBeLessThan(0.000001);
    settle(view);
    const destination = roomPose(0, 0, camera.aspect);
    expect(camera.position.distanceTo(destination.position)).toBeLessThan(0.000001);
    expect(camera.fov).toBeCloseTo(destination.fov);
  });

  it("動きを減らす設定ではアニメーションせず移動する", () => {
    const { camera, view } = createFixture(true);
    view.back();
    expect(view.update(1 / 60)).toBe(false);
    const destination = roomPose(0, 0, camera.aspect);
    expect(camera.position.distanceTo(destination.position)).toBeLessThan(0.000001);
    expect(camera.quaternion.angleTo(destination.quaternion)).toBeLessThan(0.000001);
  });
});
