import api from "./axios.js";
import { API_BASE_URL, authHeader } from "./config.js";

// Garage vehicle rental (User-Service /api/v1/vehicle-rentals, KG "vehicle rentals"; same as the
// app's rentals/rental_api.dart; whole flow: gigfine-app docs/features/vehicle-rental.md).
// Price list (public), rentals with customer + guarantor + document photos, the due board.
// Money: rupees in the API.

const BASE = `${API_BASE_URL}/api/v1/vehicle-rentals`;
const opts = () => ({ headers: authHeader() });

export const RENTAL_VEHICLE_LABEL = { BIKE: "Bike", SCOOTER: "Scooter", CAR: "Car", OTHER: "Other" };
export const RATE_UNITS = ["HOUR", "DAY", "WEEK", "MONTH"];
export const RATE_UNIT_LABEL = { HOUR: "Hour", DAY: "Day", WEEK: "Week", MONTH: "Month" };
export const RATE_UNIT_PLURAL = { HOUR: "hours", DAY: "days", WEEK: "weeks", MONTH: "months" };

// Board colour (backend RentalUrgency): late red, today amber, tomorrow yellow, later green
export const URGENCIES = ["OVERDUE", "TODAY", "TOMORROW", "LATER"];
export const URGENCY_LABEL = {
  OVERDUE: "Late",
  TODAY: "Due today",
  TOMORROW: "Due tomorrow",
  LATER: "Later",
  RETURNED: "Returned",
  CANCELLED: "Cancelled",
};
export const URGENCY_COLOR = {
  OVERDUE: "#D32F2F",
  TODAY: "#EF6C00",
  TOMORROW: "#F9A825",
  LATER: "#2E7D32",
  RETURNED: "#546E7A",
  CANCELLED: "#9E9E9E",
};

export const DOC_KINDS = ["CUSTOMER_LICENSE", "CUSTOMER_ID", "CUSTOMER_PHOTO", "GUARANTOR_ID", "GUARANTOR_PHOTO", "VEHICLE", "RETURN", "OTHER"];
export const DOC_KIND_LABEL = {
  CUSTOMER_LICENSE: "Licence",
  CUSTOMER_ID: "Citizenship / ID",
  CUSTOMER_PHOTO: "Customer photo",
  GUARANTOR_ID: "Guarantor document",
  GUARANTOR_PHOTO: "Guarantor photo",
  VEHICLE: "Vehicle (going out)",
  RETURN: "Vehicle (came back)",
  OTHER: "Other",
};

export const PAY_METHODS = ["CASH", "BANK", "ESEWA", "KHALTI", "FONEPAY", "OTHER"];
export const PAY_METHOD_LABEL = { CASH: "Cash", BANK: "Bank", ESEWA: "eSewa", KHALTI: "Khalti", FONEPAY: "Fonepay", OTHER: "Other" };

// "45 min", "5 h", "3 days"
// "2022" → 2022 when it is a sensible model year (1950 to next year), else null
export function modelYearOf(text) {
  const y = Number(String(text ?? "").trim());
  if (!String(text ?? "").trim() || !Number.isInteger(y) || y < 1950 || y > new Date().getFullYear() + 1) return null;
  return y;
}
export const YEAR_ERROR = () => `Model year must be 1950 to ${new Date().getFullYear() + 1}.`;

export function lateText(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  return h < 48 ? `${h} h` : `${Math.floor(h / 24)} days`;
}

// "Today 5:00 PM", "Tomorrow 10:00 AM", "25 Dec, 5:00 PM"
export function dueText(iso) {
  if (!iso) return "-";
  const t = new Date(iso);
  const now = new Date();
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(t) - day(now)) / 86400000);
  const clock = t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  if (diff === 0) return `Today ${clock}`;
  if (diff === 1) return `Tomorrow ${clock}`;
  if (diff === -1) return `Yesterday ${clock}`;
  return `${t.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}, ${clock}`;
}

