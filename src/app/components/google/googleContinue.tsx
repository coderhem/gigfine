"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import toast from "react-hot-toast";
import { completeGoogleProfile, dropSession, googleAuth } from "@/api/google";
import { saveAuth } from "@/api/authSession";
import { apiErrorMessage } from "@/api/config";
import { setUser } from "@/redux/auth/authSlice";
import { goAfterLogin, LoginVariant } from "../forms/afterLogin";
import LoadingSvg from "../loader/loadingSvg";
import GoogleButton, { OrDivider } from "./googleButton";

type GoogleUser = { name?: string; email?: string; [key: string]: unknown };
type GoogleLogin = { token: string; refreshToken?: string; user: GoogleUser; needsPhone?: boolean };

// "Continue with Google" for the user / rental site (login and register pages).
// A new Google account has no phone number yet (needsPhone): it is asked here, with rider or
// passenger, before the login is saved — like the app.
export default function GoogleContinue({
  variant = "user",
  defaultRider = false,
}: {
  variant?: LoginVariant;
  defaultRider?: boolean;
}) {
  const router = useRouter();
  const dispatch = useDispatch();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<GoogleLogin | null>(null);

  const finish = useCallback(
    (data: GoogleLogin) => {
      saveAuth(data);
      dispatch(setUser(data.user));
      goAfterLogin(data.user, variant, router, dispatch);
    },
    [dispatch, router, variant],
  );

  const onCredential = useCallback(
    async (credential: string) => {
      setBusy(true);
      try {
        const data: GoogleLogin = await googleAuth(credential);
        if (data.needsPhone) setPending(data);
        else finish(data);
      } catch (err) {
        toast.error(apiErrorMessage(err, "Google sign-in failed"));
      } finally {
        setBusy(false);
      }
    },
    [finish],
  );

  return (
    <>
      <OrDivider />
      <GoogleButton onCredential={onCredential} disabled={busy} />
      {busy && (
        <p className="text-sm text-center mt-2 flex gap-2 justify-center items-center">
          Signing in <LoadingSvg />
        </p>
      )}
      {pending && (
        <CompleteProfile
          pending={pending}
          defaultRider={defaultRider}
          onDone={(user) => {
            setPending(null);
            if (pending) finish({ ...pending, user, needsPhone: false });
          }}
          onCancel={() => {
            dropSession(pending);
            setPending(null);
          }}
        />
      )}
    </>
  );
}

function CompleteProfile({
  pending,
  defaultRider,
  onDone,
  onCancel,
}: {
  pending: GoogleLogin;
  defaultRider: boolean;
  onDone: (user: GoogleUser) => void;
  onCancel: () => void;
}) {
  const [mobile, setMobile] = useState("");
  const [rider, setRider] = useState(defaultRider);
  const [vehicleNumber, setVehicle] = useState("");
  const [licenseNumber, setLicense] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const digits = mobile.replace(/\D/g, "").replace(/^977(?=\d{10}$)/, "");
    if (!/^9\d{9}$/.test(digits)) return setError("Enter a valid mobile number, e.g. 98XXXXXXXX");
    if (rider && (!vehicleNumber.trim() || !licenseNumber.trim())) {
      return setError("Vehicle number and license number are required for a rider");
    }
    setSaving(true);
    try {
      const user = await completeGoogleProfile(pending.token, {
        mobile: digits,
        rider,
        vehicleNumber: vehicleNumber.trim(),
        licenseNumber: licenseNumber.trim(),
      });
      onDone(user);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
      <form onSubmit={save} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <h4 className="normal-case mb-1">One more step</h4>
        <p className="text-sm text-black/60 mb-5">
          Hi {pending.user?.name || pending.user?.email}, add your phone number to finish signing up.
        </p>

        <div className="form-group mb-4">
          <input
            type="tel"
            inputMode="numeric"
            placeholder="Mobile number (98XXXXXXXX)"
            className="form-control"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            autoFocus
          />
        </div>

        <div className="flex gap-3 mb-4" role="radiogroup" aria-label="Join as">
          {[
            { value: false, label: "Passenger" },
            { value: true, label: "Rider / Driver" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={rider === o.value}
              onClick={() => setRider(o.value)}
              className={`flex-1 rounded-full border px-4 py-2 text-sm font-medium ${
                rider === o.value ? "bg-primary border-primary text-white" : "border-primary/40 text-primary"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>

        {rider && (
          <>
            <div className="form-group mb-4">
              <input
                type="text"
                placeholder="Vehicle number"
                className="form-control"
                value={vehicleNumber}
                onChange={(e) => setVehicle(e.target.value)}
                maxLength={30}
              />
            </div>
            <div className="form-group mb-4">
              <input
                type="text"
                placeholder="License number"
                className="form-control"
                value={licenseNumber}
                onChange={(e) => setLicense(e.target.value)}
                maxLength={40}
              />
            </div>
          </>
        )}

        {error && <p className="text-red text-sm mb-3">{error}</p>}

        <button type="submit" className="btn btn-primary w-full flex gap-2 items-center justify-center" disabled={saving}>
          {saving ? (
            <>
              Saving <LoadingSvg />
            </>
          ) : (
            "Continue"
          )}
        </button>
        <button type="button" className="w-full mt-3 rounded-xl bg-gray-100 p-3 text-sm" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </form>
    </div>
  );
}
