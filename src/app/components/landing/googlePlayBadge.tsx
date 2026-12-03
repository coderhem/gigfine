"use client";
import type { MouseEvent, ReactNode } from "react";
import { useSyncExternalStore } from "react";
import toast from "react-hot-toast";

type Platform = "server" | "android" | "ios" | "webview" | "other";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // Android WebView (our own app opens the website in one): "; wv)" in the user agent
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return "webview";
  if (/Android/i.test(ua)) return "android";
  // iPadOS 13+ reports itself as a Mac, so check for touch too
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "other";
}

const noSubscribe = () => () => {};

// Android: intent:// opens the Play Store app straight away, falling back to the https page
// when the Play Store is missing. https://play.google.com/store/apps/details?id=PKG → intent URL.
function playIntentUrl(href: string): string | null {
  const id = new URL(href).searchParams.get("id");
  if (!id) return null;
  return (
    `intent://details?id=${id}#Intent;scheme=market;package=com.android.vending;` +
    `S.browser_fallback_url=${encodeURIComponent(href)};end`
  );
}

// "GET IT ON Google Play" badge. href stays the normal https link (crawlers, laptops, no-JS).
// On click: Android → Play Store app via intent://, iPhone → "coming soon" toast (no iOS app yet).
// Hidden inside an Android WebView (the GigFine app itself), where the user already has the app.
// size "sm" is for tight spots (rent heading). caption (text beside / above it) is hidden with it.
export default function GooglePlayBadge({
  href,
  label = "Download the GIGFINE app on Google Play",
  size = "md",
  className = "",
  caption,
  wrapperClassName,
}: {
  href: string;
  label?: string;
  size?: "sm" | "md";
  className?: string;
  caption?: ReactNode;
  wrapperClassName?: string;
}) {
  const platform = useSyncExternalStore<Platform>(noSubscribe, detectPlatform, () => "server");
  if (platform === "webview") return null;

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (platform === "ios") {
      e.preventDefault();
      toast("iPhone app coming soon — Android only for now.", { icon: "📱" });
      return;
    }
    if (platform === "android") {
      const intent = playIntentUrl(href);
      if (intent) {
        e.preventDefault();
        window.location.href = intent;
      }
    }
  };

  const sm = size === "sm";
  const badge = (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg bg-black text-white border border-white/25 hover:bg-black/85 transition-colors no-underline ${
        sm ? "px-2.5 py-1" : "px-3.5 py-1.5"
      } ${className}`}
    >
      <svg viewBox="0 0 512 512" aria-hidden className={sm ? "size-5" : "size-7"}>
        <path fill="#00d7fe" d="M48 32c-7 6-11 16-11 29v390c0 13 4 23 11 29l2 2 219-219v-5L50 30z" />
        <path fill="#ffce00" d="M342 336l-73-73v-5l73-73 2 1 86 49c25 14 25 37 0 51l-86 49z" />
        <path fill="#ff3a44" d="M344 335l-75-75L48 480c8 9 22 10 37 1l259-146" />
        <path fill="#00f076" d="M344 185L85 38c-15-9-29-8-37 1l221 221z" />
      </svg>
      <span className="flex flex-col leading-none text-left">
        <span className={`uppercase tracking-wide ${sm ? "text-[8px]" : "text-[10px]"}`}>Get it on</span>
        <span className={`font-semibold ${sm ? "text-sm" : "text-lg"}`}>Google Play</span>
      </span>
    </a>
  );
  if (!caption) return badge;
  return (
    <div className={wrapperClassName}>
      {caption}
      {badge}
    </div>
  );
}
