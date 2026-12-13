/* Local-only check for .glb / .gltf bytes.
 * A model may be embedded or use a relative file next to the page.
 * Any http://, https://, or protocol-relative URL is refused, so a model
 * cannot make the phone fetch a remote buffer or texture.
 * Works in the page (window.GlbGuard) and in Node (module.exports).
 */
(function (g) {
  "use strict";

  function bytesOf(input) {
    if (typeof input === "string") return new TextEncoder().encode(input);
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    throw new Error("unsupported model bytes");
  }

  function jsonText(input) {
    const u8 = bytesOf(input);
    const magic = String.fromCharCode(u8[0] || 0, u8[1] || 0, u8[2] || 0, u8[3] || 0);
    if (magic === "glTF" && u8.length >= 20) {
      const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      let offset = 12;
      while (offset + 8 <= u8.length) {
        const len = view.getUint32(offset, true);
        const type = view.getUint32(offset + 4, true);
        offset += 8;
        const end = Math.min(u8.length, offset + len);
        const chunk = u8.subarray(offset, end);
        offset += len;
        if (type === 0x4E4F534A) {
          return new TextDecoder("utf-8", { fatal: false }).decode(chunk).replace(/\0+$/g, "").trim();
        }
      }
      throw new Error("glb json chunk missing");
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(u8);
  }

  /* Browsers turn \ into / and ignore leading controls, so fold those before the check. */
  function foldUrl(value) {
    return String(value).replace(/\\/g, "/").replace(/^[\u0000-\u0020]+/, "");
  }

  function isExternalUrl(value) {
    if (typeof value !== "string") return false;
    const t = foldUrl(value);
    if (/^https?:\/\//i.test(t)) return true;
    if (t.startsWith("//")) return true;
    return false;
  }

  /* A packaged model may only be a file name in this folder. */
  function allowLocalModelFile(name) {
    if (typeof name !== "string") return false;
    const t = name.trim();
    if (!t || t.length > 80) return false;
    if (/[\0/\\]/.test(t) || t.includes("..")) return false;
    if (t.startsWith("//")) return false;
    if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return false;
    if (isExternalUrl(t)) return false;
    return /^[A-Za-z0-9._-]+\.(glb|gltf)$/.test(t);
  }

  function collect(node, hits, path) {
    if (typeof node === "string") {
      if (isExternalUrl(node)) hits.push({ path: path || "$", url: node.trim() });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((v, i) => collect(v, hits, path + "[" + i + "]"));
      return;
    }
    if (node && typeof node === "object") {
      Object.keys(node).forEach(k => collect(node[k], hits, path ? path + "." + k : k));
    }
  }

  function inspect(input) {
    let text;
    try { text = jsonText(input); }
    catch (e) { return { ok: false, reason: "unreadable", urls: [] }; }
    const raw = [];
    const folded = text.replace(/\\/g, "/").replace(/[\u0000-\u001F]+/g, "");
    const re = /https?:\/\/[^\s"'<>]+/gi;
    let m;
    while ((m = re.exec(folded))) raw.push(m[0]);
    const proto = folded.match(/["']\/\/[^"'\s]+/g) || [];
    proto.forEach(p => raw.push(p.slice(1)));
    let doc = null;
    let parsed = false;
    try { doc = JSON.parse(text); parsed = true; }
    catch (e) { parsed = false; }
    const hits = [];
    if (parsed) collect(doc, hits, "");
    const urls = [];
    hits.forEach(h => { if (urls.indexOf(h.url) < 0) urls.push(h.url); });
    raw.forEach(u => { if (urls.indexOf(u) < 0) urls.push(u); });
    if (urls.length) return { ok: false, reason: "external-url", urls, hits };
    if (!parsed) return { ok: false, reason: "invalid-json", urls: [] };
    return { ok: true, reason: "local", urls: [] };
  }

  const api = { inspect, isExternalUrl, allowLocalModelFile };
  g.GlbGuard = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
