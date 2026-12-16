"use client";

import { isBusiness } from "@/api/business";
import { apiErrorMessage } from "@/api/config";
import {
  MENTION_LABEL,
  MENTIONS_PAGE_SIZE,
  feedMediaUrl,
  getMentions,
  getPostComments,
  markMentionsSeen,
  plainMentions,
  replyOnPost,
} from "@/api/mentions";
import { getMyProfile } from "@/api/user";
import BusinessLogo from "@/app/components/businessLogo";
import LoadingSvg from "@/app/components/loader/loadingSvg";
import { markProfileFresh, profileFresh } from "@/app/business/_components/businessSession";
import { MENTIONS_CHANGED } from "@/app/business/_components/businessShell";
import { formatDate } from "@/app/business/_components/reportMeta";
import { logout, setUser } from "@/redux/auth/authSlice";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FaAt, FaCheckCircle, FaReply, FaStore } from "react-icons/fa";
import { useDispatch, useSelector } from "react-redux";

// Business panel "Mentions" (2026-12-16, same as the app's tab): Home posts / comments that name
// this business (@, company field, or the name without @). The business answers here, without the
// app: a comment on the post, or a reply under the comment that named it. Opening the page marks
// everything seen (the NEW highlight stays until the next load).

type FeedPost = {
  id: number;
  text?: string | null;
  company?: string | null;
  service?: string | null;
  image?: string | null;
  voice?: string | null;
  supportCount?: number;
  commentCount?: number;
  verifiedAuthor?: { name?: string } | null;
};

type Mention = {
  id: number;
  kind: "AT" | "COMPANY" | "NAME";
  postId: number;
  commentId?: number | null;
  writerName?: string;
  text?: string | null;
  createdAt?: string;
  seen: boolean;
  replied: boolean;
  post: FeedPost;
};

type Comment = { id: number; text: string; userName?: string; createdAt?: string; replyCount?: number };

type Filter = "all" | "open";

type AuthState = { auth: { user: { userId?: number; name?: string; roles?: string[] } | null } };

