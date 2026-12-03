import api from "./axios.js";
import { API_BASE_URL, authHeader } from "./config.js";

// Service orders (User-Service /api/v1/service-orders): a ride-sharing business (Yango…) sends
// riders to its partner garages for a service (e.g. free servicing). A garage first accepts the
// order; then it ticks riders approved / completed / rejected with a note. No expiry, no payment.

const BASE = `${API_BASE_URL}/api/v1/service-orders`;
const opts = () => ({ headers: authHeader() });

export const ORDER_STATUS_LABEL = {
  PENDING: "Waiting for garage",
  OPEN: "Open",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const RIDER_STATUS_LABEL = {
  PENDING: "Pending",
  APPROVED: "Approved",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
};

export const GARAGE_STATUS_LABEL = { INVITED: "Asked", ACCEPTED: "Accepted", DECLINED: "Declined" };

export const VEHICLE_TYPE_LABEL = { BIKE: "Bike", SCOOTER: "Scooter", CAR: "Car", OTHER: "Other" };

// Tailwind badge classes
export const ORDER_STATUS_BADGE = {
  PENDING: "bg-amber-100 text-amber-800",
  OPEN: "bg-blue-100 text-blue-800",
  COMPLETED: "bg-green-100 text-green-800",
  CANCELLED: "bg-gray-100 text-gray-600",
};

export const RIDER_STATUS_BADGE = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-blue-100 text-blue-800",
  COMPLETED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-700",
  CANCELLED: "bg-gray-100 text-gray-600",
};

export const GARAGE_STATUS_BADGE = {
  INVITED: "bg-amber-100 text-amber-800",
  ACCEPTED: "bg-green-100 text-green-800",
  DECLINED: "bg-red-100 text-red-700",
};

// 98XXXXXXXX: same rule as the backend (+977, spaces, dashes dropped). null = not valid.
export function normalizePhone(input) {
  let digits = String(input ?? "").replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("977")) digits = digits.slice(3);
  return /^9\d{9}$/.test(digits) ? digits : null;
}

// "Gopal Thapa, 9811111111, BA 2 PA 1234" per line (tab / comma / semicolon) → riders + bad lines
export function parseRiderList(text) {
  const riders = [];
  const bad = [];
  for (const raw of String(text ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\t|,|;/).map((p) => p.trim()).filter(Boolean);
    const phoneIndex = parts.findIndex((p) => normalizePhone(p));
    const name = parts.find((p, i) => i !== phoneIndex && /[A-Za-zऀ-ॿ]/.test(p) && !/\d/.test(p));
    if (phoneIndex < 0 || !name) {
      bad.push(line);
      continue;
    }
    const vehicle = parts.find((p, i) => i !== phoneIndex && p !== name);
    riders.push({
      riderName: name,
      riderPhone: normalizePhone(parts[phoneIndex]),
      vehicleNo: vehicle ? vehicle.toUpperCase() : null,
      vehicleType: null,
    });
  }
  return { riders, bad };
}

// counts → "7 done · 3 left"
export function countsSummary(c = {}) {
  const left = (c.pending ?? 0) + (c.approved ?? 0);
  return [
    `${c.completed ?? 0} done`,
    left > 0 && `${left} left`,
    c.rejected > 0 && `${c.rejected} rejected`,
    c.cancelled > 0 && `${c.cancelled} cancelled`,
  ]
    .filter(Boolean)
    .join(" · ");
}

// ---------- ride-sharing business ----------

export const searchRiders = async (q) => (await api.get(`${BASE}/rider-search`, { ...opts(), params: { q } })).data;

export const getMyGarages = async () => (await api.get(`${BASE}/garages`, opts())).data;

export const getMyOrders = async (status) =>
  (await api.get(`${BASE}/mine`, { ...opts(), params: status ? { status } : {} })).data;

// { title, description?, garageBusinessIds, riders, draftId? }
export const createOrder = async (data) => (await api.post(BASE, data, opts())).data;

// { title, description?, garageBusinessIds }
export const editOrder = async (id, data) => (await api.put(`${BASE}/${id}`, data, opts())).data;

export const addRiders = async (id, riders) => (await api.post(`${BASE}/${id}/riders`, { riders }, opts())).data;

export const removeRider = async (id, riderId) => (await api.delete(`${BASE}/${id}/riders/${riderId}`, opts())).data;

export const cancelOrder = async (id) => (await api.put(`${BASE}/${id}/cancel`, null, opts())).data;

// Drafts (kept in Redis on the server)
export const getDrafts = async () => (await api.get(`${BASE}/drafts`, opts())).data;

export const getDraft = async (id) => (await api.get(`${BASE}/drafts/${encodeURIComponent(id)}`, opts())).data;

// New when draft.id is empty; returns the saved draft (with its id)
export const saveDraft = async (draft) => {
  const { id, ...body } = draft;
  return id
    ? (await api.put(`${BASE}/drafts/${encodeURIComponent(id)}`, body, opts())).data
    : (await api.post(`${BASE}/drafts`, body, opts())).data;
};

export const deleteDraft = async (id) => {
  await api.delete(`${BASE}/drafts/${encodeURIComponent(id)}`, opts());
};

// ---------- garage ----------

export const getGarageOrders = async (status) =>
  (await api.get(`${BASE}/garage`, { ...opts(), params: status ? { status } : {} })).data;

export const acceptOrder = async (id) => (await api.put(`${BASE}/${id}/garage/accept`, null, opts())).data;

export const declineOrder = async (id, note) => (await api.put(`${BASE}/${id}/garage/decline`, { note }, opts())).data;

// status null = note only; note null keeps it
export const setRiderStatus = async (id, riderIds, status, note) =>
  (await api.put(`${BASE}/${id}/riders/status`, { riderIds, status, note }, opts())).data;

// ---------- shared ----------

export const getOrder = async (id) => (await api.get(`${BASE}/${id}`, opts())).data;

// Downloads a report with the login token and saves it (CSV opens in Excel)
async function saveFile(url, fileName, headers) {
  const res = await api.get(url, { headers, responseType: "blob" });
  const href = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export const downloadOrder = (id, pdf) =>
  saveFile(`${BASE}/${id}/export.${pdf ? "pdf" : "csv"}`, `service-order-${id}.${pdf ? "pdf" : "csv"}`, authHeader());

export const downloadMyOrders = () => saveFile(`${BASE}/mine/export.csv`, "service-orders.csv", authHeader());

// Admin panel (admin token)
export const downloadOrderAdmin = (id, pdf) => {
  const token = localStorage.getItem("adminToken");
  return saveFile(`${BASE}/${id}/export.${pdf ? "pdf" : "csv"}`, `service-order-${id}.${pdf ? "pdf" : "csv"}`,
    token ? { Authorization: `Bearer ${token}` } : {});
};

export const getAllOrdersAdmin = async (status) => {
  const token = localStorage.getItem("adminToken");
  return (
    await api.get(`${BASE}/admin`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      params: status ? { status } : {},
    })
  ).data;
};
