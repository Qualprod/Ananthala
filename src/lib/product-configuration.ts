type SizeLabel = "Single" | "Queen" | "King" | "Double"

interface LegacyVariantInput {
  id?: string
  sizeVariantId?: string
  fabricVariantId?: string
  sku?: string
  fabric?: string
  imageUrls?: string[]
}

export interface ProductConfiguration {
  sizeVariants: Array<{
    sizeVariantId: string
    sizeLabel: SizeLabel
    weight: number
    length: number
    width: number
    height: number
    basePrice: number
  }>
  fabricVariants: Array<{
    fabricVariantId: string
    fabric: string
    extraCost: number
  }>
  inventory: Array<{
    sizeVariantId: string
    fabricVariantId: string
    sku: string
    stock: number
  }>
  customSizeUnitCost: number
  variants: Array<{
    id: string
    sizeVariantId: string
    fabricVariantId: string
    sku: string
    sizeLabel: SizeLabel
    weight: number
    length: number
    width: number
    height: number
    fabric: string
    price: number
    stock: number
    imageUrls: string[]
  }>
}

function parseArray(value: string | null, field: string): unknown[] {
  if (value === null) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error(`Invalid ${field} data format`)
  }
  if (!Array.isArray(parsed)) throw new Error(`${field} must be an array`)
  return parsed
}

function parseNumber(value: unknown, field: string): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) throw new Error(`${field} must be a valid number`)
  return parsed
}

