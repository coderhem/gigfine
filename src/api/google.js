import axios from "axios";
import { API_BASE_URL } from "./config.js";

// "Continue with Google" on the website (2026-12-07). Google Identity Services gives an ID token
// (the `credential`); the backend checks it with Google (aud = this web client id) and logs in, or
// creates a passenger account for a new email. Same endpoint and client id as the app.
// Google Cloud Console → this OAuth client → Authorized JavaScript origins must list every site
// that shows the button (https://gigfine.com, https://www.gigfine.com, https://rent.gigfine.com,
// https://admin.gigfine.com, http://localhost:3000).
export const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  "1007500736227-ifobtmncggcqhukm7mn6g7l0o4p8uk4s.apps.googleusercontent.com";

// { token, refreshToken, expiresIn, user, needsPhone }. Not saved here: a new account must add its
// phone number first (needsPhone), and the admin panel keeps admins only.
export async function googleAuth(idToken) {
  const res = await axios.post(`${API_BASE_URL}/api/v1/auth/google`, { idToken });
  return res.data;
}

// After Google: phone number + rider or passenger, once. Returns the updated user.
export async function completeGoogleProfile(token, { mobile, rider, vehicleNumber, licenseNumber }) {
  const res = await axios.put(
    `${API_BASE_URL}/api/v1/users/me/complete-profile`,
    { mobile, rider, vehicleNumber: rider ? vehicleNumber : null, licenseNumber: rider ? licenseNumber : null },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return res.data;
}

// Ends a session that will not be used (profile step cancelled, not an admin, ...)
export function dropSession(data) {
  if (data?.refreshToken) {
    axios.post(`${API_BASE_URL}/api/v1/auth/logout`, { refreshToken: data.refreshToken }).catch(() => {});
  }
}
