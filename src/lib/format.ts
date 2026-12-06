/* Shared number, date and quantity helpers. Safe to import on server and client. */

export const TZ = "Africa/Nairobi";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;
export const cents = (n: number) => Math.round(n * 100);

export function money(n: number | null | undefined) {
  return Number(n ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function ksh(n: number | null | undefined) {
  return "KSh " + money(n);
}
export function kshWhole(n: number) {
  return "KSh " + Math.round(n).toLocaleString("en-US");
}
export function num(n: number | null | undefined, max = 4) {
  return Number(n ?? 0).toLocaleString("en-US", { maximumFractionDigits: max });
}
export function shortNum(n: number) {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(Math.round(n));
}

/** Today's date in the business timezone as YYYY-MM-DD. */
export function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
export function nowHM() {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}
export function nowStamp() {
  const d = new Date();
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(d);
  return `${date} ${time}`;
}
export function addDays(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}
export function firstOfMonth(iso = today()) {
  return iso.slice(0, 8) + "01";
}
export function firstOfYear(iso = today()) {
  return iso.slice(0, 4) + "-01-01";
}
/** dd/mm/yyyy */
export function dmy(iso: string | null | undefined) {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return d ? `${d}/${m}/${y}` : String(iso);
}
/** dd-mm-yyyy as printed on documents */
export function dmyDash(iso: string | null | undefined) {
  return dmy(iso).replaceAll("/", "-");
}
export function prettyDate(iso: string) {
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/* ---------- Expiry: stored YYYY-MM (or YYYY-MM-DD); usable to the last day of its month ---------- */

export function parseExpiry(text: string): string | null {
  const s = text.trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
  let y: number, mo: number;
  if (m) { y = +m[1]; mo = +m[2]; }
  else if ((m = s.match(/^(\d{1,2})[/-](\d{4})$/))) { mo = +m[1]; y = +m[2]; }
  else if ((m = s.match(/^\d{1,2}[/-](\d{1,2})[/-](\d{4})$/))) { mo = +m[1]; y = +m[2]; }
  else return null;
  if (mo < 1 || mo > 12 || y < 2000 || y > 2100) return null;
  return `${y}-${String(mo).padStart(2, "0")}`;
}
export function expiryText(exp: string) {
  if (!exp) return "";
  const [y, m] = exp.split("-");
  return `${m}/${y}`;
}
export function expiryLastDay(exp: string) {
  const [y, m] = exp.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 0));
  return d.toISOString().slice(0, 10);
}
export function isUsable(exp: string, on = today()) {
  return !exp || expiryLastDay(exp) >= on;
}

/* ---------- Packs and pieces ---------- */

export const pcsPer = (pw: string, packSize: number) => (pw === "P" ? 1 : packSize > 0 ? packSize : 1);

/** 1955 pieces of a 20-pack -> "97 W 15 P" */
export function wp(pieces: number, packSize: number) {
  const k = packSize > 0 ? packSize : 1;
  if (k <= 1) return num(pieces);
  const neg = pieces < 0;
  const a = Math.abs(pieces);
  const w = Math.floor(a / k + 1e-9);
  const p = round4(a - w * k);
  const parts = [];
  if (w) parts.push(`${num(w)} W`);
  if (p) parts.push(`${num(p)} P`);
  return (neg ? "-" : "") + (parts.join(" ") || "0 W");
}

/* ---------- Line maths shared by every sales and purchase document ---------- */

export type LineMath = { base: number; disc: number; net: number; vat: number; total: number };
export function lineMath(price: number, qty: number, discPct: number, vatPct: number): LineMath {
  const base = price * qty;
  const disc = (base * discPct) / 100;
  const net = base - disc;
  const vat = (net * vatPct) / 100;
  return { base, disc, net, vat, total: net + vat };
}
export function docTotals(lines: { price: number; qty: number; discPct: number; vatPct: number }[]) {
  const t = { base: 0, disc: 0, net: 0, vat: 0, total: 0 };
  for (const l of lines) {
    const m = lineMath(l.price, l.qty, l.discPct, l.vatPct);
    t.base += m.base; t.disc += m.disc; t.net += m.net; t.vat += m.vat; t.total += m.total;
  }
  return { base: round2(t.base), disc: round2(t.disc), net: round2(t.net), vat: round2(t.vat), total: round2(t.total) };
}
export const vatRateFor = (taxCode: string) => (/16/.test(taxCode) ? 16 : 0);
export const termDays = (payTerm: string) => {
  const m = String(payTerm || "").match(/(\d+)\s*day/i);
  return m ? Number(m[1]) : 0;
};
export function paymentTermText(payTerm: string) {
  const n = termDays(payTerm);
  return n > 0 ? `Payment within ${n} days from the date of invoice.` : "Payment due on delivery.";
}

export const PAY_TERMS = ["Cash on Delivery", "14 days", "30 days", "60 days", "120 days"];
export const CUSTOMER_CATEGORIES = ["RETAIL CUSTOMERS", "WHOLESALE CUSTOMERS", "GOVERNMENT"];
export const SUPPLIER_CATEGORIES = ["Trade Creditors", "Other Creditors", "Cash Supplier"];
export const CURRENCIES = ["Kshs", "USD", "EUR", "GBP"];
export const TAX_CODES = ["VAT 0 %", "VAT 16 %", "Exempt"];
export const SUBGROUPS = ["Pharmaceutical", "Non-pharm"];
export const COUNTIES = [
  "Baringo", "Bomet", "Bungoma", "Busia", "Elgeyo-Marakwet", "Embu", "Garissa", "Homa Bay", "Isiolo", "Kajiado",
  "Kakamega", "Kericho", "Kiambu", "Kilifi", "Kirinyaga", "Kisii", "Kisumu", "Kitui", "Kwale", "Laikipia", "Lamu",
  "Machakos", "Makueni", "Mandera", "Marsabit", "Meru", "Migori", "Mombasa", "Murang'a", "Nairobi", "Nakuru",
  "Nandi", "Narok", "Nyamira", "Nyandarua", "Nyeri", "Samburu", "Siaya", "Taita-Taveta", "Tana River",
  "Tharaka-Nithi", "Trans Nzoia", "Turkana", "Uasin Gishu", "Vihiga", "Wajir", "West Pokot",
];
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
