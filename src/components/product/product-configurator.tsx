"use client"

import { useState, useMemo, useEffect } from "react"
import Image from "next/image"
import { Loader2, ShoppingCart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { type CartItem } from "@/components/cart/cart-drawer"
import type { ProductDetail } from "@/data/product-details"
import { useFabrics } from "@/hooks/use-fabrics"
import { MagnifyImage } from "@/components/product/MagnifyImage"
import { ProductImageViewerModal } from "@/components/product/product-image-viewer-modal"
import ComplementaryProductsModal from "@/components/product/complementary-products-modal"
import { getComplementaryUnitPrice } from "@/lib/complementary"
import { isMattressCategory } from "@/lib/product-configuration"

interface ApiProductVariant {
  variantId?: string
  sizeVariantId?: string
  fabricVariantId?: string
  sku?: string
  sizeLabel?: string
  weight: number
  length: number
  width: number
  height: number
  fabric: string
  price: number
  stock: number
  imageUrls?: string[]
}

interface ApiSizeVariant {
  sizeVariantId: string
  sizeLabel: string
  weight: number
  length: number
  width: number
  height: number
  basePrice: number
}

interface ApiFabricVariant {
  fabricVariantId: string
  fabric: string
  extraCost: number
  basePrice?: number
  sku?: string
  stock?: number
}

interface ApiInventory {
  sizeVariantId: string
  fabricVariantId: string
  sku: string
  stock: number
}

interface ProductConfiguratorProps {
  productId?: string
  product: ProductDetail
  variants?: ApiProductVariant[]
  sizeVariants?: ApiSizeVariant[]
  fabricVariants?: ApiFabricVariant[]
  inventory?: ApiInventory[]
  customSizeUnitCost?: number
  onAddToCart: (item: CartItem) => void
  isAddingToCart: boolean
  showColorConfigurator?: boolean
}

export function ProductConfigurator({
  productId,
  product,
  variants = [],
  sizeVariants = [],
  fabricVariants = [],
  inventory = [],
  customSizeUnitCost = 0,
  onAddToCart,
  isAddingToCart,
  showColorConfigurator = true,
}: ProductConfiguratorProps) {
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const [useCustomDimensions, setUseCustomDimensions] = useState(false)
  const [customLength, setCustomLength] = useState("")
  const [customWidth, setCustomWidth] = useState("")
  const [customHeight, setCustomHeight] = useState("")
  const [selectedSizeCategory, setSelectedSizeCategory] = useState("")
  const [selectedSizeVariantId, setSelectedSizeVariantId] = useState("")
  const [selectedFabric, setSelectedFabric] = useState("")
  const [quantity, setQuantity] = useState(1)
  const [showComplementaryModal, setShowComplementaryModal] = useState(false)
  const [pendingCartItem, setPendingCartItem] = useState<CartItem | null>(null)
  const [isLoadingComplementary, setIsLoadingComplementary] = useState(false)
  const [isImageViewerOpen, setIsImageViewerOpen] = useState(false)
  const dynamicFabrics = useFabrics()
  const [variantImageCache, setVariantImageCache] = useState<Record<string, string[]>>({})
  const [lazyVariantImages, setLazyVariantImages] = useState<string[] | null>(null)

  const hasCustomSizeUnitCost = Number.isFinite(Number(customSizeUnitCost)) && Number(customSizeUnitCost) > 0
  const isMattressProduct = isMattressCategory(product.category)

  useEffect(() => {
    if ((!isMattressProduct || !hasCustomSizeUnitCost) && useCustomDimensions) {
      setUseCustomDimensions(false)
    }
  }, [hasCustomSizeUnitCost, isMattressProduct, useCustomDimensions])

  const productImages = product.images?.length ? product.images : ["/placeholder.svg"]
  const customSizeLabel = `${customLength || "-"}" × ${customWidth || "-"}" × ${customHeight || "-"}"`
  const hasCustomDimensions = Boolean(customLength && customWidth && customHeight)
  const standardSizeVariants = useMemo(() => {
    if (sizeVariants.length) {
      return sizeVariants
        .map((variant) => ({ ...variant, sizeLabel: variant.sizeLabel.trim() }))
        .filter((variant) => variant.sizeLabel && variant.sizeLabel !== "Custom")
    }
    const seen = new Set<string>()
    return variants.flatMap((variant, index) => {
      const sizeLabel = variant.sizeLabel?.trim()
      if (!sizeLabel || sizeLabel === "Custom") return []
      const key = `${sizeLabel}:${variant.length}:${variant.width}:${variant.height}`
      if (seen.has(key)) return []
      seen.add(key)
      return [{
        sizeVariantId: variant.sizeVariantId || `${key}:${index}`,
        sizeLabel,
        weight: variant.weight,
        length: variant.length,
        width: variant.width,
        height: variant.height,
        basePrice: variant.price,
      }]
    })
  }, [sizeVariants, variants])
  const sizeCategories = useMemo(
    () => Array.from(new Set(standardSizeVariants.map((variant) => variant.sizeLabel.trim()).filter(Boolean))),
    [standardSizeVariants],
  )
  const selectedSizeVariant = standardSizeVariants.find((variant) => variant.sizeVariantId === selectedSizeVariantId)
  const matchingVariants = selectedSizeVariant
    ? variants.filter((variant) =>
        variant.length === selectedSizeVariant.length &&
        variant.width === selectedSizeVariant.width &&
        variant.height === selectedSizeVariant.height &&
        (!variant.sizeLabel || variant.sizeLabel === selectedSizeVariant.sizeLabel),
      )
    : []
  const availableFabricVariants = useMemo<ApiFabricVariant[]>(() => {
    if (fabricVariants.length) {
      if (useCustomDimensions || !selectedSizeVariant) return fabricVariants
      return fabricVariants.filter((fabric) =>
        inventory.some((entry) => entry.sizeVariantId === selectedSizeVariant.sizeVariantId && entry.fabricVariantId === fabric.fabricVariantId),
      )
    }
    const source = useCustomDimensions || !selectedSizeVariant ? variants : matchingVariants
    return Array.from(new Map(source.filter((variant) => variant.fabric).map((variant) => [
      variant.fabricVariantId || variant.fabric,
      {
        fabricVariantId: variant.fabricVariantId || variant.fabric,
        fabric: variant.fabric,
        extraCost: 0,
      },
    ])).values())
  }, [fabricVariants, useCustomDimensions, selectedSizeVariant, inventory, variants, matchingVariants])

  const availableFabrics = useMemo(() => {
    return availableFabricVariants
      .map((fabric) => fabric.fabric)
      .filter((fabricId) => dynamicFabrics.some((fabric) => fabric.id === fabricId))
  }, [availableFabricVariants, dynamicFabrics])
  const selectedFabricVariant = availableFabricVariants.find((fabric) => fabric.fabric === selectedFabric)
  const selectedFabricRecord = dynamicFabrics.find((fabric) => fabric.id === selectedFabric)
  const rawCostPerSqMeter = Number(selectedFabricRecord?.costPerSqMeter ?? 0)
  const costPerSqMeter = Number.isFinite(rawCostPerSqMeter) && rawCostPerSqMeter >= 0
    ? rawCostPerSqMeter
    : 0
  const selectedVariant = useMemo(() => {
    if (!selectedSizeVariant || !selectedFabric) return null
    return matchingVariants.find((variant) => variant.fabric === selectedFabric) || null
  }, [selectedSizeVariant, selectedFabric, matchingVariants])

  const fallbackVariantByFabric = useMemo(() => {
    if (!selectedFabric || !variants.length) return null
    return variants.find((v) => v.fabric === selectedFabric) || null
  }, [selectedFabric, variants])

  const variantImageKey = useMemo(() => {
    if (!selectedFabric) return ""
    const sizeKey = selectedSizeVariant
      ? `${selectedSizeVariant.length}x${selectedSizeVariant.width}x${selectedSizeVariant.height}`
      : "any-size"
    return `${selectedFabric}::${sizeKey}`
  }, [selectedFabric, selectedSizeVariant])

  const activeImages = useMemo(() => {
    const combinedImages = [
      ...(selectedFabricRecord?.image?.trim() ? [selectedFabricRecord.image] : []),
      ...(product.images || []),
      ...(lazyVariantImages?.length
        ? lazyVariantImages
        : selectedVariant?.imageUrls?.length
          ? selectedVariant.imageUrls
          : fallbackVariantByFabric?.imageUrls || []),
    ]
    const uniqueImages = Array.from(
      new Set(combinedImages.filter((image) => typeof image === "string" && !!image.trim())),
    )
    return uniqueImages.length > 0 ? uniqueImages : ["/placeholder.svg"]
  }, [
    selectedFabricRecord?.image,
    product.images,
    lazyVariantImages,
    selectedVariant?.imageUrls,
    fallbackVariantByFabric?.imageUrls,
  ])

  useEffect(() => {
    if (!isMattressProduct) {
      setSelectedSizeCategory("")
      setSelectedSizeVariantId("")
      return
    }
    const category = sizeCategories.includes(selectedSizeCategory)
      ? selectedSizeCategory
      : sizeCategories[0] || ""
    const firstSize = standardSizeVariants.find((size) => size.sizeLabel === category)
    if (category !== selectedSizeCategory) setSelectedSizeCategory(category)
    if (!standardSizeVariants.some((size) => size.sizeVariantId === selectedSizeVariantId && size.sizeLabel === category)) {
      setSelectedSizeVariantId(firstSize?.sizeVariantId || "")
    }
  }, [isMattressProduct, sizeCategories, standardSizeVariants, selectedSizeCategory, selectedSizeVariantId])

  useEffect(() => {
    if (selectedFabric && !availableFabrics.includes(selectedFabric)) {
      setSelectedFabric("")
    } else if (!selectedFabric && availableFabrics.length > 0) {
      setSelectedFabric(availableFabrics[0])
    }
  }, [availableFabrics, selectedFabric])

  useEffect(() => {
    setSelectedImageIndex(0)
  }, [selectedFabric, activeImages])

  useEffect(() => {
    if (!productId || !selectedFabric || !variantImageKey) {
      setLazyVariantImages(null)
      return
    }

    const cachedImages = variantImageCache[variantImageKey]
    if (cachedImages && cachedImages.length > 0) {
      setLazyVariantImages(cachedImages)
      return
    }

    let isMounted = true
    const params = new URLSearchParams()
    params.set("fabric", selectedFabric)
    if (selectedSizeVariant) {
      params.set("length", String(selectedSizeVariant.length))
      params.set("width", String(selectedSizeVariant.width))
      params.set("height", String(selectedSizeVariant.height))
    }

    const fetchVariantImages = async () => {
      try {
        const response = await fetch(`/api/products/${productId}/variant-images?${params.toString()}`)
        const data = await response.json()
        if (!isMounted || !response.ok || !data?.success) return
        const fetchedImages = Array.isArray(data.imageUrls)
          ? data.imageUrls.filter((url: unknown) => typeof url === "string" && !!url.trim())
          : []
        if (fetchedImages.length === 0) return
        setVariantImageCache((prev) => ({ ...prev, [variantImageKey]: fetchedImages }))
        setLazyVariantImages(fetchedImages)
      } catch (error) {
        console.error("[v0] Error fetching variant images:", error)
      }
    }

    fetchVariantImages()

    return () => {
      isMounted = false
    }
  }, [productId, selectedFabric, selectedSizeVariant, variantImageKey, variantImageCache])

  const customDimensionsValid =
    Number(customLength) >= 60 && Number(customLength) <= 90 &&
    Number(customWidth) >= 20 && Number(customWidth) <= 90 &&
    Number(customHeight) >= 4 && Number(customHeight) <= 10
  const pricingLength = useCustomDimensions
    ? Number(customLength)
    : Number(selectedSizeVariant?.length || 0)
  const pricingWidth = useCustomDimensions
    ? Number(customWidth)
    : Number(selectedSizeVariant?.width || 0)
  const areaInSqMeters = (pricingLength * pricingWidth) / 1550
  const calculatedFabricExtraCost = Math.round(areaInSqMeters * costPerSqMeter)
  const inventorySelection = inventory.find(
    (entry) => entry.sizeVariantId === selectedSizeVariantId && entry.fabricVariantId === selectedFabricVariant?.fabricVariantId,
  )
  const customPrice = hasCustomSizeUnitCost && customDimensionsValid
    ? Number(customLength) * Number(customWidth) * Number(customHeight) * Number(customSizeUnitCost) + calculatedFabricExtraCost
    : 0
  const price = isMattressProduct
    ? useCustomDimensions
      ? customPrice
      : selectedSizeVariant
        ? Number(
            sizeVariants.length > 0 && fabricVariants.length > 0
              ? selectedSizeVariant.basePrice
              : selectedVariant?.price ?? selectedSizeVariant.basePrice,
          ) + calculatedFabricExtraCost
        : 0
    : Number(
        selectedFabricVariant?.basePrice ??
          selectedVariant?.price ??
          fallbackVariantByFabric?.price ??
          product.price,
      )
  const selectedStock = useCustomDimensions
    ? undefined
    : isMattressProduct
      ? inventorySelection?.stock ?? selectedVariant?.stock
      : selectedFabricVariant?.stock ?? fallbackVariantByFabric?.stock
  const hasSufficientStock = selectedStock === undefined || selectedStock >= quantity
  const canAddToCart =
    (isMattressProduct
      ? useCustomDimensions
        ? hasCustomSizeUnitCost && customDimensionsValid
        : Boolean(selectedSizeVariant)
      : Number.isFinite(price) && price >= 0) &&
    Boolean(selectedFabricVariant) &&
    hasSufficientStock
  const totalPrice = price * quantity

  const handleAddToCart = async () => {
    if (!canAddToCart) return

    const finalSizeVariant = useCustomDimensions ? null : selectedSizeVariant
    const finalSize = !isMattressProduct
      ? "Standard"
      : useCustomDimensions
        ? `Custom (${customSizeLabel})`
        : `${finalSizeVariant?.sizeLabel || ""} (${finalSizeVariant?.length}" × ${finalSizeVariant?.width}" × ${finalSizeVariant?.height}")`
    const fabricRecord = dynamicFabrics.find((fabric) => fabric.id === selectedFabric)
    const displayFabric = fabricRecord
      ? fabricRecord.displayName || `${fabricRecord.name || "Fabric"} - ${fabricRecord.fabricColour || fabricRecord.name || "Colour"}`
      : `Fabric - ${selectedFabric}`
    const item: CartItem = {
      id: `${product.id}-${finalSize}-${Date.now()}`,
      productId: String(product.id),
      name: product.name,
      image: productImages[0],
      size: finalSize,
      sizeLabel: !isMattressProduct ? "Standard" : finalSizeVariant?.sizeLabel || "Custom",
      ...(isMattressProduct
        ? {
            dimensions: {
              length: useCustomDimensions ? Number(customLength) : Number(finalSizeVariant?.length),
              width: useCustomDimensions ? Number(customWidth) : Number(finalSizeVariant?.width),
              height: useCustomDimensions ? Number(customHeight) : Number(finalSizeVariant?.height),
            },
          }
        : {}),
      fabric: displayFabric,
      fabricId: selectedFabric,
      sku: inventorySelection?.sku || selectedVariant?.sku || selectedFabricVariant?.sku || fallbackVariantByFabric?.sku,
      fabricExtraCost: isMattressProduct ? calculatedFabricExtraCost : 0,
      isCustomSize: useCustomDimensions,
      quantity,
      price,
    }
    
    // Check if product has complementary items available
    try {
      setIsLoadingComplementary(true)
      const response = await fetch(`/api/products/${product.id}/complementary`)
      const data = await response.json()
      
      // Only show modal if there are complementary products available
      if (data.success && data.complementaryProducts && data.complementaryProducts.length > 0) {
        // Has complementary products - show modal for selection
        setPendingCartItem(item)
        setShowComplementaryModal(true)
      } else {
        // No complementary products - add directly to cart without modal
        onAddToCart(item)
      }
    } catch (error) {
      console.error("[v0] Error checking complementary products:", error)
      // On error, add directly to cart without waiting
      onAddToCart(item)
    } finally {
      setIsLoadingComplementary(false)
    }
  }

  const handleComplementaryProductsConfirm = async (selectedComplementaryIds: string[]) => {
    if (!pendingCartItem) return

    let complementaryItems: any[] = []

    // Fetch the complementary products details if any are selected
    if (selectedComplementaryIds.length > 0) {
      try {
        // Fetch details for each complementary product
        const productPromises = selectedComplementaryIds.map((id) =>
          fetch(`/api/products/${id}`).then((res) => res.json())
        )
        const productResponses = await Promise.all(productPromises)

        complementaryItems = productResponses
          .filter((res) => res.success && res.product)
          .map((res) => ({
            id: res.product._id,
            name: res.product.productTitle,
            image: res.product.primaryImage || res.product.imageUrls?.[0] || null,
            // Worth of the freebie (display only – shown then fully discounted at checkout)
            originalPrice: getComplementaryUnitPrice(res.product) || undefined,
          }))
      } catch (error) {
        console.error("[v0] Error fetching complementary product details:", error)
        // Still add to cart even if we couldn't fetch all details
        complementaryItems = selectedComplementaryIds.map((id) => ({
          id,
          name: undefined,
          image: undefined,
        }))
      }
    }

    // Add the item to cart with complementary items
    const itemToAdd: CartItem = {
      ...pendingCartItem,
      complementaryItems: complementaryItems.length > 0 ? complementaryItems : undefined,
    }
    
    onAddToCart(itemToAdd)

    // Close modal and reset
    setShowComplementaryModal(false)
    setPendingCartItem(null)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      <div className="lg:col-span-8">
        <div className="p-6 bg-white border-2 border-[#EED9C4]">

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-4">
              <div className="cursor-pointer" onClick={() => setIsImageViewerOpen(true)}>
                <MagnifyImage
                  src={activeImages[selectedImageIndex] || "/placeholder.svg"}
                  alt={product.name}
                  className="rounded-lg bg-gray-50"
                  enableHoverZoom={false}
                  enableMobileTapZoom={false}
                  showMobileHint={false}
                />
              </div>

              {activeImages.length > 1 && (
                <div className="grid grid-cols-5 gap-2 max-w-[320px] sm:max-w-[360px]">
                  {activeImages.map((image, index) => (
                    <button
                      key={`${image}-${index}`}
                      onClick={() => setSelectedImageIndex(index)}
                      type="button"
                      className={`relative aspect-square overflow-hidden border-2 transition-all cursor-pointer hover:opacity-80 ${
                        selectedImageIndex === index
                          ? "border-[#EED9C4] opacity-100"
                          : "border-transparent opacity-60"
                      }`}
                    >
                      <Image
                        src={image}
                        alt={`${product.name} view ${index + 1}`}
                        fill
                        className="object-cover pointer-events-none"
                        unoptimized
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-3xl font-medium text-foreground mb-3">{product.name}</h3>
              {isMattressProduct && (
                <h4 className="text-2xl font-medium text-foreground mb-4">Dimensions</h4>
              )}
              <div className="space-y-6">
                {isMattressProduct && (
                  <>
                    <div>
                      <label className="text-base font-medium text-foreground mb-2 block">Size</label>
                      <div className="flex flex-wrap gap-2">
                        {[
                          ...sizeCategories,
                          ...(hasCustomSizeUnitCost ? ["Custom"] : []),
                        ].map((sizeLabel) => {
                          const isCustom = sizeLabel === "Custom"
                          const isSelected = isCustom
                            ? useCustomDimensions
                            : !useCustomDimensions && selectedSizeCategory === sizeLabel
                          return (
                            <button
                              key={sizeLabel}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => {
                                if (isCustom) {
                                  setUseCustomDimensions(true)
                                  return
                                }
                                const firstSize = standardSizeVariants.find((size) => size.sizeLabel === sizeLabel)
                                setUseCustomDimensions(false)
                                setSelectedSizeCategory(sizeLabel)
                                setSelectedSizeVariantId(firstSize?.sizeVariantId || "")
                              }}
                              className={`px-4 py-2 border rounded text-sm font-medium transition-colors ${
                                isSelected
                                  ? "border-[#8B5A3C] bg-[#EED9C4] text-foreground"
                                  : "border-[#D9CFC7] bg-white text-foreground/80 hover:bg-[#F5F1ED]"
                              }`}
                            >
                              {sizeLabel}
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <div>
                      {!useCustomDimensions ? (
                        <>
                          <label className="text-base font-medium text-foreground mb-2 block">Dimensions (L × B × H)</label>
                          <div className="flex flex-wrap gap-2">
                            {standardSizeVariants
                              .filter((size) => size.sizeLabel === selectedSizeCategory)
                              .filter((size, index, list) =>
                                list.findIndex((entry) =>
                                  entry.length === size.length && entry.width === size.width && entry.height === size.height,
                                ) === index,
                              )
                              .map((size) => (
                                <button
                                  key={size.sizeVariantId}
                                  type="button"
                                  aria-pressed={selectedSizeVariantId === size.sizeVariantId}
                                  onClick={() => setSelectedSizeVariantId(size.sizeVariantId)}
                                  className={`px-3 py-2 border rounded text-sm transition-colors ${
                                    selectedSizeVariantId === size.sizeVariantId
                                      ? "border-[#8B5A3C] bg-[#EED9C4] text-foreground"
                                      : "border-[#D9CFC7] bg-white text-foreground/80 hover:bg-[#F5F1ED]"
                                  }`}
                                >
                                  {size.length}&quot; × {size.width}&quot; × {size.height}&quot;
                                </button>
                              ))}
                          </div>
                        </>
                      ) : (
                        <>
                          <label className="text-base font-medium text-foreground mb-2 block">Custom Dimensions (in)</label>
                          <div className="grid grid-cols-3 gap-3">
                            <Input
                              type="number"
                              min="60"
                              max="90"
                              step="0.1"
                              value={customLength}
                              onChange={(event) => setCustomLength(event.target.value)}
                              placeholder="Length"
                              aria-label="Custom length in inches"
                            />
                            <Input
                              type="number"
                              min="20"
                              max="90"
                              step="0.1"
                              value={customWidth}
                              onChange={(event) => setCustomWidth(event.target.value)}
                              placeholder="Breadth"
                              aria-label="Custom breadth in inches"
                            />
                            <Input
                              type="number"
                              min="4"
                              max="10"
                              step="0.1"
                              value={customHeight}
                              onChange={(event) => setCustomHeight(event.target.value)}
                              placeholder="Height"
                              aria-label="Custom height in inches"
                            />
                          </div>
                          <p className="mt-2 text-xs text-foreground/70">Length 60-90 in, Breadth 20-90 in, Height 4-10 in.</p>
                          {hasCustomDimensions && !customDimensionsValid && (
                            <p className="mt-1 text-sm text-red-600">Enter dimensions within the allowed ranges.</p>
                          )}
                          {customDimensionsValid && (
                            <p className="mt-2 text-sm font-medium text-foreground">
                              Custom price: ₹{customPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}

                {availableFabrics.length > 0 && (
                  <div>
                    <label className="text-base font-medium text-foreground mb-2 block">Fabric</label>
                    <Select value={selectedFabric || undefined} onValueChange={setSelectedFabric}>
                      <SelectTrigger className="w-full text-foreground ">
                        <SelectValue placeholder="Select fabric" />
                      </SelectTrigger>
                      <SelectContent>
                        {availableFabrics.map((fabricId) => {
                          const dynamicFabric = dynamicFabrics.find((fabric) => fabric.id === fabricId)
                          return (
                            <SelectItem key={fabricId} value={fabricId}>
                              <span className="flex items-center gap-2">
                                {dynamicFabric?.image && (
                                  <img
                                    src={dynamicFabric.image}
                                    alt={dynamicFabric.displayName}
                                    className="h-6 w-6 rounded object-cover"
                                  />
                                )}
                                <span>
                                  {dynamicFabric?.displayName ||
                                    (dynamicFabric
                                      ? `${dynamicFabric.name} - ${dynamicFabric.fabricColour || dynamicFabric.name}`
                                      : `Fabric - ${fabricId}`)}
                                </span>
                              </span>
                            </SelectItem>
                          )
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                )}




                <div>
                  <label className="text-base font-medium text-foreground mb-2 block">Quantity</label>
                  <div className="inline-flex items-center border rounded" style={{ borderColor: "#EED9C4" }}>
                    <button
                      type="button"
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="px-4 py-2 text-foreground hover:opacity-70 transition-opacity"
                    >
                      -
                    </button>
                    <span className="px-6 py-2 min-w-[60px] text-center text-foreground">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity(quantity + 1)}
                      className="px-4 py-2 text-foreground hover:opacity-70 transition-opacity"
                    >
                      +
                    </button>
                  </div>
                </div>

                
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-4">
        <div className="p-6 bg-white border-2 border-[#EED9C4] space-y-6">
          <div>
            <p className="text-lg font-medium text-foreground">Total Price</p>
            <p className="text-2xl font-semibold text-foreground mt-2">
              ₹{totalPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              <span className="text-sm font-normal text-foreground/70"> (inclusive of all taxes)</span>
            </p>
          </div>
          {selectedStock !== undefined && !hasSufficientStock && (
            <p className="text-sm text-red-600">
              Only {selectedStock} left in stock for this selection.
            </p>
          )}
          <Button
            className="w-full bg-[#EED9C4] hover:bg-[#D9BB9B] text-foreground py-3 text-base"
            onClick={handleAddToCart}
            disabled={isAddingToCart || !canAddToCart}
          >
            {isAddingToCart ? (
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Adding...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4" />
                Add to Cart
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Complementary Products Modal */}
      {pendingCartItem && (
        <ComplementaryProductsModal
          isOpen={showComplementaryModal}
          productId={String(product.id)}
          mainProductName={product.name}
          onClose={() => {
            setShowComplementaryModal(false)
            setPendingCartItem(null)
          }}
          onConfirm={handleComplementaryProductsConfirm}
          isLoading={isLoadingComplementary}
        />
      )}
      <ProductImageViewerModal
        images={activeImages}
        initialIndex={selectedImageIndex}
        productName={product.name}
        isOpen={isImageViewerOpen}
        onClose={() => setIsImageViewerOpen(false)}
      />
    </div>
  )
}
