import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FaGooglePlay } from "react-icons/fa";
import { PLAY_URL, postPhotoUrl } from "../../p/[id]/postData";
import { conditions, getVehicle, prices } from "./vehicleData";

// The page a shared rental vehicle links to (gigfine.com/v/<id>, 2026-12-28): the app's vehicle page → Share.
// Facebook / WhatsApp read its title, text and first photo. Read only; asking the garage happens in the app.

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const v = await getVehicle((await params).id);
  if (!v) return { title: "Vehicle not found", robots: { index: false } };
  const title = `${v.title} for rent · ${prices(v)[0] ?? "GIGFINE"}`;
  const description = [v.garage?.name, v.garage?.location, ...conditions(v)].filter(Boolean).join(" · ");
  const images = v.photos?.length ? [postPhotoUrl(v.photos[0])] : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/v/${v.id}` },
    openGraph: { type: "website", title, description, url: `/v/${v.id}`, images },
    twitter: { card: images ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function SharedVehiclePage({ params }: Props) {
  const v = await getVehicle((await params).id);
  if (!v) notFound();
  const photos = v.photos ?? [];
  const g = v.garage;
  return (
    <section className="py-10 md:py-14 bg-gray-50 min-h-[70vh]">
      <div className="container max-w-2xl!">
        <article className="rounded-2xl bg-white shadow p-5 md:p-7">
          {photos.length > 0 && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={postPhotoUrl(photos[0])} alt={v.title} className="mb-4 w-full rounded-xl border object-cover max-h-[460px]" />
          )}
          {photos.length > 1 && (
            <div className="mb-4 grid grid-cols-4 gap-1.5">
              {photos.slice(1).map((f, i) => (
                <a key={f} href={postPhotoUrl(f)} target="_blank" rel="noopener" className="block overflow-hidden rounded-lg border bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={postPhotoUrl(f)} alt={`${v.title}, photo ${i + 2}`} loading="lazy" className="aspect-square w-full object-cover" />
                </a>
              ))}
            </div>
          )}
          <h1 className="text-2xl font-extrabold text-gray-900">{v.title}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            {prices(v).map((p) => (
              <span key={p} className="rounded-full bg-secondary/10 px-3 py-1 font-bold text-secondary">{p}</span>
            ))}
          </div>
          <p className="mt-3 mb-0 text-sm font-semibold text-gray-700">
            {v.available > 0 ? `${v.available} of ${v.units} free now` : "All rented out now"}
          </p>
          {conditions(v).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 text-sm text-gray-700">
              {conditions(v).map((c) => <span key={c} className="rounded-full bg-gray-100 px-3 py-1">{c}</span>)}
            </div>
          )}
          {v.note && <p className="mt-4 mb-0 whitespace-pre-line text-gray-800">{v.note}</p>}
          {g && (
            <div className="mt-4 border-t pt-3 text-sm text-gray-600">
              <span className="font-bold text-gray-900">{g.name}</span>
              {g.location ? ` · ${g.location}` : ""}
              {g.rating != null ? ` · ★ ${g.rating} (${g.ratingCount})` : ""}
              {g.mapsUrl && (
                <>
                  {" · "}
                  <a href={g.mapsUrl} target="_blank" rel="noopener" className="font-semibold text-secondary">Open in Google Maps</a>
                </>
              )}
            </div>
          )}
        </article>

        <div className="mt-6 rounded-2xl bg-secondary p-6 text-center text-white">
          <div className="text-xl font-extrabold">
            GIG<span className="text-primary">FINE</span>
          </div>
          <p className="mt-2 mb-4 text-white/85">Ask the garage about this vehicle and see more bikes, scooters and cars for rent.</p>
          <Link href={PLAY_URL} target="_blank" rel="noopener"
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-bold text-secondary">
            <FaGooglePlay /> Open in the GIGFINE app
          </Link>
        </div>
      </div>
    </section>
  );
}
