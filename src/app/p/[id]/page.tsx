import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FaGooglePlay } from "react-icons/fa";
import { authorName, getSharedPost, PLAY_URL, plainText, postImages, postPhotoUrl, serviceLabel, shortText } from "./postData";

// The page a shared post links to (gigfine.com/p/<id>, 2026-12-17): the app's Share → "Share link"
// sends this URL. Facebook / WhatsApp / Messenger read its title, text and image (opengraph-image.tsx:
// the post on a GIGFINE card). Read only; comments and support stay in the app.

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getSharedPost((await params).id);
  if (!post) return { title: "Post not found", robots: { index: false } };
  const title = `${authorName(post)}${post.company ? ` · ${post.company}` : ""} on GIGFINE`;
  const description = shortText(post, 200);
  return {
    title,
    description,
    alternates: { canonical: `/p/${post.id}` },
    openGraph: {
      type: "article", title, description, url: `/p/${post.id}`,
      // A video post: apps that play og:video can play it in the preview
      ...(post.video ? { videos: [{ url: post.video.url, type: post.video.url.endsWith(".webm") ? "video/webm" : post.video.url.endsWith(".mov") ? "video/quicktime" : "video/mp4", width: post.video.width || undefined, height: post.video.height || undefined }] } : {}),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function SharedPostPage({ params }: Props) {
  const post = await getSharedPost((await params).id);
  if (!post) notFound();
  const text = plainText(post.text);
  const service = serviceLabel(post);
  const a = post.verifiedAuthor;
  const images = postImages(post);
  const video = post.video;
  return (
    <section className="py-10 md:py-14 bg-gray-50 min-h-[70vh]">
      <div className="container max-w-2xl!">
        <article className="rounded-2xl bg-white shadow p-5 md:p-7">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-11 items-center justify-center rounded-full bg-secondary/10 text-lg font-extrabold text-secondary">
              {authorName(post).charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="font-extrabold text-gray-900">{authorName(post)}</div>
              <div className="text-xs text-gray-500">
                {[a?.designation && a?.organization ? `${a.designation} · ${a.organization}` : null,
                  post.createdAt ? new Date(post.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : null]
                  .filter(Boolean).join(" · ")}
              </div>
            </div>
          </div>
          {(post.company || service) && (
            <div className="mt-3 flex gap-2 text-xs">
              {post.company && <span className="rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">{post.company}</span>}
              {service && <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-600">{service}</span>}
            </div>
          )}
          {text && <p className="mt-4 mb-0 whitespace-pre-line text-[17px] leading-relaxed text-gray-800">{text}</p>}
          {images.length === 1 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={postPhotoUrl(images[0])} alt="Photo in the post" className="mt-4 w-full rounded-xl border object-contain max-h-[520px]" />
          )}
          {images.length > 1 && (
            // Several photos (up to 10): a grid, each opens full size
            <div className={`mt-4 grid gap-1.5 ${images.length === 2 || images.length === 4 ? "grid-cols-2" : "grid-cols-3"}`}>
              {images.map((f, i) => (
                <a key={f} href={postPhotoUrl(f)} target="_blank" rel="noopener" className="block overflow-hidden rounded-lg border bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={postPhotoUrl(f)} alt={`Photo ${i + 1} of ${images.length}`} loading="lazy" className="aspect-square w-full object-cover" />
                </a>
              ))}
            </div>
          )}
          {video && (
            // From video.gigfine.com (Cloudflare R2 + CDN); the browser asks for byte ranges, so seeking works
            <video controls playsInline preload="metadata" src={video.url} poster={video.thumbUrl ?? undefined}
              className="mt-4 w-full max-h-[640px] rounded-xl bg-black">
              Your browser cannot play this video.
            </video>
          )}
          {post.voice && <audio controls preload="none" src={postPhotoUrl(post.voice)} className="mt-4 w-full" />}
          <div className="mt-4 border-t pt-3 text-sm text-gray-500">
            🤝 {post.supportCount ?? 0} support · {post.commentCount ?? 0} comments
          </div>
        </article>

        <div className="mt-6 rounded-2xl bg-secondary p-6 text-center text-white">
          <div className="text-xl font-extrabold">
            GIG<span className="text-primary">FINE</span>
          </div>
          <p className="mt-2 mb-4 text-white/85">See the comments, support this post and share your own ride problems.</p>
          <Link href={PLAY_URL} target="_blank" rel="noopener"
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-bold text-secondary">
            <FaGooglePlay /> Open in the GIGFINE app
          </Link>
        </div>
      </div>
    </section>
  );
}
