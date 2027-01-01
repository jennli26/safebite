# SafeBite — Barcode Allergy Checker (Frontend)

A mobile-first React frontend implementing the
[SafeBite product spec](safebite_barcode_allergy_checker_spec.md). It lets users
scan a packaged-food barcode, look the product up in **Open Food Facts**, confirm
the match, and get an allergy risk result based on their profile.

> SafeBite is a screening tool, not a guarantee that a food is safe. It never says
> "safe to eat" and always reminds the user to check the physical package label.

## Stack

- **React 18** + **Vite**
- **React Router** for the multi-page flow
- **Tailwind CSS** (mobile-first)
- **html5-qrcode** for in-browser barcode scanning (UPC-A/E, EAN-8/13, GTIN)
- **SafeBite backend** (`server/`) for product lookup and allergen matching

Product lookup and all allergen matching now run on the **backend API**
(`server/`). The frontend talks to it via the relative `/api` path, which Vite
proxies to the backend in development (see `vite.config.ts`). Allergy profiles
still persist client-side in `localStorage` (no auth in the MVP) and are sent
inline to the check endpoints.

## Getting started

Requires Node.js 22.18 or later. Run `npm run typecheck` to check types and
`npm test` to run the tests.

**sample bar code to use: 036000291452**. It contains penuts.

Run the backend and frontend together (two terminals):

```bash
# terminal 1 — backend API (http://localhost:4000)
cd safebite/server
npm install
npm start

# terminal 2 — frontend (http://localhost:5173)
cd safebite
npm install
npm run dev
```

Open the printed frontend URL (default http://localhost:5173). Camera scanning
requires `https` or `localhost` and camera permission. To point the frontend at
a different backend, set `VITE_API_TARGET` (dev proxy) or `VITE_API_BASE` (build).

The admin page needs `DEV_ADMIN=true` in `server/.env` when developing (copy
`server/.env.example`).

To host SafeBite on Azure, see [`docs/azure.md`](docs/azure.md).

Build for production:

```bash
npm run build
npm run preview
```

## Spec coverage

| Spec area | Where |
|---|---|
| Home / profile selector / disclaimer (9.1) | `pages/HomePage.tsx`, `components/ProfileSelector.tsx`, `components/Disclaimer.tsx` |
| Barcode scan + manual entry (7.1, 9.2) | `pages/ScanPage.tsx`, `components/BarcodeScanner.tsx` |
| Product lookup — Open Food Facts (7.2) | `server/services/productService.ts` (via `lib/api.ts`) |
| Product confirmation (7.3, 9.3) | `pages/ConfirmPage.tsx` |
| Allergy profiles + risk levels (7.4, 7.5, 9.5) | `pages/ProfilePage.tsx`, `lib/profileStore.tsx` |
| Allergen dictionary (7.6) + admin (9.6) | `server/` (`allergen_terms`), `pages/AdminPage.tsx` |
| Matching logic + cross-contact (7.7, 11) | `server/services/matcher.ts` |
| Result types (8) + result page (9.4) | `lib/matcher.ts` (labels), `pages/ResultPage.tsx` |
| Manual ingredient / label backup (Flow B/C/D) | `pages/ManualEntryPage.tsx` |
| Backend API (`/api/check/*`, 12) | `server/` — see `server/README.md` |

## Flows

- **A — Barcode found:** scan → confirm → result.
- **B — Found, no ingredients:** confirm page offers manual entry / re-search.
- **C — Not found:** redirected to manual ingredient entry.
- **D — Label backup:** upload a label photo and type the ingredients to check.

## Notes / out of scope (per spec §14)

- OCR extraction from label photos is a v1.1 item; the manual page lets the user
  attach a photo and transcribe ingredients.
- Accounts and server-side per-user history are out of scope; profiles persist in
  `localStorage` and are sent inline to the backend check endpoints. The backend
  does record anonymous check results (`/api/check/history`).
