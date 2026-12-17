import { ImageResponse } from "next/og";
import { authorName, getSharedPost, plainText, previewPhotoUrl, serviceLabel } from "./postData";

// Link preview of a shared post (Facebook, WhatsApp, Messenger…): the post on a GIGFINE card.
// The built-in font has Latin letters only, so text in Nepali (Devanagari) is not drawn on the card
// (it still shows in the preview's description and on the page).
export const alt = "A post shared on GIGFINE";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const latinOnly = (s: string) => /^[\u0000-ɏ‐-‧€\u{1F300}-\u{1FAFF}\s]*$/u.test(s);

export default async function PostOgImage({ params }: { params: Promise<{ id: string }> }) {
  const post = await getSharedPost((await params).id);
  const raw = plainText(post?.text);
  const text = raw && latinOnly(raw) ? (raw.length > 180 ? `${raw.slice(0, 179)}…` : raw) : null;
  const photo = post ? previewPhotoUrl(post) : null;
  const tags = post ? [post.company, serviceLabel(post)].filter(Boolean) as string[] : [];

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "linear-gradient(135deg, #0c589c 0%, #083d6d 100%)", color: "white", fontFamily: "sans-serif" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "56px 64px" }}>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 800 }}>
            GIG<span style={{ color: "#fd5340" }}>FINE</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 30, opacity: 0.85, marginBottom: 18 }}>
              {post ? `${authorName(post)} shared` : "Shared on GIGFINE"}
            </div>
            <div style={{ display: "flex", fontSize: photo ? 40 : 52, fontWeight: 800, lineHeight: 1.2 }}>
              {text ?? (post?.company ? `A ${post.company} ride problem` : "A ride-sharing problem in Nepal")}
            </div>
          </div>
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            {tags.map((t) => (
              <div key={t} style={{ display: "flex", fontSize: 26, padding: "8px 22px", borderRadius: 999, background: "rgba(255,255,255,0.16)" }}>{t}</div>
            ))}
            <div style={{ display: "flex", fontSize: 24, opacity: 0.75, marginLeft: "auto" }}>gigfine.com</div>
          </div>
        </div>
        {photo && (
          <div style={{ display: "flex", position: "relative", width: 460, height: 630 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" width={460} height={630} style={{ width: 460, height: 630, objectFit: "cover" }} />
            {post?.video && (
              // A video post: a play button on its poster frame
              <div style={{ position: "absolute", left: 170, top: 255, width: 120, height: 120, borderRadius: 60, background: "rgba(0,0,0,0.55)", border: "4px solid white", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <div style={{ width: 0, height: 0, marginLeft: 12, borderTop: "28px solid transparent", borderBottom: "28px solid transparent", borderLeft: "44px solid white" }} />
              </div>
            )}
          </div>
        )}
      </div>
    ),
    size,
  );
}