export function parseProductConfiguration(
  sizeVariantsJson: string | null,
  fabricVariantsJson: string | null,
  inventoryJson: string | null,
  customSizeUnitCostRaw: string | null,
  legacyVariants: LegacyVariantInput[],
): ProductConfiguration | null {
  if (
    sizeVariantsJson === null &&
    fabricVariantsJson === null &&
    inventoryJson === null &&
    customSizeUnitCostRaw === null
  ) {
    return null
  }

  const rawSizes = parseArray(sizeVariantsJson, "Size variants")
  const rawFabrics = parseArray(fabricVariantsJson, "Fabric variants")
  const rawInventory = parseArray(inventoryJson, "Inventory")

  const sizeVariants = rawSizes.map((value, index) => {
    const row = value as Record<string, unknown>
    const sizeVariantId = String(row.sizeVariantId || "").trim()
    const sizeLabel = String(row.sizeLabel || "") as SizeLabel
    const weight = parseNumber(row.weight, `Size ${index + 1} weight`)
    const length = parseNumber(row.length, `Size ${index + 1} length`)
    const width = parseNumber(row.width, `Size ${index + 1} breadth`)
    const height = parseNumber(row.height, `Size ${index + 1} height`)
    const basePrice = parseNumber(row.basePrice, `Size ${index + 1} base price`)

    if (!sizeVariantId || !["Single", "Queen", "King", "Double"].includes(sizeLabel)) {
      throw new Error(`Size ${index + 1} requires an ID and valid size category`)
    }
    if (weight <= 0) throw new Error(`Size ${index + 1} weight must be greater than zero kg`)
    if (length < 60 || length > 90 || width < 20 || width > 90 || height < 4 || height > 10) {
      throw new Error(`Size ${index + 1} dimensions must be Length 60-90 in, Breadth 20-90 in, and Height 4-10 in`)
    }
    if (basePrice < 0) throw new Error(`Size ${index + 1} base price cannot be negative`)

    return { sizeVariantId, sizeLabel, weight, length, width, height, basePrice }
  })

  const fabricVariants = rawFabrics.map((value, index) => {
    const row = value as Record<string, unknown>
    const fabricVariantId = String(row.fabricVariantId || "").trim()
    const fabric = String(row.fabric || "").trim()
    const extraCost = parseNumber(row.extraCost, `Fabric ${index + 1} extra cost`)
    if (!fabricVariantId || !fabric) throw new Error(`Fabric ${index + 1} requires an ID and selection`)
    if (extraCost < 0) throw new Error(`Fabric ${index + 1} extra cost cannot be negative`)
    return { fabricVariantId, fabric, extraCost }
  })

  const ensureUnique = (values: string[], label: string) => {
    if (new Set(values).size !== values.length) throw new Error(`${label} must be unique`)
  }
  ensureUnique(sizeVariants.map((entry) => entry.sizeVariantId), "Size variant IDs")
  ensureUnique(
    sizeVariants.map((entry) => `${entry.sizeLabel}:${entry.length}:${entry.width}:${entry.height}`),
    "Size category and dimension combinations",
  )
  ensureUnique(fabricVariants.map((entry) => entry.fabricVariantId), "Fabric variant IDs")
  ensureUnique(fabricVariants.map((entry) => entry.fabric), "Fabric selections")

  const inventory = rawInventory.map((value, index) => {
    const row = value as Record<string, unknown>
    const sizeVariantId = String(row.sizeVariantId || "").trim()
    const fabricVariantId = String(row.fabricVariantId || "").trim()
    const sku = String(row.sku || "").trim()
    const stock = parseNumber(row.stock, `Inventory row ${index + 1} stock`)
    if (!sku) throw new Error(`Inventory row ${index + 1} requires a SKU`)
    if (!Number.isInteger(stock) || stock < 0) throw new Error(`Inventory row ${index + 1} stock must be a non-negative whole number`)
    if (!sizeVariants.some((entry) => entry.sizeVariantId === sizeVariantId)) {
      throw new Error(`Inventory row ${index + 1} references an unknown size`)
    }
    if (!fabricVariants.some((entry) => entry.fabricVariantId === fabricVariantId)) {
      throw new Error(`Inventory row ${index + 1} references an unknown fabric`)
    }
    return { sizeVariantId, fabricVariantId, sku, stock }
  })
  ensureUnique(inventory.map((entry) => `${entry.sizeVariantId}::${entry.fabricVariantId}`), "Inventory combinations")
  ensureUnique(inventory.map((entry) => entry.sku), "SKUs")

  if (sizeVariants.length && fabricVariants.length) {
    const expectedCount = sizeVariants.length * fabricVariants.length
    if (inventory.length !== expectedCount) {
      throw new Error("Provide stock and SKU for every size and fabric combination")
    }
  } else if (inventory.length > 0) {
    throw new Error("Inventory requires at least one size and one fabric variant")
  }

  const customSizeUnitCost = customSizeUnitCostRaw === null || customSizeUnitCostRaw.trim() === ""
    ? 0
    : parseNumber(customSizeUnitCostRaw, "Custom size unit cost")
  if (customSizeUnitCost < 0) throw new Error("Custom size unit cost cannot be negative")

  const variants = sizeVariants.flatMap((size) =>
    fabricVariants.map((fabric) => {
      const stockRecord = inventory.find(
        (entry) => entry.sizeVariantId === size.sizeVariantId && entry.fabricVariantId === fabric.fabricVariantId,
      )
      const imageSource = legacyVariants.find(
        (variant) =>
          variant.fabricVariantId === fabric.fabricVariantId ||
          variant.fabric === fabric.fabric,
      )
      const imageUrls = Array.isArray(imageSource?.imageUrls)
        ? Array.from(new Set(imageSource.imageUrls.filter((url) => typeof url === "string" && url.trim()))).slice(0, 6)
        : []
      return {
        id: `${size.sizeVariantId}-${fabric.fabricVariantId}`,
        sizeVariantId: size.sizeVariantId,
        fabricVariantId: fabric.fabricVariantId,
        sku: stockRecord?.sku || "",
        sizeLabel: size.sizeLabel,
        weight: size.weight,
        length: size.length,
        width: size.width,
        height: size.height,
        fabric: fabric.fabric,
        price: size.basePrice + fabric.extraCost,
        stock: stockRecord?.stock ?? 0,
        imageUrls,
      }
    }),
  )

  return { sizeVariants, fabricVariants, inventory, customSizeUnitCost, variants }
}
