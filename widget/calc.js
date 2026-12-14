// Runtime estimate for a portable power station. Pure functions, no network, no storage.
// Planning factor 0.85 for inverter and conversion losses (the same planning assumption
// EcoFlow's own runtime guide uses). Range: 0.75 (cold, older battery) to 0.90 (warm, new).

export const FACTOR = 0.85;
export const FACTOR_LOW = 0.75;
export const FACTOR_HIGH = 0.9;

// avgW: average draw over an hour; runW: draw while running; startW: start-up peak.
export const DEVICES = [
  { id: "router", uk: "Wi-Fi роутер", en: "Wi-Fi router", avgW: 10, runW: 12, startW: 12 },
  { id: "phone", uk: "Зарядка телефона", en: "Phone charging", avgW: 10, runW: 20, startW: 20 },
  { id: "laptop", uk: "Ноутбук", en: "Laptop", avgW: 50, runW: 65, startW: 65 },
  { id: "led", uk: "LED-лампа", en: "LED bulb", avgW: 9, runW: 9, startW: 9 },
  { id: "tv", uk: "Телевізор", en: "TV", avgW: 90, runW: 100, startW: 100 },
  { id: "fridge", uk: "Холодильник", en: "Fridge", avgW: 50, runW: 150, startW: 700 },
  { id: "boiler", uk: "Газовий котел", en: "Gas boiler", avgW: 100, runW: 120, startW: 200 },
  { id: "pc", uk: "Комп'ютер з монітором", en: "Desktop PC + monitor", avgW: 200, runW: 250, startW: 250 },
  { id: "starlink", uk: "Starlink", en: "Starlink", avgW: 60, runW: 75, startW: 75 },
  { id: "cpap", uk: "CPAP / кисневий апарат", en: "CPAP machine", avgW: 40, runW: 60, startW: 60 },
  { id: "kettle", uk: "Електрочайник", en: "Electric kettle", avgW: 2000, runW: 2000, startW: 2000 },
  { id: "microwave", uk: "Мікрохвильовка", en: "Microwave", avgW: 1200, runW: 1200, startW: 1200 },
];

const byId = new Map(DEVICES.map((d) => [d.id, d]));

/** Parse the shop's station settings from URL parameters; null if they are not usable. */
export function parseStation(params) {
  const num = (k) => Number(String(params.get(k) ?? "").replace(",", "."));
  const wh = num("wh");
  const w = num("w");
  const surge = num("surge");
  if (!(wh >= 50 && wh <= 100000) || !(w >= 50 && w <= 50000)) return null;
  const name = String(params.get("name") ?? "").slice(0, 80);
  return { name, wh, w, surge: surge >= w && surge <= 100000 ? surge : w };
}

/**
 * items: [{id, qty}] or [{custom: true, w, qty}]; returns load and runtime.
 */
export function estimate(station, items, outageHours = 0) {
  let avg = 0, run = 0, start = 0, maxStartOne = 0;
  for (const it of items) {
    const qty = Math.max(0, Math.min(20, Math.floor(Number(it.qty) || 0)));
    if (!qty) continue;
    let d;
    if (it.custom) {
      const w = Math.max(0, Math.min(10000, Number(it.w) || 0));
      d = { avgW: w, runW: w, startW: w };
    } else {
      d = byId.get(it.id);
      if (!d) continue;
    }
    avg += d.avgW * qty;
    run += d.runW * qty;
    maxStartOne = Math.max(maxStartOne, d.startW - d.runW);
  }
  start = run + maxStartOne; // worst case: everything running and the biggest motor starts
  const result = { avgW: avg, runW: run, startW: start, overload: run > station.w, surgeRisk: !(run > station.w) && start > station.surge };
  if (avg <= 0) return { ...result, hours: null };
  const hours = (station.wh * FACTOR) / avg;
  const low = (station.wh * FACTOR_LOW) / avg;
  const high = (station.wh * FACTOR_HIGH) / avg;
  const out = { ...result, hours, low, high };
  const oh = Number(outageHours);
  if (oh > 0 && oh <= 72) {
    const usedWh = avg * oh;
    out.outage = { hours: oh, enough: hours >= oh, leftPct: Math.max(0, Math.round(100 * (1 - usedWh / (station.wh * FACTOR)))) };
  }
  return out;
}

/** "5 год 20 хв" / "5 h 20 min"; above 99 h shows days. */
export function fmtHours(h, lang = "uk") {
  if (h == null || !isFinite(h)) return "—";
  const total = Math.round(h * 60);
  if (total < 1) return lang === "uk" ? "менше хвилини" : "under a minute";
  const hh = Math.floor(total / 60), mm = total % 60;
  if (hh >= 100) { const d = Math.round(h / 24); return lang === "uk" ? `≈ ${d} діб` : `≈ ${d} days`; }
  if (lang === "uk") return hh ? (mm ? `${hh} год ${mm} хв` : `${hh} год`) : `${mm} хв`;
  return hh ? (mm ? `${hh} h ${mm} min` : `${hh} h`) : `${mm} min`;
}
