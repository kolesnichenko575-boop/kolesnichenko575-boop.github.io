import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStation, estimate, fmtHours, FACTOR } from "../calc.js";

const delta2 = { name: "EcoFlow DELTA 2", wh: 1024, w: 1800, surge: 2700 };
const ac180 = { name: "BLUETTI AC180", wh: 1152, w: 1800, surge: 2700 };
const river2pro = { name: "EcoFlow RIVER 2 Pro", wh: 768, w: 800, surge: 1600 };

test("parseStation reads and validates", () => {
  const s = parseStation(new URLSearchParams("name=EcoFlow%20DELTA%202&wh=1024&w=1800&surge=2700"));
  assert.deepEqual(s, delta2);
  assert.equal(parseStation(new URLSearchParams("wh=abc&w=1800")), null);
  assert.equal(parseStation(new URLSearchParams("wh=1024")), null);
  assert.equal(parseStation(new URLSearchParams("wh=1024&w=1800&surge=10")).surge, 1800);
  assert.equal(parseStation(new URLSearchParams("wh=1024,5&w=1800")).wh, 1024.5);
});

test("DELTA 2: router + laptop + 2 LED = 78 W -> about 11 h", () => {
  const r = estimate(delta2, [{ id: "router", qty: 1 }, { id: "laptop", qty: 1 }, { id: "led", qty: 2 }]);
  assert.equal(r.avgW, 78);
  assert.ok(Math.abs(r.hours - (1024 * FACTOR) / 78) < 1e-9);
  assert.equal(fmtHours(r.hours), "11 год 10 хв");
  assert.ok(r.low < r.hours && r.hours < r.high);
  assert.equal(r.overload, false);
});

test("AC180: fridge + router + boiler for a 4 h outage is enough", () => {
  const r = estimate(ac180, [{ id: "fridge", qty: 1 }, { id: "router", qty: 1 }, { id: "boiler", qty: 1 }], 4);
  assert.equal(r.avgW, 160);
  assert.equal(r.outage.enough, true);
  assert.equal(r.outage.leftPct, 35); // 1 - 640/979.2
});

test("RIVER 2 Pro: kettle overloads 800 W", () => {
  const r = estimate(river2pro, [{ id: "kettle", qty: 1 }]);
  assert.equal(r.overload, true);
});

test("RIVER 2 Pro: fridge start plus TV and PC risks the surge limit only when above 1600 W", () => {
  const ok = estimate(river2pro, [{ id: "fridge", qty: 1 }, { id: "tv", qty: 1 }]);
  assert.equal(ok.surgeRisk, false); // 250 run + 550 start = 800
  const two = estimate(river2pro, [{ id: "fridge", qty: 1 }, { id: "pc", qty: 2 }]);
  assert.equal(two.overload, false); // 650 run
  assert.equal(two.surgeRisk, false); // 650 + 550 = 1200 < 1600
  const big = estimate({ ...river2pro, surge: 800 }, [{ id: "fridge", qty: 1 }, { id: "pc", qty: 1 }]);
  assert.equal(big.surgeRisk, true); // 400 + 550 = 950 > 800
});

test("custom device, zero load, junk input", () => {
  assert.equal(estimate(delta2, []).hours, null);
  assert.equal(estimate(delta2, [{ id: "nope", qty: 3 }]).hours, null);
  const c = estimate(delta2, [{ custom: true, w: "100", qty: 1 }]);
  assert.equal(c.avgW, 100);
  assert.equal(estimate(delta2, [{ id: "router", qty: -5 }]).hours, null);
  assert.equal(estimate(delta2, [{ id: "router", qty: 1000 }]).avgW, 200); // capped at 20
});

test("not enough for a long outage", () => {
  const r = estimate(river2pro, [{ id: "pc", qty: 1 }], 6);
  assert.equal(r.outage.enough, false);
  assert.equal(r.outage.leftPct, 0);
});

test("fmtHours", () => {
  assert.equal(fmtHours(0.5), "30 хв");
  assert.equal(fmtHours(2), "2 год");
  assert.equal(fmtHours(2.25, "en"), "2 h 15 min");
  assert.equal(fmtHours(200), "≈ 8 діб");
  assert.equal(fmtHours(null), "—");
});
