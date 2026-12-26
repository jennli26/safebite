# SafeBite Mobile (Expo)

A React Native / Expo build of SafeBite that scans product barcodes with the
phone camera (`expo-camera`) and checks them against your allergy profile using
the existing SafeBite backend in `../server`.

## Screens
- **Scan** – live camera barcode scan (UPC-A/E, EAN-8/13, Code 128/39) + manual entry
- **Confirm** – review the matched product, then run the allergen check
- **Result** – clear/possible/contains verdict with detected allergens & warnings
- **Manual** – type ingredients when a product isn't found
- **Profile** – choose major + custom allergens, risk level, traces (saved on device)

## Run it

1. Start the backend (from repo root):
   ```sh
   cd server && npm install && npm start   # http://localhost:4000
   ```
2. Point the app at your computer's LAN IP. Edit `src/lib/api.ts`
   (`DEFAULT_API_BASE`) or set an env var, e.g.:
   ```sh
   $env:EXPO_PUBLIC_API_BASE = "http://192.168.1.3:4000/api"
   ```
   The phone and computer must be on the same Wi-Fi.
3. Install and start Expo:
   ```sh
   cd mobile
   npm install
   npx expo start
   ```
4. Open the **Expo Go** app on your phone and scan the QR code.

Run `npm run typecheck` to check types.

> Camera scanning requires a real device or simulator camera — barcode scanning
> does not work in the web preview.
