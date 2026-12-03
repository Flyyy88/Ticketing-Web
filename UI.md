# LOCKETING — Web3 Ticketing Platform UI Specification (v1)

Act as a Senior UI/UX & Frontend Engineer. Build a complete, minimalist, ultra-dark Web3 Ticketing Platform UI using **Next.js (App Router)**, **Tailwind CSS**, and **Lucide React** icons.

---

## 1. Global Design System & Visual Identity

- **Aesthetic Direction**: Ultra-dark monochrome, sleek, high-contrast, Vercel/Linear-inspired. Strictly avoid Web3 clichés (no neon purple/cyan gradients, no glowing box shadows, no busy glassmorphism, no 3D blob illustrations).
- **Color Palette**:
  - Canvas / Page Background: Pure Black (`#000000`)
  - Elevated Surface / Cards: Near-Black (`#0A0A0A`) and Dark Charcoal (`#111111`)
  - Hairline Borders: `border-white/10` (default), `border-white/20` (hover/active)
  - Primary Text: Crisp White (`#FFFFFF`)
  - Secondary Text: Soft Gray (`#E5E5E5`)
  - Muted Metadata / Labels: Neutral Gray (`#888888` / `text-neutral-400` & `text-neutral-500`)
  - Primary CTA Button: Solid White (`bg-white text-black hover:bg-neutral-200 font-medium`)
  - Secondary CTA Button: Ghost/Outline (`bg-white/5 border border-white/10 text-white hover:bg-white/10`)
- **Strict Semantic Status Accents** (use ONLY for status indicators, dots, and verification feedback):
  - Live / Valid / Verified: Emerald (`#22C55E` / `emerald-500`)
  - Pending / Already Used: Amber (`#F59E0B` / `amber-500`)
  - Invalid / Error / Revoked: Red (`#EF4444` / `red-500`)
- **Typography**:
  - Primary Font: `Inter` or `Geist Sans`
  - Monospace Font: `Geist Mono` or `JetBrains Mono` (strictly for ETH prices, wallet addresses, Token IDs, tx hashes, and timestamps)
  - Numbers: Always apply `tabular-nums` for counters, prices, and percentages.
  - Micro-labels: `text-[11px] font-semibold uppercase tracking-wider text-neutral-500`

---

## 2. Shared Layout & Global Components

### A. Sticky Top Navigation Bar
- Full-width sticky header (`sticky top-0 z-50 bg-black/90 backdrop-blur-md border-b border-white/10 h-16`).
- **Left**: Bold uppercase brand wordmark `LOCKETING` (`text-lg font-bold tracking-tight text-white`).
- **Center**: Minimal horizontal navigation links:
  - `Events` (`/`)
  - `My Tickets` (`/my-tickets`)
  - `Validator` (`/validator`)
  - Active route in crisp white (`text-white font-medium`); inactive routes in `text-neutral-400 hover:text-white transition-colors`.
- **Right**: Dark pill-shaped Web3 Wallet widget (RainbowKit style):
  - Disconnected state: Solid white pill button `Connect Wallet`.
  - Connected state: Dark container (`bg-[#141414] border border-white/10 rounded-full p-1 pl-3.5 flex items-center gap-2.5`) showing ETH balance in monospace (`0.543 ETH`), separated from a subtle inner pill containing a circular avatar, truncated address (`0x9A...0EB8`), and chevron-down icon.

### B. Wallet Disconnected & Empty States
- Centered minimal container (`border border-dashed border-white/15 rounded-2xl bg-[#050505] py-16 px-6 text-center max-w-lg mx-auto`) with a muted outline icon, crisp title, 1-line explanation, and a single solid white CTA button.

### C. Transaction Feedback (Toast / Status Banner)
- Fixed bottom-right monochrome toast (`bg-[#0D0D0D] border border-white/15 rounded-xl p-4 shadow-2xl`) displaying spinner (pending), emerald dot (confirmed + Etherscan link), or red dot (failed).

