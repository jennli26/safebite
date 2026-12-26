import { Link } from 'react-router-dom'
import ProfileSelector from '../components/ProfileSelector.tsx'
import Disclaimer from '../components/Disclaimer.tsx'

export default function HomePage() {
  return (
    <div className="space-y-5">
      <section className="text-center space-y-2">
        <h1 className="text-2xl font-bold leading-tight">
          Scan packaged food barcodes to check for possible allergens.
        </h1>
        <p className="text-slate-600 text-sm">
          SafeBite looks up the product, compares ingredients against your allergy
          profile, and shows a risk result. It is a screening tool, not a guarantee
          of safety.
        </p>
      </section>

      <ProfileSelector />

      <Link to="/scan" className="btn-primary w-full text-lg py-4">
        📷 Scan Barcode
      </Link>

      <div className="grid grid-cols-1 gap-2">
        <Link to="/scan?manual=1" className="btn-secondary w-full">
          ⌨️ Enter Barcode Manually
        </Link>
        <Link to="/manual" className="btn-secondary w-full">
          📝 Scan / Enter Ingredient Label Instead
        </Link>
      </div>

      <Disclaimer />
    </div>
  )
}
