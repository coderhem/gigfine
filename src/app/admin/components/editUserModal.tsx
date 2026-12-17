"use client";

import { adminUpdateUser } from "@/api/admin";
import { apiErrorMessage } from "@/api/config";
import { useState } from "react";
import toast from "react-hot-toast";

// Admin: change a user's name / email / phone directly (2026-12-17). No OTP or mail; the admin token
// is enough. Only changed fields are sent. Changing the email may log the user out on old app versions.

export type EditableUser = { userId: number; name?: string | null; email?: string | null; mobile?: string | null };

export default function EditUserModal({
  user,
  onClose,
  onSaved,
}: {
  user: EditableUser;
  onClose: () => void;
  onSaved: (updated: EditableUser) => void;
}) {
  const [name, setName] = useState(user.name ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [mobile, setMobile] = useState(user.mobile ?? "");
  const [saving, setSaving] = useState(false);

  const changes: Record<string, string> = {};
  if (name.trim() !== (user.name ?? "")) changes.name = name;
  if (email.trim().toLowerCase() !== (user.email ?? "").toLowerCase()) changes.email = email;
  if (mobile.trim() !== (user.mobile ?? "")) changes.mobile = mobile;
  const changed = Object.keys(changes).length > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changed) return onClose();
    if (!name.trim() || !email.trim()) {
      toast.error("Name and email are required");
      return;
    }
    setSaving(true);
    try {
      const updated = await adminUpdateUser(user.userId, changes);
      toast.success("User updated");
      onSaved(updated);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the user"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1000] bg-black/50 backdrop-blur-sm flex justify-center items-start overflow-y-auto p-2 sm:p-6" onClick={onClose}>
      <form className="bg-white rounded-xl shadow w-full max-w-md p-5 my-10" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h3 className="text-lg font-semibold text-secondary mb-1">Edit user #{user.userId}</h3>
        <p className="text-xs text-gray-500 mb-4">Saved at once, without any code or email to the user.</p>
        <label className="block text-sm mb-3">
          Full name
          <input className="form-control w-full mt-1" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-sm mb-3">
          Phone
          <input className="form-control w-full mt-1" value={mobile} inputMode="tel" placeholder="98XXXXXXXX"
            onChange={(e) => setMobile(e.target.value)} />
        </label>
        <label className="block text-sm mb-1">
          Email
          <input className="form-control w-full mt-1" type="email" value={email} maxLength={150}
            onChange={(e) => setEmail(e.target.value)} />
        </label>
        {"email" in changes && (
          <p className="text-xs text-amber-700 mb-1">The user logs in with the new email from now on.</p>
        )}
        <div className="flex justify-end gap-2 mt-5">
          <button type="button" className="px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 cursor-pointer" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary py-2 px-5 text-sm" disabled={saving || !changed}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
