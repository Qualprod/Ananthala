export interface OrderLineItemData {
  productId?: string | number
  productName: string
  productImage?: string
  productSlug?: string
  quantity: number
  price: number
  size?: string
  sizeLabel?: string
  dimensions?: { length: number; width: number; height: number }
  fabric?: string
  fabricId?: string
  fabricExtraCost?: number
  sku?: string
  isCustomSize?: boolean
  productColor?: string
  complementaryItems?: OrderComplementaryItem[]
}

export interface OrderComplementaryItem {
  productId?: string
  name: string
  image?: string
  quantity?: number
  /** Unit worth of the free product (display only) */
  originalPrice?: number
}

export function formatSizeForDisplay(size?: string): string | undefined {
  if (!size) return size

  const legacyDimensions = size.match(
    /^(.*?)(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*cm\s*(\)?)$/i,
  )
  if (!legacyDimensions) return size

  const formatInches = (centimeters: string) => {
    const inches = Number(centimeters) / 2.54
    return `${Number(inches.toFixed(1))}"`
  }
  const [, prefix, length, width, height, closingParen] = legacyDimensions
  return `${prefix}${formatInches(length)} × ${formatInches(width)} × ${formatInches(height)}${closingParen}`
}

/** Freebies saved on an order line (tolerates both order + cart shapes). */
export function normalizeComplementaryItems(raw: unknown): OrderComplementaryItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((comp) => comp && typeof comp === "object")
    .map((comp) => {
      const row = comp as Record<string, unknown>
      const qty = Number(row.quantity)
      const id = row.productId ?? row.id
      return {
        productId: id != null && String(id).trim() ? String(id) : undefined,
        name: typeof row.name === "string" && row.name.trim() ? row.name : "Free gift",
        image: typeof row.image === "string" && row.image.trim() ? row.image : undefined,
        quantity: Number.isFinite(qty) && qty > 0 ? qty : undefined,
        originalPrice:
          Number.isFinite(Number(row.originalPrice)) && Number(row.originalPrice) > 0
            ? Number(row.originalPrice)
            : undefined,
      }
    })
}

/** Cart line ids are often composite; product pages use the 24-char Mongo id when present. */
export function resolveOrderItemProductId(
  item: Pick<OrderLineItemData, "productId"> & { id?: string | number },
): string | null {
  const candidates = [item.productId, item.id]
    .filter((value) => value != null)
    .map((value) => String(value).trim())
    .filter(Boolean)

  for (const candidate of candidates) {
    if (/^[a-f0-9]{24}$/i.test(candidate)) return candidate
    const embeddedId = candidate.match(/[a-f0-9]{24}/i)?.[0]
    if (embeddedId) return embeddedId
  }

  return null
}

export function getOrderItemProductHref(item: Pick<OrderLineItemData, "productId" | "productSlug"> & { id?: string | number }): string | null {
  const id = resolveOrderItemProductId(item) ?? ""
  if (id) return `/product/${id}`
  const slug = item.productSlug?.trim()
  if (slug) return `/product/${slug}`
  return null
}

export function formatOrderItemSpecs(item: Pick<OrderLineItemData, "size" | "fabric" | "productColor">): string {
  return [formatSizeForDisplay(item.size), item.fabric, item.productColor].filter(Boolean).join(" • ")
}

export function normalizeOrderLineItem(raw: unknown): OrderLineItemData & { id?: string } {
  const item = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}

  const price = Number(item.price)
  const quantity = Number(item.quantity)

  return {
    id: item.id != null ? String(item.id) : item._id != null ? String(item._id) : undefined,
    productId: item.productId != null ? String(item.productId) : undefined,
    productName: String(item.productName ?? item.name ?? "Product"),
    productImage: typeof item.productImage === "string" ? item.productImage : typeof item.image === "string" ? item.image : undefined,
    productSlug: typeof item.productSlug === "string" ? item.productSlug : typeof item.slug === "string" ? item.slug : undefined,
    quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
    price: Number.isFinite(price) ? price : 0,
    size: item.size != null ? String(item.size) : undefined,
    sizeLabel: item.sizeLabel != null ? String(item.sizeLabel) : undefined,
    dimensions:
      item.dimensions && typeof item.dimensions === "object"
        ? {
            length: Number((item.dimensions as Record<string, unknown>).length),
            width: Number((item.dimensions as Record<string, unknown>).width),
            height: Number((item.dimensions as Record<string, unknown>).height),
          }
        : undefined,
    fabric: item.fabric != null ? String(item.fabric) : undefined,
    fabricId: item.fabricId != null ? String(item.fabricId) : undefined,
    fabricExtraCost: Number.isFinite(Number(item.fabricExtraCost)) ? Number(item.fabricExtraCost) : undefined,
    sku: item.sku != null ? String(item.sku) : undefined,
    isCustomSize: item.isCustomSize === true,
    productColor: item.productColor != null ? String(item.productColor) : undefined,
    complementaryItems: normalizeComplementaryItems(item.complementaryItems),
  }
}

export function getOrderItemProductUrl(
  item: Pick<OrderLineItemData, "productId" | "productSlug">,
  baseUrl: string,
): string | null {
  const href = getOrderItemProductHref(item)
  if (!href) return null
  return `${baseUrl.replace(/\/$/, "")}${href}`
}
