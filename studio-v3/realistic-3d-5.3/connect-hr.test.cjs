// node connect-hr.test.cjs — unit checks for the 5.3 heart-rate link (fake Web Bluetooth, no hardware)
const fs = require("fs"), path = require("path");
const { parseHeartRate, createHeartRateLink, FRESH_MS } = require("./connect-hr.js");
const results = []; let failed = 0;
const ok = (name, cond) => { results.push({ name, pass: !!cond }); if (!cond) failed++; console.log((cond ? "PASS " : "FAIL ") + name); };
const dv = bytes => new DataView(Uint8Array.from(bytes).buffer);

function fakeBluetooth({ refuse = false } = {}) {
  const T = () => { const m = new Map(); return { addEventListener: (k, f) => m.set(k, f), removeEventListener: (k, f) => m.get(k) === f && m.delete(k), fire: (k, e) => m.get(k) && m.get(k)(e), has: k => m.has(k) }; };
  const ch = Object.assign(T(), { startNotifications: async () => {} });
  const dev = Object.assign(T(), { gatt: { connected: false, disconnects: 0, async connect() { this.connected = true; return { getPrimaryService: async s => { if (s !== "heart_rate") throw new Error(); return { getCharacteristic: async c => { if (c !== "heart_rate_measurement") throw new Error(); return ch; } }; } }; }, disconnect() { this.connected = false; this.disconnects++; } } });
  return { ch, dev, bluetooth: { requestDevice: async o => { if (refuse) { const e = new Error("x"); e.name = "NotFoundError"; throw e; } fakeBluetooth.lastFilter = o; return dev; } } };
}

(async () => {
  ok("parse uint8", parseHeartRate(dv([0, 72])) === 72);
  ok("parse uint16 flag", parseHeartRate(dv([1, 0x2c, 0x01])) === 300);
  ok("reject >300", parseHeartRate(dv([1, 0x2d, 0x01])) === null);
  ok("reject zero", parseHeartRate(dv([0, 0])) === null);
  ok("reject short", parseHeartRate(dv([1, 5])) === null && parseHeartRate(dv([0])) === null && parseHeartRate(null) === null);

  let t = 0; const now = () => t;
  const none = createHeartRateLink({ navigator: {}, secure: true, now });
  ok("unavailable without Web Bluetooth", !none.available() && (await none.connect()).kind === "none");
  const insecure = createHeartRateLink({ navigator: fakeBluetooth().bluetooth && { bluetooth: fakeBluetooth().bluetooth }, secure: false, now });
  ok("unavailable outside secure context", !insecure.available());

  const f = fakeBluetooth(); const seen = [];
  const link = createHeartRateLink({ navigator: { bluetooth: f.bluetooth }, secure: true, now, onChange: s => seen.push(s) });
  let st = await link.connect();
  ok("requests only the standard heart_rate service", JSON.stringify(fakeBluetooth.lastFilter) === JSON.stringify({ filters: [{ services: ["heart_rate"] }] }));
  ok("connected, no value yet", st.connected && st.kind === "sensor" && st.bpm === null && st.source === "אין נתון עדכני");
  f.ch.fire("characteristicvaluechanged", { target: { value: dv([0, 64]) } });
  st = link.status();
  ok("sensor value with source label", st.bpm === 64 && st.source === "חיישן BLE מחובר");
  f.ch.fire("characteristicvaluechanged", { target: { value: dv([0, 0]) } });
  ok("invalid sample ignored", link.status().bpm === 64);
  t += FRESH_MS + 1;
  st = link.status();
  ok("stale after 15 s: value hidden", st.bpm === null && st.source === "הנתון התיישן");
  link.disconnect("הכל נעצר");
  st = link.status();
  ok("disconnect closes GATT and listeners", !f.dev.gatt.connected && f.dev.gatt.disconnects === 1 && !f.ch.has("characteristicvaluechanged") && !f.dev.has("gattserverdisconnected"));
  ok("disconnect clears value and keeps reason", st.bpm === null && !st.connected && st.message === "הכל נעצר");
  f.ch.fire("characteristicvaluechanged", { target: { value: dv([0, 99]) } });
  ok("late notification after stop ignored", link.status().bpm === null);

  const g = fakeBluetooth(); const l2 = createHeartRateLink({ navigator: { bluetooth: g.bluetooth }, secure: true, now });
  await l2.connect(); g.dev.fire("gattserverdisconnected", {});
  ok("device drop reported", l2.status().message === "החיישן נותק" && !l2.status().connected);

  const r = createHeartRateLink({ navigator: { bluetooth: fakeBluetooth({ refuse: true }).bluetooth }, secure: true, now });
  ok("chooser cancelled", (await r.connect()).message === "לא נבחר חיישן");

  // stop while the chooser is open: the late device must not be adopted
  const h = fakeBluetooth(); let release; h.bluetooth.requestDevice = () => new Promise(res => release = () => res(h.dev));
  const l3 = createHeartRateLink({ navigator: { bluetooth: h.bluetooth }, secure: true, now });
  const p = l3.connect(); ok("pending while chooser open", l3.status().pending);
  l3.disconnect("הכל נעצר"); release(); await p;
  ok("stop during chooser wins", !l3.status().connected && !h.dev.gatt.connected);

  const d = createHeartRateLink({ navigator: {}, secure: true, now }); d.demo();
  ok("demo labelled simulation", d.status().bpm === 72 && d.status().kind === "demo" && d.status().source === "סימולציה בלבד");
  ok("onChange notified", seen.length >= 3);
  ok("no HRV field exposed", !("hrv" in link.status()) && !("rmssd" in link.status()));

  fs.writeFileSync(path.join(__dirname, "CONNECT-HR-UNIT-RESULTS.json"), JSON.stringify({ date: new Date().toISOString(), passed: results.length - failed, total: results.length, results }, null, 1));
  console.log(`${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
