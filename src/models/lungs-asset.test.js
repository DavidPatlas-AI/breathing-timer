import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const CREDIT =
  "מודל ריאות תלת־ממדי: Visible Human Male (NIH 3D 3DPX-013408, Kristen Browne, CC-BY)";

function read(relative) {
  return readFileSync(new URL(relative, import.meta.url));
}

test("lungs.glb is the local NIH Visible Human asset with the named meshes", () => {
  const glb = read("../../public/models/lungs.glb");
  assert.equal(glb.length, 1923452);
  assert.equal(glb.readUInt32LE(0), 0x46546c67);
  assert.equal(glb.readUInt32LE(16), 0x4e4f534a);
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
  const byName = Object.fromEntries(json.meshes.map((mesh) => [mesh.name, mesh]));
  assert.ok(byName.lungs);
  assert.ok(byName.trachea_larynx);
  const tris = (mesh) =>
    mesh.primitives.reduce((sum, prim) => sum + json.accessors[prim.indices].count / 3, 0);
  assert.equal(tris(byName.lungs), 74840);
  assert.equal(tris(byName.trachea_larynx), 5160);

  const lungY = json.accessors[1];
  const trachY = json.accessors[4];
  const minY = Math.min(lungY.min[1], trachY.min[1]);
  const maxY = Math.max(lungY.max[1], trachY.max[1]);
  assert.ok(Math.abs(maxY - minY - 2) < 0.02, `expected height 2, got ${maxY - minY}`);
});

test("attribution and the consumer UI credit the model without a health-fund trademark", () => {
  const attribution = read("../../public/models/ATTRIBUTION.md").toString("utf8");
  assert.match(attribution, /CC-BY/);
  assert.match(attribution, /3DPX-013408/);
  assert.match(attribution, /Kristen Browne/);

  const html = read("../../index.html").toString("utf8");
  const main = read("../main.js").toString("utf8");
  const stage = read("../scene/lungs-stage.js").toString("utf8");
  assert.match(html, /lang="he"/);
  assert.match(html, /dir="rtl"/);
  assert.match(html, new RegExp(CREDIT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(html, /התחל להקשיב לנשימה/);
  assert.match(html, /או הקש בקצב הנשימה/);
  assert.match(html, /לא נקלט צליל — נשוף בעדינות לכיוון המסך או עבור להקשה באצבע/);
  assert.match(html, /בוא נתכוונן ביחד/);
  assert.match(html, /רגיעה 4-6/);
  assert.match(html, /איזון 5\.5-5\.5/);
  assert.match(html, /שינה 4-7-8/);
  assert.match(main, /שומע נשימה\.\.\./);
  assert.match(main, /נשיפה מזוהה/);
  assert.match(main, /מחשב קצב\.\.\./);
  assert.match(stage, /"\.\/models\/lungs\.glb"/);
  assert.doesNotMatch(stage, /https?:\/\//);
  for (const source of [html, main, stage]) {
    assert.doesNotMatch(source, /לאומית|Leumit|LEUMIT/);
  }
});
