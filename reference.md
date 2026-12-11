# GIGFINE web design reference

The look we move the website to, step by step. It is taken from the Tufan main admin panel
(`C:\Users\dell\git\rideshare`, chosen by the owner on 2026-12-11) and adapted to GIGFINE's own
brand. Read this before you build or restyle a page in this repo.

**Take the layout, structure, spacing, density and font.** Do **not** copy Tufan's theme or colours
(owner, 2026-12-11): no orange, no Tufan name or logo. Colours and theme stay GIGFINE's own (§2).
The font may be taken (owner, 2026-12-11): **Plus Jakarta Sans**, see §2. Icons stay `react-icons` (Tufan uses `lucide-react`; do not add it here).

Where to look in the Tufan repo:

| What | File |
|---|---|
| Button / input sizes, page fade-in (ignore its colours) | `src/style/tailwind.css`, `src/style/index.css` |
| Page shell (grey page, white frame, sidebar + content) | `src/pages/index.jsx` |
| Sidebar | `src/components/common/Sidebar.jsx` |
| Top header | `src/components/common/Header.jsx` |
| Footer | `src/components/common/Footer.jsx` |
| KPI cards, section cards, filter bar, small table | `src/pages/matchingMetrics/MatchingMetrics.jsx` |
| Big table, status badges, pagination | `src/pages/rideHistory/*`, `src/pages/riders/view/AllRider.jsx` |

## 1. What makes the look

- A **light grey page** with **white cards**: thin `gray-100/200` borders, `shadow-sm`, 10–12 px corners. No heavy shadows and no big gradients.
- **Small, dense type.** Body text 13 px. Labels 11 px, uppercase, wide letter spacing, grey. Page titles 17–18 px bold.
- **One accent colour per screen** marks the active menu item, focus rings and table headers. In GIGFINE that accent is our own (§2), not Tufan's.
- Icons sit inside a **round, lightly tinted chip** (the accent at 10 % opacity).
- **Calm motion.** Pages fade in for 0.22 s and move up 6 px. Colours change in 0.15–0.2 s.

## 2. Colours and theme: GIGFINE's own, unchanged

Nothing here comes from Tufan. Use the colours already in `src/app/globals.css` and the existing
button classes:

| Role | GIGFINE |
|---|---|
| Panel accent (active menu, table head text, focus ring, icon chips, links) | `secondary` `#0c589c`, as the admin sidebar and business header already use |
| Accent tint (chips, table head background, hover rows) | `secondary/10`, `secondary/5` |
| Main action button | the existing `btn btn-primary` (`primary` `#fd5340`) |
| Headings / strong text | `#0A3D6E` (already used for panel headings) or `foreground` |
| Muted text | `gray-400/500` |
| Page background / cards | `gray-100` page, white cards, `gray-100/200` borders |
| Success / money, danger | `green-600/700`, `red-600`, as now |

**Font:** logged-in panels (`/admin/*`, `/business/*`, later `/client/*`) use **Plus Jakarta Sans**, the
reference's font, loaded with `next/font/google` (`Plus_Jakarta_Sans`, weights 400–800, variable
`--font-jakarta`). Apply it on the panel wrapper, not on `<body>`. Public pages keep **Outfit /
Montserrat**. Besides the font, only the **sizes, spacing, corners and structure** below come from the
reference.

## 3. Building blocks

Write the classes as in these examples. When a pattern is used on 3 or more pages, move it into `src/app/components/ui/` (see §5).

**Page title**: an icon chip, title and one grey line:
```tsx
<div className="mb-5 flex items-center gap-2">
  <span className="flex size-9 items-center justify-center rounded-full bg-secondary/10 text-secondary"><FaFileInvoice size={16} /></span>
  <div>
    <h1 className="mb-0 text-[17px] font-bold text-[#0A3D6E]">Bills statement</h1>
    <p className="mb-0 text-[11px] text-gray-400">What each company owes you this month</p>
  </div>
</div>
```

**Filter bar**: a grey box, fields in a grid, label above each field:
```tsx
<div className="mb-5 rounded-xl border border-gray-200 bg-gray-50 p-4">
  <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-4">
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">From</span>
      <input type="date" className={inputCls} />
    </label>
    <button className="btn btn-primary h-[38px] py-0 text-[13px]">Apply</button>
  </div>
</div>
```

