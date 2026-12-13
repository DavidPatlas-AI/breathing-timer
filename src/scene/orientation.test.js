import assert from "node:assert/strict";
import test from "node:test";
import {
  FRONT_YAW,
  RETURN_DELAY_MS,
  ZOOM_MAX,
  ZOOM_MIN,
  createViewRig,
  frontCamera,
} from "./orientation.js";

test("default view is upright, front-facing, and does not drift", () => {
  const rig = createViewRig();
  let pose = rig.step(0);
  assert.equal(pose.offset, 0);
  assert.equal(pose.yaw, FRONT_YAW);
  assert.equal(pose.zoom, 1);
  for (let i = 0; i < 300; i += 1) pose = rig.step(i * 16);
  assert.equal(pose.offset, 0);
  assert.equal(pose.yaw, Math.PI);
});

test("the camera looks straight at the model from the front", () => {
  const cam = frontCamera([0.02, -0.1, 0], 2, 30);
  assert.equal(cam.position[0], cam.target[0]);
  assert.equal(cam.position[1], cam.target[1]);
  assert.ok(cam.position[2] > cam.target[2]);
});

test("after a drag, the view eases back to the front once interaction has been idle", () => {
  const rig = createViewRig();
  rig.begin();
  rig.drag(0.6);
  for (let i = 0; i < 40; i += 1) rig.step(i);
  const turned = rig.step(40);
  assert.ok(Math.abs(turned.offset) > 0.25);
  rig.end(1000);
  const early = rig.step(1000 + RETURN_DELAY_MS - 1);
  assert.ok(Math.abs(early.offset) > 0.2);
  rig.step(1000 + RETURN_DELAY_MS);
  let home = null;
  for (let i = 0; i < 90; i += 1) home = rig.step(4000 + i);
  assert.ok(Math.abs(home.offset) < 0.02);
  assert.equal(home.yaw, FRONT_YAW);
  assert.equal(home.zoom, 1);
});

test("reduced motion snaps back to the front instead of easing", () => {
  const rig = createViewRig({ reducedMotion: true });
  rig.begin();
  rig.drag(0.5);
  rig.pinch(ZOOM_MAX);
  rig.step(0);
  rig.end(0);
  const pose = rig.step(RETURN_DELAY_MS);
  assert.equal(pose.offset, 0);
  assert.equal(pose.yaw, FRONT_YAW);
  assert.equal(pose.zoom, 1);
});

test("pinch zoom stays inside a small range", () => {
  const rig = createViewRig();
  rig.pinch(9);
  let pose = null;
  for (let i = 0; i < 40; i += 1) pose = rig.step(i);
  assert.ok(Math.abs(pose.zoom - ZOOM_MAX) < 0.02);
  rig.pinch(0.1);
  for (let i = 0; i < 40; i += 1) pose = rig.step(100 + i);
  assert.ok(Math.abs(pose.zoom - ZOOM_MIN) < 0.02);
});