---

## 3. Page 1: Events Marketplace (`/`)

### A. Centered Hero Section
- Generous vertical spacing (`pt-20 pb-14 px-4 text-center`).
- **Network Status Pill**: Centered pill (`inline-flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-3.5 py-1.5 mb-6`) with a glowing emerald dot (`w-2 h-2 rounded-full bg-emerald-500`) and muted text `Live on Sepolia Testnet`.
- **Headline**: `text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-white` — `Web3 Ticketing Platform`.
- **Subtitle**: `max-w-xl mx-auto text-neutral-400 text-base mt-4 leading-relaxed` — `Secure, transparent, and decentralized ticket marketplace powered by blockchain technology. Own your tickets, control your experience.`

### B. Platform Metrics Grid (3 Columns)
- Layout: `grid grid-cols-1 md:grid-cols-3 gap-5 max-w-5xl mx-auto px-4`.
- Card style: `bg-[#0A0A0A] border border-white/10 rounded-xl p-6 flex items-center justify-between`.
- **Left**: Uppercase micro-label on top (`ACTIVE EVENTS`, `TICKETS AVAILABLE`, `PLATFORM STATUS`) and bold white metric value below (`text-3xl font-bold text-white mt-2`).
- **Right**: Rounded square icon container (`w-11 h-11 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center`):
  1. `Calendar` icon (neutral gray)
  2. `Ticket` icon (neutral gray)
  3. Glowing emerald status dot (`w-2.5 h-2.5 rounded-full bg-emerald-500`)