const BusinessMentions = () => {
  const user = useSelector((state: AuthState) => state.auth.user);
  const router = useRouter();
  const dispatch = useDispatch();
  const [checking, setChecking] = useState(() => !profileFresh(user));
  const [items, setItems] = useState<Mention[] | null>(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!user || !localStorage.getItem("token")) {
      dispatch(logout());
      router.replace("/business/login");
      return;
    }
    if (profileFresh(user)) return;
    getMyProfile()
      .then((profile) => {
        dispatch(setUser(profile));
        markProfileFresh(profile);
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const approved = isBusiness(user);

  useEffect(() => {
    if (!checking && !approved) router.replace("/business/apply");
  }, [checking, approved, router]);

  // First page once the business is known; state is set only when the answer arrives
  useEffect(() => {
    if (checking || !approved) return;
    let alive = true;
    getMentions(0)
      .then(async (list: Mention[]) => {
        if (!alive) return;
        setItems(list);
        setPage(0);
        setMore(list.length >= MENTIONS_PAGE_SIZE);
        if (list.some((m) => !m.seen)) {
          await markMentionsSeen().catch(() => {});
          window.dispatchEvent(new Event(MENTIONS_CHANGED)); // sidebar badge → 0
        }
      })
      .catch((err) => {
        toast.error(apiErrorMessage(err, "Failed to load mentions"));
        if (alive) setItems((prev) => prev ?? []);
      });
    return () => {
      alive = false;
    };
  }, [checking, approved]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next: Mention[] = await getMentions(page + 1);
      setItems((prev) => [...(prev ?? []), ...next]);
      setPage((p) => p + 1);
      setMore(next.length >= MENTIONS_PAGE_SIZE);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to load more"));
    } finally {
      setLoadingMore(false);
    }
  };

  // Answered: every mention on that post counts as replied
  const onReplied = (postId: number) =>
    setItems((prev) => prev?.map((m) => (m.postId === postId ? { ...m, replied: true } : m)) ?? prev);

  if (!user || checking || !approved) {
    return <LoadingSvg className="absolute left-1/2 top-1/2 -translate-1/2 size-20" />;
  }

  const shown = (items ?? []).filter((m) => filter === "all" || !m.replied);
  const open = (items ?? []).filter((m) => !m.replied).length;

  return (
    <section className="py-8 md:py-11">
      <div className="container max-w-4xl!">
        <div className="flex flex-wrap gap-3 items-end justify-between mb-6">
          <div className="flex items-center gap-4">
            <BusinessLogo size="size-16" />
            <div>
              <h2 className="h3 mb-1">
                <span className="text-primary">{user.name}</span> — Mentions
              </h2>
              <p className="text-sm text-gray-500 mb-0">
                Posts and comments on GIGFINE Home that name your business. Answer them here; your reply shows
                under your business name.
              </p>
            </div>
          </div>
          <div className="inline-flex rounded-lg bg-white shadow p-1 text-sm">
            {(
              [
                ["all", "All"],
                ["open", `Not replied${open ? ` (${open})` : ""}`],
              ] as [Filter, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  filter === value ? "bg-secondary text-white font-semibold" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {items === null ? (
          <div className="flex justify-center py-10">
            <LoadingSvg />
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-xl bg-white shadow p-10 text-center text-gray-500">
            <FaAt className="mx-auto mb-3 text-3xl text-gray-300" />
            {items.length === 0 ? "Nobody has mentioned your business yet." : "Everything is answered."}
          </div>
        ) : (
          <div className="space-y-3">
            {shown.map((m) => (
              <MentionCard key={m.id} m={m} onReplied={onReplied} />
            ))}
            {more && filter === "all" && (
              <div className="text-center">
                <button type="button" className="btn btn-primary py-2" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

function MentionCard({ m, onReplied }: { m: Mention; onReplied: (postId: number) => void }) {
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [showComments, setShowComments] = useState(false);

  const post = m.post;
  const words = m.commentId ? m.text : plainMentions(post.text);
  const fresh = !m.seen;

  const toggleComments = async () => {
    const next = !showComments;
    setShowComments(next);
    if (next && comments === null) {
      try {
        setComments(await getPostComments(post.id));
      } catch (err) {
        toast.error(apiErrorMessage(err, "Failed to load comments"));
        setShowComments(false);
      }
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    try {
      const c: Comment = await replyOnPost(post.id, body, m.commentId ?? undefined);
      toast.success("Reply posted");
      setText("");
      setReplying(false);
      onReplied(post.id);
      if (comments !== null && !m.commentId) setComments([...comments, c]);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to post the reply"));
    } finally {
      setSending(false);
    }
  };

  return (
    <article
      className={`rounded-xl bg-white shadow p-4 md:p-5 ${fresh ? "ring-2 ring-primary/70 bg-primary/[0.03]" : ""}`}
    >
      <div className="flex items-center gap-2 text-sm">
        {m.kind === "COMPANY" ? <FaStore className="text-[#1877F2]" /> : <FaAt className="text-[#1877F2]" />}
        <span className="font-bold text-secondary flex-1">{MENTION_LABEL(m)}</span>
        {fresh && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">NEW</span>}
        <span className="text-gray-500 text-xs">{formatDate(m.createdAt)}</span>
      </div>

      <div className="mt-3 font-extrabold text-gray-900">{m.writerName || "GIGFINE user"}</div>
      <p className="mt-1 mb-0 whitespace-pre-line text-gray-800">
        {words?.trim() ? words.trim() : <span className="text-gray-400">Photo / voice only</span>}
      </p>

      {/* A post mention: its photo / voice. A comment mention: the post it is on. */}
      {!m.commentId && (post.image || post.voice) && (
        <div className="mt-3 space-y-2">
          {post.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={feedMediaUrl(post.image)} alt="Post photo" className="max-h-80 rounded-lg border object-contain" />
          )}
          {post.voice && <audio controls preload="none" src={feedMediaUrl(post.voice)} className="w-full max-w-md" />}
        </div>
      )}
      {m.commentId && (
        <div className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-gray-600 line-clamp-3">
          On a post: {plainMentions(post.text).trim() || "photo / voice"}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-gray-500">
        {post.company && <span className="font-semibold text-gray-700">{post.company}</span>}
        {post.service && <span>{post.service === "delivery" ? "Delivery" : "Ride"}</span>}
        <span>🤝 {post.supportCount ?? 0}</span>
        <button type="button" className="underline cursor-pointer" onClick={toggleComments}>
          {post.commentCount ?? 0} comments
        </button>
        <span className="flex-1" />
        {m.replied ? (
          <span className="inline-flex items-center gap-1 font-semibold text-green-700 text-sm">
            <FaCheckCircle /> Replied
          </span>
        ) : null}
        {!replying && (
          <button type="button" className="btn btn-primary py-1.5 px-3 text-sm inline-flex items-center gap-1.5"
            onClick={() => setReplying(true)}>
            <FaReply /> {m.replied ? "Reply again" : "Reply"}
          </button>
        )}
      </div>

      {showComments && (
        <div className="mt-3 border-t pt-3 space-y-2">
          {comments === null ? (
            <LoadingSvg className="size-8" />
          ) : comments.length === 0 ? (
            <p className="text-sm text-gray-500 mb-0">No comments yet.</p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span className="font-bold">{c.userName || "GIGFINE user"}</span>{" "}
                <span className="text-gray-500 text-xs">{formatDate(c.createdAt)}</span>
                <div className="whitespace-pre-line">{plainMentions(c.text)}</div>
                {!!c.replyCount && <div className="text-xs text-gray-500 mt-1">{c.replyCount} replies (see the app)</div>}
              </div>
            ))
          )}
        </div>
      )}

      {replying && (
        <div className="mt-3 border-t pt-3">
          <p className="text-xs text-gray-500 mb-1">
            {m.commentId ? `Replying to ${m.writerName || "GIGFINE user"}'s comment` : "Comment on this post"} — public,
            under your business name
          </p>
          <textarea
            className="form-control w-full min-h-24"
            maxLength={1000}
            value={text}
            autoFocus
            placeholder="Write your reply…"
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <span className="text-xs text-gray-400 mr-auto">{text.length}/1000</span>
            <button type="button" className="px-3 py-1.5 rounded-lg text-sm text-gray-600 hover:bg-gray-100 cursor-pointer"
              onClick={() => { setReplying(false); setText(""); }}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary py-1.5 px-4 text-sm" disabled={sending || !text.trim()} onClick={send}>
              {sending ? "Posting…" : "Post reply"}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export default BusinessMentions;
