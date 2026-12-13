const fs = require("fs"), path = require("path"), assert = require("assert");
const clinic = fs.readFileSync(path.join(__dirname, "advanced/lungs3d.js"), "utf8");
const start = clinic.indexOf("/* local-gltf-guard:start */");
const end = clinic.indexOf("/* local-gltf-guard:end */");
assert.ok(start >= 0 && end > start, "guard block missing");
const guard = new Function(clinic.slice(start, end) + "\nreturn { gltfDocument, assertEmbeddedGltf, localResourceURL };");
const { gltfDocument, assertEmbeddedGltf, localResourceURL } = guard();

function doc(json) {
  return gltfDocument(new TextEncoder().encode(JSON.stringify(json)).buffer);
}
function glb(json) {
  const body = new TextEncoder().encode(JSON.stringify(json));
  const pad = (4 - (body.length % 4)) % 4;
  const jsonLen = body.length + pad;
  const out = new Uint8Array(12 + 8 + jsonLen);
  out.fill(0x20, 20, 20 + jsonLen);
  out.set([0x67, 0x6c, 0x54, 0x46], 0);
  const view = new DataView(out.buffer);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, jsonLen, true);
  view.setUint32(16, 0x4E4F534A, true);
  out.set(body, 20);
  return gltfDocument(out.buffer);
}

assertEmbeddedGltf(doc({ buffers: [{ byteLength: 4 }], images: [{ bufferView: 0 }] }));
assertEmbeddedGltf(doc({ buffers: [{ uri: "data:application/octet-stream;base64,AAAA" }] }));
assertEmbeddedGltf(doc({ images: [{ uri: "DATA:image/png;base64,AAAA" }] }));
assertEmbeddedGltf(glb({ images: [{ mimeType: "image/png", bufferView: 0 }] }));
for (const uri of ["https://example.test/a.bin", "http://example.test/a.bin", "//example.test/a.bin", "buffers/a.bin", "blob:https://example.test/1", " file.bin"]) {
  assert.throws(() => assertEmbeddedGltf(doc({ buffers: [{ uri }] })), /external glTF/, uri);
}
assert.throws(() => assertEmbeddedGltf(glb({ images: [{ uri: "https://example.test/tex.png" }] })), /external glTF/);
assert.throws(() => assertEmbeddedGltf(doc({ extensions: { evil: { nested: { uri: "/secret" } } } })), /external glTF/);
assert.equal(localResourceURL("data:image/png;base64,AA"), "data:image/png;base64,AA");
assert.equal(localResourceURL("blob:null/8b2c"), "blob:null/8b2c");
for (const url of ["https://example.test/a", "http://example.test/a", "/a.bin", "buffers/a.bin"]) {
  assert.throws(() => localResourceURL(url), /external glTF/, url);
}
assert.ok(clinic.includes("setURLModifier(localResourceURL)"));
assert.ok(!clinic.includes('GLTFLoader().parse'));
for (const copy of [
  "../breath-ios/www/advanced/lungs3d.js",
  "../breath-ios/ios/App/App/public/advanced/lungs3d.js",
]) assert.equal(fs.readFileSync(path.join(__dirname, copy), "utf8"), clinic, copy);
console.log("PASS: local glTF import rejects external URIs and keeps embedded data and blob URLs");
