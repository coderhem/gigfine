import api from "./axios.js";
import { API_BASE_URL, authHeader } from "./config.js";
import { saveFile } from "./serviceOrders.js";
import { rupeesOf } from "./serviceBills.js";

// Garage job cards (User-Service /api/v1/garage-jobs, KG "garage jobs"; same as the app's
// garage_job_api.dart). Anyone brings a vehicle to a garage; the garage keeps a job card up to date
// (status, work ticks, notes, photos, ready time, bill). The owner follows it on GigFine.

const BASE = `${API_BASE_URL}/api/v1/garage-jobs`;
const opts = () => ({ headers: authHeader() });

export const JOB_STATUSES = ["RECEIVED", "INSPECTING", "IN_PROGRESS", "WAITING_PARTS", "READY", "DELIVERED", "CANCELLED"];

export const JOB_STATUS_LABEL = {
  RECEIVED: "Received",
  INSPECTING: "Inspecting",
  IN_PROGRESS: "In progress",
  WAITING_PARTS: "Waiting for parts",
  READY: "Ready",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

// Tailwind badge classes
export const JOB_STATUS_BADGE = {
  RECEIVED: "bg-slate-100 text-slate-700",
  INSPECTING: "bg-indigo-100 text-indigo-800",
  IN_PROGRESS: "bg-blue-100 text-blue-800",
  WAITING_PARTS: "bg-amber-100 text-amber-800",
  READY: "bg-green-100 text-green-800",
  DELIVERED: "bg-teal-100 text-teal-800",
  CANCELLED: "bg-red-100 text-red-700",
};

// Accent bar / progress colour
export const JOB_STATUS_COLOR = {
  RECEIVED: "#475569",
  INSPECTING: "#4F46E5",
  IN_PROGRESS: "#0C589C",
  WAITING_PARTS: "#C2410C",
  READY: "#008000",
  DELIVERED: "#0F766E",
  CANCELLED: "#B91C1C",
};

export const VEHICLE_LABEL = { BIKE: "Bike", SCOOTER: "Scooter", CAR: "Car", OTHER: "Other" };
export const POWERTRAIN_LABEL = { ENGINE: "Engine", EV: "EV" };

export const isOpenJob = (s) => s !== "DELIVERED" && s !== "CANCELLED";

// "Honda Shine · BA 12 PA 3456"
export function vehicleLine(job) {
  const name = [job.brand, job.model].filter(Boolean).join(" ") || VEHICLE_LABEL[job.vehicleType] || "Vehicle";
  return [name, job.plateNo].filter(Boolean).join(" · ");
}

// "2026-12-13T17:00:00" for the backend (LocalDateTime) from a datetime-local input value
export const apiDateTime = (local) => (local ? (local.length === 16 ? `${local}:00` : local) : null);

// "YYYY-MM-DD" in local time
export const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const mediaUrl = (file) => `${BASE}/media/${file}`;

// ---------- garage ----------

export const lookupCustomer = async (phone) => (await api.get(`${BASE}/customer-lookup`, { ...opts(), params: { phone } })).data;
export const createJob = async (body) => (await api.post(BASE, body, opts())).data;
export const editJob = async (id, body) => (await api.put(`${BASE}/${id}`, body, opts())).data;
export const getGarageJobs = async (filter, q) =>
  (await api.get(`${BASE}/garage`, { ...opts(), params: { filter: filter || undefined, q: q || undefined } })).data;
export const setJobStatus = async (id, status, note) => (await api.put(`${BASE}/${id}/status`, { status, note: note || null }, opts())).data;
export const addJobNote = async (id, text) => (await api.post(`${BASE}/${id}/notes`, { text }, opts())).data;
export async function addJobPhoto(id, file, caption) {
  const form = new FormData();
  form.append("file", file);
  const q = caption?.trim() ? `?caption=${encodeURIComponent(caption.trim())}` : "";
  return (await api.post(`${BASE}/${id}/photos${q}`, form, opts())).data;
}
export const setJobPromise = async (id, local) => (await api.put(`${BASE}/${id}/promise`, { promisedAt: apiDateTime(local) }, opts())).data;
export const addJobTask = async (id, task) => (await api.post(`${BASE}/${id}/tasks`, task, opts())).data;
export const updateJobTask = async (id, taskId, task) => (await api.put(`${BASE}/${id}/tasks/${taskId}`, task, opts())).data;
export const deleteJobTask = async (id, taskId) => (await api.delete(`${BASE}/${id}/tasks/${taskId}`, opts())).data;

// lines: [{ partId, name, kind, unit, quantity, unitPrice (paisa) }]; the owner pays every line
export async function saveJobBill(id, { lines, discount = 0, vat = false, note, issue }) {
  const bill = {
    items: lines.map((l) => ({
      partId: l.partId ?? null,
      name: l.name,
      kind: l.kind,
      unit: l.unit,
      quantity: l.quantity,
      unitPrice: l.unitPrice == null ? null : rupeesOf(l.unitPrice),
      payer: "RIDER",
    })),
    discount: rupeesOf(discount),
    vatEnabled: vat,
    note: note?.trim() || null,
    issue,
  };
  return (await api.put(`${BASE}/${id}/bill`, bill, opts())).data;
}
export const deleteJobBill = async (id) => (await api.delete(`${BASE}/${id}/bill`, opts())).data;
export const markJobPaid = async (id, method) => (await api.put(`${BASE}/${id}/bill/paid`, { method }, opts())).data;
export const undoJobPaid = async (id) => (await api.put(`${BASE}/${id}/bill/paid/undo`, null, opts())).data;

// Income menu: from / to = "YYYY-MM-DD" (both included)
export const getIncome = async (from, to) => (await api.get(`${BASE}/income`, { ...opts(), params: { from, to } })).data;
export const downloadIncome = (from, to) =>
  saveFile(`${BASE}/income.csv?from=${from}&to=${to}`, `income-${from}-${to}.csv`, authHeader());

// ---------- owner / anyone ----------

export const getJob = async (id) => (await api.get(`${BASE}/${id}`, opts())).data;
export const getMyJobs = async () => (await api.get(`${BASE}/mine`, opts())).data;
// No login: garage name, job no., vehicle, status
export const getTrackPreview = async (token) => (await api.get(`${BASE}/track/${token}/preview`)).data;
// Signed in: follow the job (owner side) and get it
export const followJob = async (token) => (await api.post(`${BASE}/track/${token}`, null, opts())).data;
export const rateJob = async (id, garageStars, comment, mechanicStars) =>
  (await api.post(`${BASE}/${id}/rating`, { garageStars, comment: comment || null, mechanicStars: mechanicStars || null }, opts())).data;

// A private photo: fetched with the token, shown as a blob URL
export async function photoBlobUrl(file) {
  const res = await fetch(mediaUrl(file), { headers: authHeader() });
  if (!res.ok) throw new Error("Photo not available");
  return URL.createObjectURL(await res.blob());
}
