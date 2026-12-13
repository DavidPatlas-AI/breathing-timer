/* BREATH OS 5.3 — heart-rate link, ported from 5.2 "Smart Connect" (classic-5.2.html, BLE block).
   Same rules as 5.2: standard BLE Heart Rate service only (0x180D / 0x2A37), value shown only while fresh (15 s),
   every value carries its source label, demo is labelled "סימולציה בלבד", HRV is never derived from it.
   UMD: window.ConnectHR in the page, require() in Node tests. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ConnectHR = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const FRESH_MS = 15000;

  // identical to 5.2 parseHeartRate: flags bit0 → uint16, otherwise uint8; 1..300 bpm only
  function parseHeartRate(view) {
    if (!view || typeof view.getUint8 !== "function" || view.byteLength < 2) return null;
    const wide = (view.getUint8(0) & 1) !== 0;
    if (wide && view.byteLength < 3) return null;
    const bpm = wide ? view.getUint16(1, true) : view.getUint8(1);
    return bpm > 0 && bpm <= 300 ? bpm : null;
  }

  function createHeartRateLink(opts = {}) {
    const nav = opts.navigator || (typeof navigator !== "undefined" ? navigator : {});
    const clock = opts.now || (() => performance.now());
    const secure = opts.secure != null ? opts.secure : (typeof isSecureContext !== "undefined" && isSecureContext);
    const onChange = opts.onChange || (() => {});
    let token = 0, device = null, characteristic = null, listener = null, dropListener = null;
    let last = null, kind = "none", pending = false, message = "לא מחובר";

    const available = () => !!(secure && nav.bluetooth && nav.bluetooth.requestDevice);
    const emit = () => { try { onChange(status()); } catch (e) { /* UI errors must not break the link */ } };

    function status() {
      const t = clock(), fresh = !!last && t - last.t < FRESH_MS;
      return {
        kind, pending, connected: !!device, available: available(), message,
        bpm: fresh ? last.bpm : null, fresh,
        ageSec: last ? Math.floor((t - last.t) / 1000) : null,
        source: fresh ? (kind === "demo" ? "סימולציה בלבד" : "חיישן BLE מחובר") : (last ? "הנתון התיישן" : "אין נתון עדכני")
      };
    }

    function disconnect(msg = "לא מחובר") {
      token++; pending = false;
      const d = device, ch = characteristic;
      device = null; characteristic = null;
      if (ch && listener) ch.removeEventListener("characteristicvaluechanged", listener);
      if (d && dropListener) d.removeEventListener("gattserverdisconnected", dropListener);
      listener = null; dropListener = null;
      if (d && d.gatt && d.gatt.connected) { try { d.gatt.disconnect(); } catch (e) { } }
      last = null; kind = "none"; message = msg;
      emit();
    }

    async function connect() {
      if (!available() || pending || device) return status();
      disconnect();
      const mine = ++token; pending = true; message = "ממתין לבחירת חיישן"; emit();
      try {
        const chosen = await nav.bluetooth.requestDevice({ filters: [{ services: ["heart_rate"] }] });
        if (mine !== token) return status();
        device = chosen;
        dropListener = () => { if (device === chosen) disconnect("החיישן נותק"); };
        chosen.addEventListener("gattserverdisconnected", dropListener);
        const server = await chosen.gatt.connect();
        if (mine !== token) { if (chosen.gatt.connected) chosen.gatt.disconnect(); return status(); }
        const service = await server.getPrimaryService("heart_rate");
        if (mine !== token) return status();
        const ch = await service.getCharacteristic("heart_rate_measurement");
        if (mine !== token) return status();
        characteristic = ch; kind = "sensor";
        listener = e => { if (mine !== token || kind !== "sensor") return; const bpm = parseHeartRate(e.target.value); if (bpm !== null) { last = { bpm, t: clock() }; emit(); } };
        ch.addEventListener("characteristicvaluechanged", listener);
        await ch.startNotifications();
        if (mine !== token) return status();
        pending = false; message = "מחובר · ממתין לנתון"; emit();
      } catch (e) {
        if (mine === token) disconnect(e && e.name === "NotFoundError" ? "לא נבחר חיישן" : "החיבור נכשל");
      }
      return status();
    }

    function demo() { disconnect(); kind = "demo"; last = { bpm: 72, t: clock() }; message = "הדגמה בלבד – לא מחובר"; emit(); return status(); }

    return { available, connect, demo, disconnect, status };
  }

  return { parseHeartRate, createHeartRateLink, FRESH_MS };
});
