# TindaPro PWA (iPhone & Web)

An offline-first Progressive Web App version of **TindaPro** optimized for iPhone Safari (**Add to Home Screen** — no Mac, Xcode, or 7-day re-signing required).

## Features
- **Point of Sale:** Search, category chips, tap-to-sell grid, camera barcode scanner (`@zxing/browser` with manual fallback), custom items, wholesale pricing tiers, discounts, Cash/GCash/Utang checkout, Share & AirPrint receipts.
- **Inventory & Alerts:** Categories/subcategories, unit cost, expiry dates, restock/adjust/loss history, low-stock / expiring / overdue-utang alerts, shareable Market List with one-tap restock.
- **Utang Ledger, GCash/E-Services, Expenses & Cash Drawer:** Full offline tracking and shift cash reconciliation.
- **Owner Reports:** Today / Week / Month / Custom revenue, COGS, gross/net profit, payment split, SVG daily revenue chart, top 10 products, expense breakdown.
- **Security & Backup:** Local Owner/Cashier PIN accounts (auto-locks after 60s in background), multi-branch switching, offline IndexedDB persistence, and JSON backup/restore via iOS Share Sheet / Files.

## Build locally
```powershell
npm.cmd install
npm.cmd test
npm.cmd run build
```
Production output: `dist/`

## Install on iPhone
1. Host `dist/` on HTTPS (free):
   - **Cloudflare Pages** or **Netlify Drop**: drag & drop the `dist/` folder.
   - **GitHub Pages**: push `dist/` to a `gh-pages` branch or deploy via GitHub Actions.
2. Open the `https://...` URL in **Safari** on your iPhone.
3. Tap **Share** (square with arrow up) → **Add to Home Screen** → **Add**.
4. *(Optional, iOS 18+)* Long-press the **TindaPro** icon on your Home Screen → **Require Face ID**.
5. Once opened online one time, it works **completely offline**. Use **Settings → Export JSON** regularly to save backups to iCloud/Google Drive.
