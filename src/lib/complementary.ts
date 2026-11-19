/**
 * Helpers for complimentary (free) products attached to a cart / order line.
 * Display-only: the freebie's "worth" is shown and then discounted 1:1,
 * so it never changes what the customer pays.
 */

/** Same rule as /api/products/[id]/complementary `basePrice` (first variant), falling back to hamper price. */
export function getComplementaryUnitPrice(product: unknown): number {
  const p = (product || {}) as { variants?: Array<{ price?: unknown }>; hamperPrice?: unknown }
  const variantPrice = Number(p.variants?.[0]?.price)
  if (Number.isFinite(variantPrice) && variantPrice > 0) return variantPrice
  const hamperPrice = Number(p.hamperPrice)
  if (Number.isFinite(hamperPrice) && hamperPrice > 0) return hamperPrice
  return 0
}

/** Returns a positive finite number or undefined. */
export function toComplementaryPrice(value: unknown): number | undefined {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

export function formatComplementaryAmount(value: number): string {
  return value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
