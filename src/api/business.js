import axios from "axios";
import api from "./axios.js";
import { API_BASE_URL, authHeader } from "./config.js";
import { saveAuth } from "./authSession.js";
import { IMAGE_EXTENSIONS, IMAGE_MAX_MB } from "./problem.js";

export const BUSINESS_ROLE = "ROLE_BUSINESS";

// Business site (APP_MODE=business). In `next dev` everything runs on one server.
export const BUSINESS_URL =
  process.env.NEXT_PUBLIC_BUSINESS_URL ??
  (process.env.NODE_ENV === "development" ? "" : "https://business.gigfine.com");

// Creates the account and a PENDING business in one request, and logs in
// data: { name, email, mobile, password, registrationNo, panNo, businessLocation, ownerName, ownerPhone,
//         type?, latitude?, longitude? } (type from a select; the pin from the map, both or neither)
export async function registerBusiness(data) {
  const response = await axios.post(`${API_BASE_URL}/api/v1/auth/register-business`, data);
  saveAuth(response.data);
  return response.data; // { token, user }
}

// Token handed over from the main site (/business/login#token=...)
export async function businessLoginWithToken(token) {
  const response = await axios.get(`${API_BASE_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  saveAuth({ token }); // handed over: no refresh token (see authSession.js)
  return response.data; // user
}

export const isBusiness = (user) => !!user?.roles?.includes(BUSINESS_ROLE);

// Business.type in the backend (an enum: only these values are accepted, anything else is a 400).
// Always picked from a <select>, never typed. Optional at sign-up; an admin sets it later.
export const BUSINESS_TYPE_LABEL = {
  RIDE_SHARING: "Ride sharing",
  DELIVERY: "Delivery",
  GARAGE: "Garage / Workshop",
  OTHER: "Other",
};

export const BUSINESS_STATUS_LABEL = {
  PENDING: "Pending",
  APPROVED: "Approved",
};

// Logo / document images: same rules as the backend (jpeg/jpg/png, max 5MB).
// Returns an error message, or null when the file is fine.
export function imageFileError(file) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!IMAGE_EXTENSIONS.includes(ext)) return `Allowed: ${IMAGE_EXTENSIONS.join(", ")}`;
  if (file.size > IMAGE_MAX_MB * 1024 * 1024) return `File must be less than ${IMAGE_MAX_MB}MB`;
  return null;
}

// Reports: the business that a report was forwarded to may move its status
// (same transitions as the admin, see NEXT_STATUSES)
export async function updateBusinessReportStatus(reportId, status) {
  const response = await api.put(
    `${API_BASE_URL}/api/v1/reports/${reportId}/status`,
    { status },
    { headers: authHeader() },
  );
  return response.data; // ReportDto
}

// The logged-in user's business profile, or null if they haven't applied yet
export async function getMyBusiness(userId) {
  try {
    const response = await api.get(`${API_BASE_URL}/api/v1/businesses/${userId}`, {
      headers: authHeader(),
    });
    return response.data;
  } catch (error) {
    if (error.response?.status === 404) return null;
    throw error;
  }
}

// { businessName, registrationNo, panNo, businessLocation, ownerName, ownerPhone } — starts PENDING
export async function createBusiness(userId, data) {
  const response = await api.post(`${API_BASE_URL}/api/v1/businesses/${userId}`, data, {
    headers: authHeader(),
  });
  return response.data;
}

// Only allowed while the business is still PENDING
export async function updateBusiness(userId, data) {
  const response = await api.put(`${API_BASE_URL}/api/v1/businesses/${userId}`, data, {
    headers: authHeader(),
  });
  return response.data;
}

// type: "rc" = registration certificate, "pc" = PAN card (jpeg/jpg/png, max 5MB)
export async function uploadBusinessDocument(userId, type, file) {
  const formData = new FormData();
  formData.append("file", file);
  const response = await api.post(
    `${API_BASE_URL}/api/v1/businesses/${userId}/document/${type}`,
    formData,
    { headers: authHeader() },
  );
  return response.data;
}

// "New" highlight (kept in Redis): this business opened the report
export async function markReportSeen(reportId) {
  await api.put(`${API_BASE_URL}/api/v1/reports/${reportId}/seen`, null, { headers: authHeader() });
}

export async function markAllReportsSeen() {
  await api.put(`${API_BASE_URL}/api/v1/reports/seen`, null, { headers: authHeader() });
}

// Reports an admin forwarded to the logged-in (approved) business
export async function getBusinessReports(status) {
  const response = await api.get(`${API_BASE_URL}/api/v1/reports/business`, {
    params: status ? { status } : {},
    headers: authHeader(),
  });
  return response.data; // ReportDto[]
}