**Input / select**:
```ts
const inputCls = "h-[38px] w-full rounded-lg border border-gray-300 bg-white px-3 text-[13px] transition-all focus:border-secondary focus:outline-none focus:ring-2 focus:ring-secondary/20";
```

**KPI card**: a round icon on the left, then label, value and hint:
```tsx
<div className="flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-green-50 text-green-700"><FaMoneyBillWave /></span>
  <div className="min-w-0">
    <p className="mb-0 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Received</p>
    <p className="mb-0 text-[20px] font-bold leading-tight text-[#0A3D6E]">Rs 12,400</p>
    <p className="mb-0 truncate text-[11px] text-gray-400">3 bills</p>
  </div>
</div>
```
Put them in `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5`.

**Section card**: a white card with a 14 px bold title and an 11 px grey subtitle:
`rounded-xl border border-gray-100 bg-white p-4 shadow-sm mb-5`.

**Table**:
- head row: `bg-secondary/5 border-b border-gray-200`
- `th`: `py-3 px-3 text-[11px] font-semibold uppercase tracking-wide text-secondary whitespace-nowrap`
- `td`: `py-2.5 px-3 border-b border-gray-100 text-[13px]`
- IDs and dates: `text-[11px] text-gray-400`
- money: `font-semibold text-green-700`
- empty cell: `—`

