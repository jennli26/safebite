/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string
}

// Barcode Detection API: Chromium-only and not in TypeScript's DOM library.
interface DetectedBarcode {
  rawValue: string
}

interface BarcodeDetector {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>
}

interface Window {
  BarcodeDetector?: new (options?: { formats: string[] }) => BarcodeDetector
}
