"use client";

import { useEffect, useRef, useState } from "react";
import { GOOGLE_CLIENT_ID } from "@/api/google";

// Google's own "Continue with Google" button (Google Identity Services). Closing Google's window
// without choosing an account calls nothing, so the user sees no error for that.
// One button per page: Google keeps a single callback, the newest button's.

let scriptLoading: Promise<void> | null = null;
let currentHandler: ((credential: string) => void) | null = null;
let initialised = false;

type Gsi = {
  initialize: (options: Record<string, unknown>) => void;
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
};
const gsi = () => (window as unknown as { google?: { accounts?: { id?: Gsi } } }).google?.accounts?.id;

function loadScript(): Promise<void> {
  if (gsi()) return Promise.resolve();
  if (!scriptLoading) {
    scriptLoading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptLoading = null;
        s.remove();
        reject(new Error("Google sign-in could not load"));
      };
      document.head.appendChild(s);
    });
  }
  return scriptLoading;
}

export default function GoogleButton({
  onCredential,
  disabled = false,
}: {
  onCredential: (credential: string) => void;
  disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    currentHandler = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let live = true;
    loadScript()
      .then(() => {
        if (!live || !box.current) return;
        if (!initialised) {
          gsi()!.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (res: { credential?: string }) => {
              if (res.credential) currentHandler?.(res.credential);
            },
            ux_mode: "popup",
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          initialised = true;
        }
        const width = Math.max(200, Math.min(400, box.current.offsetWidth || 320));
        gsi()!.renderButton(box.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "center",
          width,
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);

  if (failed) {
    return <p className="text-sm text-center text-black/60 mb-0">Google sign-in is not available right now.</p>;
  }
  return (
    <div
      ref={box}
      className={`w-full flex justify-center min-h-[44px] ${disabled ? "pointer-events-none opacity-60" : ""}`}
      aria-busy={disabled}
    />
  );
}

// "or" line between the password form and the Google button
export function OrDivider() {
  return (
    <div className="flex items-center gap-3 my-4 text-sm text-black/50">
      <span className="h-px flex-1 bg-black/10" />
      or
      <span className="h-px flex-1 bg-black/10" />
    </div>
  );
}