**Status badge**: a small bordered pill, with one map from status to classes per screen:
```tsx
<span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${STYLES[s] ?? "bg-gray-100 text-gray-500 border-gray-200"}`}>{label}</span>
// e.g. ACCEPTED "bg-green-50 text-green-700 border-green-200", DISPUTED "bg-red-50 text-red-700 border-red-200"
```

**Buttons**:
- Main: the existing `btn btn-primary` (only the size changes: `py-2 text-[13px]`).
- Outline: `rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-[13px] font-medium hover:border-secondary hover:text-secondary`.
- Success, for Excel or Accept: `bg-green-600 hover:bg-green-700 text-white`, as now.

**Pagination**:
- Prev / Next: outline buttons.
- Page buttons: `size-8 rounded-lg`; the current page is `bg-secondary text-white`.
- "Go to" page input on the right.

**Modal**:
- Backdrop: `fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4`.
- Panel: a white card, `rounded-xl`, `max-h-[90vh] overflow-y-auto`.
- Footer: buttons on the right.

**Sidebar item** (admin and the logged-in business panel):
- Item: `flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] font-medium`.
- Active: `bg-secondary text-white shadow-sm` (on the admin's blue sidebar: `bg-white text-secondary`).
- Idle: `text-[#0A3D6E] hover:bg-secondary/10 hover:text-secondary`.
- Logout is a full-width button at the bottom.

**Header** (logged in): white, `border-b border-gray-200 shadow-sm`.
- Left: the GIGFINE logo, as now.
- Right: an avatar circle with initials (`border-2 border-secondary/30 bg-secondary/10 text-secondary`), then "Welcome back" (11 px grey) above the name.

**Footer** (logged in): one thin row with © and a few links. It never shows the big public footer.

**Global CSS**, to add once in `globals.css`:
- a thin 6 px scrollbar (thumb in `secondary`)
- `*:focus-visible { outline: 2px solid var(--color-secondary); outline-offset: 2px }`
- `.animate-fadeIn` (0.22 s, 6 px up)

## 4. What does not change

- **Public pages** (`/`, `/register`, `/contact-us`, the rent site) keep their marketing look and big footer. This reference is for logged-in panels: `/admin/*`, `/business/*` and, later, `/client/*`.
- Rent (`/rent/*`) has its own brand and is not touched unless the owner asks.
- Behaviour, API calls and routes stay the same. A restyle commit only changes looks.

## 5. Rollout, one step per change

Mark a step done with the date. Each step: restyle, `npx eslint <files>`, `npx tsc --noEmit`, `npx next build`, then a line in User-Service KNOWLEDGE_GRAPH §8.

1. [x] (2026-12-11) Base: Plus Jakarta Sans for the panels (§2), global CSS from §3 (scrollbar, focus ring, fadeIn) and `src/app/components/ui/` with `PageTitle`, `Card`, `KpiCard`, `FilterBar`, `StatusBadge`, `Modal`, `inputCls`, and `btn` class strings. Built as: `--font-jakarta` in `layout.tsx`; `.panel` (font, headings not capitalised / not Outfit, focus ring) and `.animate-fadeIn` in `globals.css`; `src/app/components/ui/panel.tsx` (`inputCls`, `labelCls`, `btnMain`, `btnOutline`, `thCls`, `tdCls`, `IconChip`, `PageTitle`, `Card`, `KpiCard`, `KpiRow`, `FilterBar`, `Field`, `StatusBadge`, `Avatar`, `DataTable`). A modal piece is still to come.
2. [x] (2026-12-11) Business panel shell: `business/_components/businessShell.tsx`. For a logged-in approved business on /business/* (not login / register / apply): the admin-style white sidebar (brand, Reports / Service orders / Bills statement / Notifications, user + Logout + Help / Privacy / Terms at the bottom), collapsible like admin (`businessSidebar` in localStorage), fixed top bar with the page title, grey page, `.panel` on the whole panel. Public header and footer hidden there; `main:has(> .business-shell)` drops the header gap; page bottom bars use `left-[var(--shell-left,0px)]`. Logged out / not approved: the old business header.
3. [ ] Business: orders list, order detail, bills (`billUi.tsx`), statement.
4. [ ] Business: reports (`/business`, `/business/reports/*`) and notifications.
5. [x] (2026-12-11) Admin shell (`admin/dashboard/page.tsx`): sidebar look, header, tables.
6. [x] (2026-12-11) Admin sections, all at once on the owner's request: businesses, service orders, parts, passengers, garage help, role management, then the rest.
7. [ ] Logged-in client pages (`/client/*`, `/home`).

How to restyle a screen: wrap it in `<div className="panel animate-fadeIn">` and build it from `components/ui/panel.tsx`. Inside the admin dashboard the top bar already shows the section title, so a section does not add its own `PageTitle`.

Demo (2026-12-11): **admin → Collabs** (`admin/components/collabSection.tsx`) is done as the first screen: KPI row, "New collab" card, filter bar, table card. Same behaviour as before. Step 6 continues from there.

Old markup inside `.panel` gets the look from **panel defaults** in `globals.css` (`@layer components`, so utilities still win): `.btn` 13 px / rounded-lg, `.form-control` 38 px / 13 px / grey border / blue focus ring, `label.flex-col` as an 11 px uppercase label over its field, `.h5` / `.h6` 14 px bold, `thead th` 11 px uppercase blue, `tbody td` thin grey line. Tabs use `tabsWrap` + `tabBtn(active)` (segmented pill), delete buttons `btnDanger`.

Admin pass (2026-12-11): the whole dashboard is wrapped in `.panel`.

Inputs / dropdowns (2026-12-11): `.panel .form-control` is unlayered in globals.css (form.css's `.form-control` is unlayered and won before, so dropdowns were 56px). Now 38px, 13px, rounded-lg like the reference. Filter bars: a grid (`grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-end`) with equal fields, as on admin → User Reports.

Login pages (2026-12-11): `components/ui/authShell.tsx` on /business/login and /admin/login: slim brand bar (accent bar + GIGFINE + panel name), one centred 400px card (secondary→primary strip, icon circle, title, 44px fields), one small footer line. Public header / footer hidden there (`isAuthPage`). No bike animation (that is Tufan's own).

Sidebar (2026-12-11): white sidebar like the reference: accent bar + "GIGFINE / Admin panel" brand, grey-700 items with icons, active item filled `bg-secondary` with white text, hover grey-100. GIGFINE blue, not Tufan orange.
- Sidebar items are compact. The active item is white with blue text, and the badge is coral.
- The top bar has an icon chip before the title, and the section fades in when you switch.
- Every section was restyled:
  - tables: tinted head, hover rows, quiet empty rows
  - cards: white with a thin border
  - filter bars: grey; create forms stay white cards
  - pill badges and outline action buttons
  - info callouts in blue tint, blurred modal backdrops
- KPI rows: Businesses, Categories, Collabs, Parts, Service orders, User reports. Garage help keeps its status cards (restyled).
- Segmented tabs: Parts, Garage help, Rentals, Role management.

Status (2026-12-11): steps 1, 5 and 6 done. Next: steps 2–4 (business panel), then 7. The business header got tabs and a slim logged-in footer the same day (before this reference); step 2 brings them in line with it.
