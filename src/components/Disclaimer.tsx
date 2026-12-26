export default function Disclaimer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <p className="text-xs text-slate-500 leading-relaxed">
        SafeBite is a screening tool, not a guarantee a food is safe. Always read
        the physical package label before eating.
      </p>
    )
  }
  return (
    <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 leading-relaxed">
      <strong className="font-semibold">Important: </strong>
      SafeBite helps identify possible allergens based on available product and
      ingredient data. Product information may be incomplete, outdated, or
      different from your physical package. Always read the package label before
      eating. This tool does not provide medical advice and cannot guarantee that
      a product is safe.
    </div>
  )
}