export function whenText(r) {
  switch (r.urgency) {
    case "OVERDUE":
      return `Late ${lateText(r.lateMinutes)} · was due ${dueText(r.dueAt)}`;
    case "RETURNED":
      return `Returned ${dueText(r.returnedAt)}${r.lateMinutes > 60 ? ` · ${lateText(r.lateMinutes)} late` : ""}`;
    case "CANCELLED":
      return "Cancelled";
    default:
      return `Back ${dueText(r.dueAt)}`;
  }
}

// Return time after n units from a start Date
export function addUnits(start, unit, n) {
  const d = new Date(start);
  if (unit === "HOUR") d.setHours(d.getHours() + n);
  else if (unit === "WEEK") d.setDate(d.getDate() + 7 * n);
  else if (unit === "MONTH") d.setMonth(d.getMonth() + n);
  else d.setDate(d.getDate() + n);
  return d;
}

// Date -> "2026-12-18T17:30" (datetime-local) and back to the API's LocalDateTime
export const toLocalInput = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
export const apiDateTime = (local) => (local ? (local.length === 16 ? `${local}:00` : local) : null);

export const mediaUrl = (file) => `${BASE}/media/${file}`;

// ---------- public ----------
export const getPublicListings = async (params) => (await api.get(`${BASE}/public/listings`, { params })).data;
export const getPublicGarage = async (businessId) => (await api.get(`${BASE}/public/garages/${businessId}`)).data;

// ---------- price list ----------
export const getMyListings = async () => (await api.get(`${BASE}/listings`, opts())).data;
export const saveListing = async (id, body) =>
  (id ? await api.put(`${BASE}/listings/${id}`, body, opts()) : await api.post(`${BASE}/listings`, body, opts())).data;
export const deleteListing = async (id) => api.delete(`${BASE}/listings/${id}`, opts());

// ---------- rentals ----------
export const lookupRentalCustomer = async (phone) => (await api.get(`${BASE}/customer-lookup`, { ...opts(), params: { phone } })).data;
export const createRental = async (body) => (await api.post(BASE, body, opts())).data;
export const editRental = async (id, body) => (await api.put(`${BASE}/${id}`, body, opts())).data;
// filter: OUT | OVERDUE | TODAY | TOMORROW | LATER | RETURNED | CANCELLED | ALL; sort: DUE | NEWEST | NAME
export const getGarageRentals = async (filter, q, sort) =>
  (await api.get(`${BASE}/garage`, { ...opts(), params: { filter: filter || undefined, q: q || undefined, sort: sort || undefined } })).data;
export const getRental = async (id) => (await api.get(`${BASE}/${id}`, opts())).data;
export const extendRental = async (id, dueLocal, extraAmount, note) =>
  (await api.put(`${BASE}/${id}/extend`, { dueAt: apiDateTime(dueLocal), extraAmount: extraAmount || null, note: note || null }, opts())).data;
export const addRentalPayment = async (id, amount, method, note) =>
  (await api.post(`${BASE}/${id}/payments`, { amount, method, note: note || null }, opts())).data;
export const returnRental = async (id, body) => (await api.put(`${BASE}/${id}/return`, body, opts())).data;
export const setDepositReturned = async (id, returned) => (await api.put(`${BASE}/${id}/deposit?returned=${returned}`, null, opts())).data;
export const cancelRental = async (id, note) => (await api.put(`${BASE}/${id}/cancel`, { note: note || null }, opts())).data;
export async function addRentalDoc(id, kind, file) {
  const form = new FormData();
  form.append("file", file);
  return (await api.post(`${BASE}/${id}/docs?kind=${kind}`, form, opts())).data;
}
export const deleteRentalDoc = async (id, docId) => (await api.delete(`${BASE}/${id}/docs/${docId}`, opts())).data;

// A private document photo: fetched with the token, shown as a blob URL
export async function docBlobUrl(file) {
  const res = await fetch(mediaUrl(file), { headers: authHeader() });
  if (!res.ok) throw new Error("Photo not available");
  return URL.createObjectURL(await res.blob());
}
