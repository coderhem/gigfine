import api from "./axios.js";
import { API_BASE_URL, authHeader } from "./config.js";
import { saveFile } from "./serviceOrders.js";

// Garage bills on service orders (User-Service KG "parts catalogue" + "service bills"; same rules as
// the app's bill_api.dart). The API takes / gives RUPEES; here money is kept in PAISA (integers).

const ORDERS = `${API_BASE_URL}/api/v1/service-orders`;
const PARTS = `${API_BASE_URL}/api/v1/parts`;
const opts = () => ({ headers: authHeader() });

// ---------- money ----------

// "1,250.50" → 125050; null = not a valid amount
export function parsePaisa(text) {
  const t = String(text ?? "").trim().replace(/,/g, "");
  const m = /^(\d{1,8})(?:\.(\d{0,2}))?$/.exec(t);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

export const paisaOf = (rupees) => (rupees == null ? 0 : Math.round(Number(rupees) * 100));

export const rupeesOf = (paisa) => paisa / 100;

// 125050 → "Rs 1,250.50"; 125000 → "Rs 1,250"
export function formatRs(paisa) {
  const p = Math.abs(paisa ?? 0);
  const whole = Math.floor(p / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = p % 100 === 0 ? "" : `.${String(p % 100).padStart(2, "0")}`;
  return `${paisa < 0 ? "-" : ""}Rs ${whole}${frac}`;
}

export const rs = (rupees) => formatRs(paisaOf(rupees));

// "1", "1.5" (max 2 decimals, > 0, ≤ 9999); null = not valid
export function parseQuantity(text) {
  const t = String(text ?? "").trim();
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) return null;
  const q = Number(t);
  return q > 0 ? q : null;
}

// quantity x price, half up to the paisa (same as the backend)
export function lineAmount(quantity, unitPricePaisa) {
  if (unitPricePaisa == null) return 0;
  const hundredths = Math.round(quantity * 100);
  return Math.floor((2 * hundredths * unitPricePaisa + 100) / 200);
}

const half = (a, b) => Math.floor((2 * a + b) / (2 * b));

export const VAT_PERCENT = 13;

// lines: [{ amount (paisa), payer }] → same split as the backend BillMath
export function billTotals(lines, discount = 0, vat = false) {
  let subtotal = 0;
  let riderLines = 0;
  for (const l of lines) {
    subtotal += l.amount;
    if (l.payer === "RIDER") riderLines += l.amount;
  }
  const d = Math.min(Math.max(discount, 0), subtotal);
  const after = subtotal - d;
  const companyBase = subtotal === 0 ? 0 : half(after * (subtotal - riderLines), subtotal);
  const vatTotal = vat ? half(after * VAT_PERCENT, 100) : 0;
  const companyVat = vat ? half(companyBase * VAT_PERCENT, 100) : 0;
  const total = after + vatTotal;
  const company = companyBase + Math.min(companyVat, vatTotal);
  return { subtotal, discount: d, vat: vatTotal, total, company, rider: total - company };
}

// Same as the backend's PartNames.key
export const partKey = (s) =>
  String(s ?? "").toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();

// Best first: name starts with > other name starts with ("mobil" → Engine oil) > word > contains
export function searchParts(parts, query, vehicle, limit = 40) {
  const fits = (p) => !vehicle || !p.vehicleTypes?.length || p.vehicleTypes.includes(vehicle);
  const q = partKey(query);
  const fitting = parts.filter(fits);
  if (!q) return fitting.slice(0, limit);
  const scored = [];
  for (const p of fitting) {
    const name = partKey(p.name);
    const aliases = (p.aliases ?? []).map(partKey);
    let score = null;
    if (name.startsWith(q)) score = 0;
    else if (aliases.some((a) => a.startsWith(q))) score = 1;
    else if (name.split(" ").some((w) => w.startsWith(q))) score = 2;
    else if (name.includes(q)) score = 3;
    else if (aliases.some((a) => a.includes(q))) score = 4;
    if (score != null) scored.push([score, p]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length);
  return scored.slice(0, limit).map((s) => s[1]);
}

export const exactPart = (parts, text) => {
  const k = partKey(text);
  return k ? parts.find((p) => partKey(p.name) === k || (p.aliases ?? []).some((a) => partKey(a) === k)) ?? null : null;
};

// ---------- labels ----------

export const BILL_STATUS_LABEL = { DRAFT: "Draft", ISSUED: "Sent", DISPUTED: "Disputed", ACCEPTED: "Accepted" };

export const BILL_STATUS_BADGE = {
  DRAFT: "bg-amber-100 text-amber-800",
  ISSUED: "bg-blue-100 text-blue-800",
  DISPUTED: "bg-red-100 text-red-700",
  ACCEPTED: "bg-green-100 text-green-800",
};

export const PAYMENT_METHODS = ["CASH", "BANK", "ESEWA", "KHALTI", "FONEPAY", "OTHER"];

export const PAYMENT_METHOD_LABEL = {
  CASH: "Cash",
  BANK: "Bank",
  ESEWA: "eSewa",
  KHALTI: "Khalti",
  FONEPAY: "Fonepay",
  OTHER: "Other",
};

// ---------- catalogue ----------

let catalogueCache = null;

// Whole catalogue + this garage's own items, kept 30 minutes so search works without waiting
export async function getCatalogue(refresh = false) {
  if (!refresh && catalogueCache && Date.now() - catalogueCache.at < 30 * 60 * 1000) return catalogueCache.data;
  const data = (await api.get(PARTS, opts())).data;
  catalogueCache = { data, at: Date.now() };
  return data;
}

// A missing item: returns the existing one (existing: true) or a new item only this garage sees
export async function addPart({ name, vehicle, kind = "PART", unit }) {
  const part = (
    await api.post(PARTS, {
      name: name.trim(),
      vehicleTypes: vehicle && vehicle !== "OTHER" ? [vehicle] : null,
      kind,
      unit: unit || null,
    }, opts())
  ).data;
  if (catalogueCache && !catalogueCache.data.parts.some((p) => p.id === part.id)) catalogueCache.data.parts.push(part);
  return part;
}

// ---------- bills ----------

// Garage: its own (drafts too); company: every sent bill; → { orderId, bills, summary }
export const getOrderBills = async (orderId) => (await api.get(`${ORDERS}/${orderId}/bills`, opts())).data;

export const getBill = async (orderId, riderId) =>
  (await api.get(`${ORDERS}/${orderId}/riders/${riderId}/bill`, opts())).data;

// lines: [{ partId, name, kind, unit, quantity, unitPrice (paisa), payer }]
export async function saveBill(orderId, riderIds, { lines, discount = 0, vat = false, note, issue }) {
  const bill = {
    items: lines.map((l) => ({
      partId: l.partId ?? null,
      name: l.name,
      kind: l.kind,
      unit: l.unit,
      quantity: l.quantity,
      unitPrice: l.unitPrice == null ? null : rupeesOf(l.unitPrice),
      payer: l.payer,
    })),
    discount: rupeesOf(discount),
    vatEnabled: vat,
    note: note?.trim() || null,
    issue,
  };
  if (riderIds.length === 1) {
    return (await api.put(`${ORDERS}/${orderId}/riders/${riderIds[0]}/bill`, bill, opts())).data;
  }
  return (await api.put(`${ORDERS}/${orderId}/bills`, { riderIds, bill }, opts())).data;
}

export const deleteBillDraft = async (orderId, riderId) => {
  await api.delete(`${ORDERS}/${orderId}/riders/${riderId}/bill`, opts());
};

export const acceptBills = async (orderId, riderIds) =>
  (await api.put(`${ORDERS}/${orderId}/bills/accept`, { riderIds }, opts())).data;

export const disputeBill = async (orderId, riderId, note) =>
  (await api.put(`${ORDERS}/${orderId}/riders/${riderId}/bill/dispute`, { note }, opts())).data;

// Company: its share of accepted bills paid to the garage. paidOn "YYYY-MM-DD" (null = today)
export const markBillsPaid = async (orderId, riderIds, method, reference, paidOn) =>
  (await api.put(`${ORDERS}/${orderId}/bills/pay`, { riderIds, method, reference: reference?.trim() || null, paidOn: paidOn || null }, opts())).data;

export const undoBillsPaid = async (orderId, riderIds) =>
  (await api.put(`${ORDERS}/${orderId}/bills/unpay`, { riderIds }, opts())).data;

// Garage: the rider paid their share at the garage
export const markRiderCollected = async (orderId, riderIds, method = "CASH") =>
  (await api.put(`${ORDERS}/${orderId}/bills/collected`, { riderIds, method }, opts())).data;

export const undoRiderCollected = async (orderId, riderIds) =>
  (await api.put(`${ORDERS}/${orderId}/bills/collected/undo`, { riderIds }, opts())).data;

export const downloadBills = (orderId) =>
  saveFile(`${ORDERS}/${orderId}/bills/export.csv`, `service-order-${orderId}-bills.csv`, authHeader());

// Garage / company: sent bills of a month ("2026-12")
export const getStatement = async (month) =>
  (await api.get(`${ORDERS}/statement`, { ...opts(), params: { month } })).data;

export const downloadStatement = (month) =>
  saveFile(`${ORDERS}/statement.csv?month=${encodeURIComponent(month)}`, `bills-statement-${month}.csv`, authHeader());

// "2026-12"
export const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
