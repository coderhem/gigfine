// Building blocks for logged-in panels (admin, business). Look: reference.md §3.
// Layout / spacing / font from the reference; colours are GIGFINE's own.
import type { ReactNode } from "react";

// ---------- class strings ----------

export const inputCls =
  "h-[38px] w-full rounded-lg border border-gray-300 bg-white px-3 text-[13px] text-[#0A3D6E] transition-all focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20";

export const labelCls = "text-[11px] font-bold uppercase tracking-wide text-gray-500";

export const btnOutline =
  "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-[13px] font-medium text-gray-700 transition-all hover:border-secondary hover:text-secondary disabled:pointer-events-none disabled:opacity-40 cursor-pointer";

// For DeleteBtn's className (it adds its own red "delete-btn"; these win)
export const btnDanger =
  "rounded-lg! border border-red-200 bg-white px-3 py-1 text-[12px]! font-medium text-red-600 hover:bg-red-50 min-w-0!";

export const btnMain = "btn btn-primary inline-flex items-center gap-2 py-2 text-[13px]";

export const thCls = "whitespace-nowrap px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-secondary";

export const tdCls = "border-b border-gray-100 px-3 py-2.5 align-top text-[13px]";

// Segmented tabs: <div className={tabsWrap}><button className={tabBtn(on)}>…</button></div>
export const tabsWrap = "mb-5 inline-flex flex-wrap items-center gap-1 rounded-full bg-white p-1 shadow-sm border border-gray-100";
export const tabBtn = (active: boolean) =>
  `rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors cursor-pointer ${
    active ? "bg-secondary text-white shadow-sm" : "text-secondary hover:bg-secondary/10"
  }`;

// ---------- pieces ----------

// Round, lightly tinted icon holder
export function IconChip({ children, tone = "bg-secondary/10 text-secondary", size = "size-9" }: { children: ReactNode; tone?: string; size?: string }) {
  return <span className={`inline-flex ${size} shrink-0 items-center justify-center rounded-full ${tone}`}>{children}</span>;
}

// Icon chip + title + one grey line (use when the page has no header title of its own)
export function PageTitle({ icon, title, subtitle, actions }: { icon: ReactNode; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <IconChip>{icon}</IconChip>
      <div className="min-w-0 flex-1">
        <h1 className="mb-0 text-[17px] font-bold text-[#0A3D6E]">{title}</h1>
        {subtitle && <p className="mb-0 text-[11px] text-gray-400">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

// White section card; title 14 px bold, subtitle 11 px grey
export function Card({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mb-5 rounded-xl border border-gray-100 bg-white p-4 shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            {title && <h2 className="mb-0 text-[14px] font-bold text-[#0A3D6E]">{title}</h2>}
            {subtitle && <p className="mb-0 text-[11px] text-gray-400">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function KpiCard({ icon, label, value, hint, tone = "bg-secondary/10 text-secondary" }: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <IconChip tone={tone} size="size-10">{icon}</IconChip>
      <div className="min-w-0">
        <p className="mb-0 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
        <p className="mb-0 text-[20px] font-bold leading-tight text-[#0A3D6E]">{value}</p>
        {hint && <p className="mb-0 truncate text-[11px] text-gray-400">{hint}</p>}
      </div>
    </div>
  );
}

export function KpiRow({ children }: { children: ReactNode }) {
  return <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

// Grey box above a list: label-over-field filters in a row
export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-5 flex flex-wrap items-end gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4">{children}</div>;
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

const BADGE_TONE = {
  green: "bg-green-50 text-green-700 border-green-200",
  blue: "bg-secondary/5 text-secondary border-secondary/20",
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-red-700 border-red-200",
  gray: "bg-gray-100 text-gray-500 border-gray-200",
};

export function StatusBadge({ tone = "gray", children }: { tone?: keyof typeof BADGE_TONE; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${BADGE_TONE[tone]}`}>
      {children}
    </span>
  );
}

export function initialsOf(name: string) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function Avatar({ name, tone = "bg-secondary/10 text-secondary" }: { name: string; tone?: string }) {
  return (
    <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${tone}`}>
      {initialsOf(name)}
    </span>
  );
}

// A table in a white card: head row tinted, rows divided
export function DataTable({ head, children, empty }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-gray-200 bg-secondary/5">
            {head.map((h, i) => (
              <th key={i} className={thCls}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr>
              <td colSpan={head.length} className="py-10 text-center text-[13px] text-gray-400">{empty}</td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}