### C. Event Listing Grid (3 Columns)
- Layout: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto px-4 mt-16 pb-24`.
- **Card Container**: Seamless dark container (`bg-[#050505] rounded-2xl overflow-hidden flex flex-col`).
- **Cover Image Header**:
  - Aspect ratio `16/10` artist photo with bottom gradient fade (`bg-gradient-to-t from-[#050505] via-[#050505]/20 to-transparent`) blending seamlessly into the card body.
  - Top-left floating pill badge (`bg-black/75 backdrop-blur-sm border border-white/15 text-[10px] font-semibold uppercase tracking-wider text-white px-2.5 py-1 rounded-full`): e.g., `CONCERT` or `SHOW`.
- **Event Metadata**:
  - Event/Artist title (`text-xl font-bold text-white`)
  - Venue row: `MapPin` icon + venue text (`text-sm text-neutral-400`)
  - Date row: `Calendar` icon + date text (`text-sm text-neutral-400`)
- **Availability Indicator**:
  - Header row: `Availability` (left, `text-xs text-neutral-500`) and `% Sold` (right, `text-xs font-medium text-white tabular-nums`).
  - Thin progress bar (`h-1 w-full bg-neutral-800 rounded-full overflow-hidden`) with crisp white fill (`bg-white`).
  - Caption below: e.g., `158 of 160 tickets left` (`text-xs text-neutral-500 mt-1.5`).
- **Ticket Tiers Accordion**:
  - Micro-label: `TICKET TIERS` (`text-[11px] font-semibold uppercase tracking-wider text-neutral-300 mt-6 mb-3`).
  - Stacked interactive rows (`VIP`, `Festival`, `Common`), each styled as `bg-[#0A0A0A] border border-white/5 hover:border-white/15 rounded-lg transition-colors`.
  - **Collapsed Row**: Tier name in bold white + ETH price in monospace (`0.05 ETH`, `text-neutral-400`) on the left; downward arrow (`ArrowDown`) on the right.
  - **Expanded Row**: Smoothly reveals remaining tier stock, a compact quantity stepper (`- 1 +`), total price calculation, and a full-width solid white `Buy Ticket` button (`bg-white text-black font-semibold py-2.5 rounded-lg`).

---

## 4. Page 2: My Tickets (`/my-tickets`)

### A. Page Header & Filter Bar
- Max-width container (`max-w-6xl mx-auto px-4 pt-12 pb-24`).
- Top row (flex between on desktop, stacked on mobile):
  - **Left**: Heading `My Tickets` (`text-3xl font-bold text-white tracking-tight`) + muted subtitle (`Manage your on-chain concert passes and QR entry codes.`).
  - **Right**: Segmented filter pills (`bg-[#0A0A0A] border border-white/10 p-1 rounded-lg inline-flex gap-1`) for `All`, `Active`, and `Used`. Active tab uses `bg-white text-black font-medium`.

### B. Wallet Summary Strip (Compact 3-Stat Row)
- Subtle horizontal strip (`grid grid-cols-3 gap-4 mb-10`) using compact `#0A0A0A` bordered cards showing:
  - `OWNED TICKETS` (count)
  - `ACTIVE PASSES` (count)
  - `CHECKED IN` (count)

### C. Digital Ticket Pass Grid (2–3 Columns)
- Layout: `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6`.
- **Ticket Pass Card**: Boarding-pass inspired ultra-dark card (`bg-[#0A0A0A] border border-white/10 rounded-2xl overflow-hidden flex flex-col`).
  - **Top Banner**: Compact `h-32` artist image with gradient fade (`from-[#0A0A0A]`), dimmed/desaturated if the ticket status is `USED`.
    - Top-left: Tier badge (`VIP`, `FESTIVAL`, `COMMON` in `bg-black/80 border border-white/15 text-[10px] font-mono uppercase px-2.5 py-1 rounded-full`).
    - Top-right: Status pill — `VALID` (emerald dot + white text) or `USED` (muted gray dot + neutral-400 text).
  - **Middle Details**:
    - Event Name (`text-lg font-bold text-white`)
    - Venue & Date rows with subtle outline icons (`text-xs text-neutral-400`).
    - Metadata box (`bg-black/60 border border-white/5 rounded-lg p-3 mt-4 flex items-center justify-between text-xs font-mono`):
      - Left: `TOKEN ID` -> `#0042`
      - Right: `NETWORK` -> `Sepolia`
  - **Perforated Divider**: Horizontal dashed line (`border-t border-dashed border-white/15 my-4`) with subtle semi-circle notch cutouts on left/right edges matching `#000000` canvas.
  - **Bottom Action Row**:
    - Primary button: Full-width solid white `Show QR Pass` with `QrCode` icon (disabled/muted style if already `USED`).
    - Secondary icon/text link below: `View Transaction` with `ExternalLink` icon (`text-xs text-neutral-500 hover:text-white`).

### D. QR Entry Pass Modal
- Triggered when clicking `Show QR Pass`.
- Dark blurred overlay (`bg-black/85 backdrop-blur-sm`) with centered modal card (`bg-[#0A0A0A] border border-white/15 rounded-2xl max-w-sm w-full p-6 text-center`).
- **High-Contrast QR Container**: Crisp solid white square (`bg-white p-4 rounded-xl inline-block my-5`) ensuring reliable camera scanning in low-light concert venues.
- **Pass Details Below QR**:
  - Event title & Tier pill (`Coldplay — VIP`)
  - Monospace Token ID (`#0042`) and truncated owner wallet (`0x9A...0EB8`)
  - Subtle verification footer: Emerald dot + `On-Chain Ownership Verified`
  - Close button (`X`) in top-right corner.

---

## 5. Page 3: Ticket Validator (`/validator`)

### A. Page Header & Role Indicator
- Max-width container (`max-w-6xl mx-auto px-4 pt-12 pb-24`).
- Flex header:
  - **Left**: `Ticket Validator` (`text-3xl font-bold text-white tracking-tight`) + subtitle (`Scan and verify attendee NFT passes on-chain at the venue gate.`).
  - **Right**: Status pill (`bg-white/5 border border-white/10 rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs`) showing emerald dot + `Validator Node Active` (or red dot + `Unauthorized Wallet` if connected wallet lacks organizer/validator role).

### B. Main Split Verification Workspace (2 Columns on Desktop)
- Layout: `grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8`.

#### Left Column (`lg:col-span-5`) — Scanner & Input Console
- Card container: `bg-[#0A0A0A] border border-white/10 rounded-2xl p-6`.
- **Mode Switcher Tabs**: Full-width 2-tab switch (`bg-black border border-white/10 p-1 rounded-lg grid grid-cols-2 mb-5`):
  - `QR Camera Scan`
  - `Manual Input`
- **Camera Scan Mode**:
  - `aspect-square` pure black viewport (`bg-black rounded-xl border border-white/10 relative overflow-hidden flex items-center justify-center`).
  - Minimalist crisp white corner brackets framing the scan area + subtle thin horizontal scanning line animation when camera is active.
  - Bottom control button: `Start Camera` / `Stop Camera` (outline or solid white).
- **Manual Input Mode**:
  - Labeled inputs (`Token ID` or `QR JSON/Hash Payload`) with dark fields (`bg-black border border-white/15 rounded-lg px-3.5 py-2.5 text-sm font-mono text-white focus:border-white/40 outline-none`).
  - Full-width solid white CTA: `Verify Ticket`.

#### Right Column (`lg:col-span-7`) — Verification Result Panel
- Card container: `bg-[#0A0A0A] border rounded-2xl p-6 flex flex-col justify-between min-h-[420px]`.
- Dynamically renders 4 clear visual states:
  1. **Idle / Ready State** (`border-white/10`): Centered scan-line icon, `Ready to Scan`, muted instruction text.
  2. **Valid Ticket State** (`border-emerald-500/40 bg-emerald-500/[0.03]`):
     - Header badge: Large emerald checkmark icon + `VALID TICKET — READY FOR ENTRY`.
     - Structured detail grid (`Event`, `Tier`, `Token ID`, `Owner Address`, `On-Chain Status: Unused`).
     - Primary Action CTA at bottom: Large solid white button `Confirm Check-In (Mark as Used)` (shows loading spinner during smart contract write transaction).
  3. **Already Used State** (`border-amber-500/40 bg-amber-500/[0.03]`):
     - Header badge: Amber alert icon + `ALREADY CHECKED IN`.
     - Shows original check-in timestamp, Token ID, and Owner Address. Check-in button is disabled.
  4. **Invalid / Fake Ticket State** (`border-red-500/40 bg-red-500/[0.03]`):
     - Header badge: Red X icon + `INVALID TICKET`.
     - Displays clear rejection reason (e.g., *Token ID does not exist on contract* or *Invalid cryptographic signature*) + `Scan Next Ticket` reset button.

### C. Recent Gate Scans Log (Bottom Section)
- Full-width section (`mt-12 bg-[#0A0A0A] border border-white/10 rounded-2xl overflow-hidden`).
- Section header (`px-6 py-4 border-b border-white/10 flex items-center justify-between`): `RECENT SCANS` micro-label + live counter badge.
- Responsive minimal table (`w-full text-left text-sm`):
  - Columns: `TIME`, `EVENT`, `TOKEN ID`, `TIER`, `ATTENDEE WALLET`, `RESULT`.
  - Monospace font for Time, Token ID, and Wallet.
  - Crisp pill badges for Result (`CHECKED IN` in emerald, `DUPLICATE` in amber, `INVALID` in red).

---

## 6. Responsive & Code Quality Standards
- Mobile-first breakpoints: `grid-cols-1` on mobile, expanding cleanly to 2–3 columns on `md`/`lg`.
- Navbar collapses center links into a clean minimal mobile drawer/menu on small screens while keeping the Wallet button accessible.
- All interactive elements must have clear hover/focus states (`transition-colors duration-200`) and keyboard accessibility.
- Separate UI presentation cleanly from Web3 contract hooks (`useEvents`, `useMyTickets`, `useValidator`) using modular components so smart contract integration with Hardhat/wagmi remains straightforward.