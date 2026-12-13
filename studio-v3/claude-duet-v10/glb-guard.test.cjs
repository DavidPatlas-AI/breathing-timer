const fs = require("fs");
const path = require("path");
const G = require("./glb-guard.js");

const results = [];
const check = (name, ok) => results.push({ name, ok: !!ok });

function packGlb(json) {
  let text = JSON.stringify(json);
  const pad = (4 - (Buffer.byteLength(text) % 4)) % 4;
  text += " ".repeat(pad);
  const jsonBytes = Buffer.from(text);
  const bin = Buffer.alloc(4);
  const total = 12 + 8 + jsonBytes.length + 8 + bin.length;
  const header = Buffer.alloc(12);
  header.write("glTF", 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBytes.length, 0);
  jh.writeUInt32LE(0x4E4F534A, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([header, jh, jsonBytes, bh, bin]);
}

const local = packGlb({
  asset: { version: "2.0" },
  buffers: [{ byteLength: 4 }]
});
const remote = packGlb({
  asset: { version: "2.0" },
  buffers: [{ uri: "https://evil.example/secret.bin", byteLength: 4 }]
});
const image = {
  asset: { version: "2.0" },
  images: [{ uri: "https://cdn.example/lung.png" }],
  buffers: [{ byteLength: 4 }]
};
const protocolRelative = packGlb({
  asset: { version: "2.0" },
  images: [{ uri: "//cdn.example/lung.png" }],
  buffers: [{ byteLength: 4 }]
});
const relative = packGlb({
  asset: { version: "2.0" },
  images: [{ uri: "textures/lung.png" }],
  buffers: [{ byteLength: 4 }]
});
const dataUri = packGlb({
  asset: { version: "2.0" },
  images: [{ uri: "data:image/png;base64,aaaa" }],
  buffers: [{ byteLength: 4 }]
});
const escaped = '{"asset":{"version":"2.0"},"buffers":[{"uri":"\\u0068ttps://evil.example/a.bin","byteLength":4}]}';

{
  const v = G.inspect(local);
  check("embedded glb is local", v.ok === true && v.reason === "local" && v.urls.length === 0);
}
{
  const v = G.inspect(remote);
  check("https buffer uri is refused", v.ok === false && v.reason === "external-url" && v.urls.some(u => u.startsWith("https://")));
}
{
  const v = G.inspect(JSON.stringify(image));
  check("gltf text with an https image is refused", v.ok === false && v.urls.some(u => u.includes("cdn.example")));
}
{
  const v = G.inspect(protocolRelative);
  check("protocol-relative uri is refused", v.ok === false && v.reason === "external-url");
}
{
  const v = G.inspect(relative);
  check("a relative texture path stays local", v.ok === true);
}
{
  const v = G.inspect(dataUri);
  check("a data uri stays local", v.ok === true);
}
{
  const v = G.inspect(escaped);
  check("a unicode-escaped https uri is refused", v.ok === false && v.urls.some(u => u.startsWith("https://")));
}
{
  const v = G.inspect("not json and not a glb");
  check("garbage is not accepted", v.ok === false);
}
{
  check("lungs.glb is a local file name", G.allowLocalModelFile("lungs.glb") === true);
  check("https model name is refused", G.allowLocalModelFile("https://evil.example/lungs.glb") === false);
  check("protocol-relative model name is refused", G.allowLocalModelFile("//cdn.example/lungs.glb") === false);
  check("parent path model name is refused", G.allowLocalModelFile("../lungs.glb") === false);
  check("http model name is refused", G.allowLocalModelFile("http://evil.example/a.glb") === false);
}
{
  const backslashHttp = packGlb({
    asset: { version: "2.0" },
    buffers: [{ uri: "https:\\evil.example\\a.bin", byteLength: 4 }]
  });
  const v = G.inspect(backslashHttp);
  check("backslash https uri is refused", v.ok === false && v.reason === "external-url");
}
{
  const backslashProto = packGlb({
    asset: { version: "2.0" },
    images: [{ uri: "\\\\cdn.example\\lung.png" }],
    buffers: [{ byteLength: 4 }]
  });
  const v = G.inspect(backslashProto);
  check("backslash protocol-relative uri is refused", v.ok === false && v.reason === "external-url");
}
{
  const nul = packGlb({
    asset: { version: "2.0" },
    images: [{ uri: "\u0000//cdn.example/lung.png" }],
    buffers: [{ byteLength: 4 }]
  });
  const v = G.inspect(nul);
  check("leading control before a protocol-relative uri is refused", v.ok === false && v.reason === "external-url");
}

const failed = results.filter(r => !r.ok);
const out = { suite: "glb-guard", passed: results.length - failed.length, failed: failed.length, total: results.length, checks: results };
fs.writeFileSync(path.join(__dirname, "GLB-GUARD-RESULTS.json"), JSON.stringify(out, null, 2));
for (const r of results) console.log((r.ok ? "PASS " : "FAIL ") + r.name);
console.log(out.passed + "/" + out.total);
if (failed.length) process.exit(1);
