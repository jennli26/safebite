import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'

interface BarcodeScannerProps {
  onDetected?: (code: string) => void
  onError?: (message: string) => void
  photoOnly?: boolean
}

// Camera-based barcode scanner (spec section 7.1 / 9.2).
// Uses ZXing, which is purpose-built for 1D product barcodes:
// UPC-A, UPC-E, EAN-8, EAN-13, plus Code 128/39.
export default function BarcodeScanner({
  onDetected,
  onError,
  photoOnly = false
}: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'starting' | 'scanning' | 'detected' | 'error'>('starting')
  const [errorMsg, setErrorMsg] = useState('')
  const [photoMsg, setPhotoMsg] = useState('')

  // Keep latest callbacks in refs so the start/stop effect runs only once
  // (otherwise the camera is torn down and restarted on every parent render).
  const onDetectedRef = useRef(onDetected)
  const onErrorRef = useRef(onError)
  onDetectedRef.current = onDetected
  onErrorRef.current = onError

  useEffect(() => {
    if (photoOnly) return
    let cancelled = false

    const hints = new Map()
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.EAN_8,
      BarcodeFormat.EAN_13,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39
    ])
    hints.set(DecodeHintType.TRY_HARDER, true)

    const reader = new BrowserMultiFormatReader(hints, {
      delayBetweenScanAttempts: 100
    })

    const constraints = {
      audio: false,
      video: {
        facingMode: 'environment',
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
    }

    reader
      .decodeFromConstraints(constraints, videoRef.current ?? undefined, (result, _err, controls) => {
        if (cancelled) return
        controlsRef.current = controls
        if (result) {
          const code = result.getText().replace(/\D/g, '')
          if (code) {
            setStatus('detected')
            controls.stop()
            onDetectedRef.current?.(code)
          }
        }
      })
      .then((controls) => {
        if (cancelled) {
          controls.stop()
          return
        }
        controlsRef.current = controls
        setStatus('scanning')
      })
      .catch((err) => {
        if (cancelled) return
        const message =
          err?.name === 'NotAllowedError' || /permission/i.test(err?.message || '')
            ? 'Camera access is needed to scan a barcode. You can also enter the barcode manually.'
            : 'We could not start the camera. Please enter the barcode manually.'
        setStatus('error')
        setErrorMsg(message)
        onErrorRef.current?.(message)
      })

    return () => {
      cancelled = true
      controlsRef.current?.stop()
    }
  }, [photoOnly])

  // Decode a still photo — sidesteps webcam focus issues for laptops.
  // Tries the browser's native BarcodeDetector first (best on photos),
  // then falls back to ZXing, retrying on an upscaled copy for small barcodes.
  const handlePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoMsg('Reading photo…')
    const url = URL.createObjectURL(file)
    const fail = () =>
      setPhotoMsg('No barcode found in that photo. Try a closer, sharper shot.')
    try {
      const img = new Image()
      img.src = url
      await img.decode()

      // 1) Native BarcodeDetector (Chrome/Edge/Android) — very robust.
      if (window.BarcodeDetector) {
        try {
          const detector = new window.BarcodeDetector({
            formats: ['upc_a', 'upc_e', 'ean_8', 'ean_13', 'code_128', 'code_39']
          })
          const results = await detector.detect(img)
          const native = results?.[0]?.rawValue?.replace(/\D/g, '')
          if (native) {
            setPhotoMsg('')
            onDetectedRef.current?.(native)
            return
          }
        } catch {
          // fall through to ZXing
        }
      }

      // 2) ZXing — try at native size, then 2x upscaled for small barcodes.
      const hints = new Map()
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.EAN_8,
        BarcodeFormat.EAN_13,
        BarcodeFormat.CODE_128,
        BarcodeFormat.CODE_39
      ])
      hints.set(DecodeHintType.TRY_HARDER, true)
      const reader = new BrowserMultiFormatReader(hints)

      const tryDecode = async (src: string) => {
        try {
          const r = await reader.decodeFromImageUrl(src)
          return r.getText().replace(/\D/g, '')
        } catch {
          return ''
        }
      }

      const rotated = (deg: number) => {
        const swap = deg === 90 || deg === 270
        const c = document.createElement('canvas')
        c.width = swap ? img.naturalHeight : img.naturalWidth
        c.height = swap ? img.naturalWidth : img.naturalHeight
        const ctx = c.getContext('2d')
        if (!ctx) throw new Error('canvas_unavailable')
        ctx.translate(c.width / 2, c.height / 2)
        ctx.rotate((deg * Math.PI) / 180)
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2)
        return c.toDataURL('image/png')
      }

      // Phones often shoot the barcode sideways — try each orientation.
      let code = await tryDecode(url)
      for (const deg of [90, 270, 180]) {
        if (code) break
        code = await tryDecode(rotated(deg))
      }

      if (code) {
        setPhotoMsg('')
        onDetectedRef.current?.(code)
      } else {
        fail()
      }
    } catch {
      fail()
    } finally {
      URL.revokeObjectURL(url)
      e.target.value = ''
    }
  }

  return (
    <div className="space-y-3">
      {!photoOnly && (
        <>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className="overflow-hidden rounded-2xl bg-black aspect-[4/3] w-full object-cover"
          />
          {status === 'starting' && (
            <p className="text-center text-sm text-slate-500">Requesting camera…</p>
          )}
          {status === 'scanning' && (
            <p className="text-center text-sm text-slate-500">
              Center the barcode, fill the frame, hold steady ~15–25 cm away.
            </p>
          )}
          {status === 'error' && (
            <p className="text-center text-sm text-red-600">{errorMsg}</p>
          )}
        </>
      )}
      <div className="text-center">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handlePhoto}
        />
        <button
          type="button"
          className="text-sm font-medium text-brand hover:underline"
          onClick={() => fileInputRef.current?.click()}
        >
          Scan from photo
        </button>
        {photoMsg && <p className="mt-1 text-sm text-slate-500">{photoMsg}</p>}
      </div>
    </div>
  )
}
