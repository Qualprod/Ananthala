"use client"

import Link from "next/link"
import Image from "next/image"
import { OrderProductThumbnail } from "@/components/orders/order-product-thumbnail"
import {
  formatOrderItemSpecs,
  getOrderItemProductHref,
  normalizeComplementaryItems,
  type OrderLineItemData,
} from "@/lib/order-item"

interface OrderLineItemProps {
  item: OrderLineItemData & { id?: string | number }
  showPrice?: boolean
  thumbnailSize?: "sm" | "md" | "lg"
  className?: string
}

export function OrderLineItem({
  item,
  showPrice = true,
  thumbnailSize = "lg",
  className = "",
}: OrderLineItemProps) {
  const productHref = getOrderItemProductHref(item)
  const specs = formatOrderItemSpecs(item)
  const unitPrice = Number(item.price)
  const qty = Number(item.quantity)
  const safePrice = Number.isFinite(unitPrice) ? unitPrice : 0
  const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1
  const freebies = normalizeComplementaryItems(item.complementaryItems)

  return (
    <div className={`flex gap-4 ${className}`}>
      <OrderProductThumbnail item={item} size={thumbnailSize} />

      <div className="flex-1 min-w-0">
        {productHref ? (
          <Link
            href={productHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-base font-semibold text-[#6D4530] hover:text-[#8B5A3C] hover:underline transition-colors break-words"
          >
            {item.productName}
          </Link>
        ) : (
          <p className="text-base font-semibold text-[#6D4530] break-words">{item.productName}</p>
        )}

        <p className="text-xs sm:text-sm text-[#8B5A3C]/70 mt-1">Qty: {safeQty}</p>

        {specs && <p className="text-xs text-[#8B5A3C]/60 mt-1 break-words">{specs}</p>}

        {freebies.length > 0 && (
          <div className="mt-2 rounded-md border border-green-200 bg-green-50 px-2 py-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-green-700">
              Complimentary – free with this item
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {freebies.map((freeItem, idx) => {
                const freeQty = freeItem.quantity || safeQty
                const worth = (freeItem.originalPrice || 0) * freeQty
                return (
                  <li
                    key={`${freeItem.productId || freeItem.name}-${idx}`}
                    className="flex items-center gap-2 text-xs text-green-900"
                  >
                    <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded border border-green-200 bg-white">
                      <Image
                        src={freeItem.image || "/placeholder.svg"}
                        alt={freeItem.name}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    </div>
                    <span className="min-w-0 flex-1 break-words">
                      {freeItem.name} × {freeQty}
                    </span>
                    <span className="shrink-0 text-right">
                      {worth > 0 && <span className="mr-1 text-gray-500 line-through">₹{worth.toFixed(2)}</span>}
                      <span className="font-semibold text-green-700">FREE</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      {showPrice && (
        <div className="flex-shrink-0 text-right whitespace-nowrap">
          <p className="text-sm text-[#8B5A3C]/70">Unit</p>
          <p className="text-lg font-semibold text-[#6D4530]">₹{safePrice.toFixed(2)}</p>
          <p className="text-base font-semibold text-[#6D4530] mt-2">
            ₹{(safePrice * safeQty).toFixed(2)}
          </p>
        </div>
      )}
    </div>
  )
}
