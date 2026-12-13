import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { launchPlan } from "./launch.js";

test("guided practice never asks for the microphone", () => {
  for (const source of ["tile", "home", "guide", "mic-denied"]) {
    const plan = launchPlan(source);
    assert.equal(plan.requestMic, false);
    assert.equal(plan.mode, "guide");
  }
  assert.equal(launchPlan("listen").requestMic, true);
  assert.equal(launchPlan("tile").arm, true);
  assert.equal(launchPlan("mic-denied").start, true);
  assert.equal(launchPlan("mic-denied").preset, "relax");
  assert.match(launchPlan("mic-denied").note, /בלי מיקרופון/);
});

test("starting a guided session from an exercise tile does not call getUserMedia", () => {
  const main = readFileSync(new URL("./main.js", import.meta.url), "utf8");
  const body = main.slice(main.indexOf("function renderExercises"), main.indexOf("function renderHistory"));
  assert.equal(body.includes("getUserMedia"), false);
  assert.equal(body.includes("beginListen"), false);
  assert.equal(body.includes("startMicPipeline"), false);
  assert.match(body, /startGuidedFrom\("tile"\)/);
  const home = main.slice(main.indexOf('id === "cta-guide"') === -1 ? main.indexOf("cta-guide") : main.indexOf("cta-guide"));
  assert.match(main, /cta-guide/);
  assert.match(home, /startGuidedFrom\("home"\)/);
  assert.doesNotMatch(main.slice(main.indexOf("function startGuidedFrom"), main.indexOf("function openTap")), /getUserMedia/);
});
