"use client"

import Image from "next/image"
import type { ComplementaryItem } from "@/components/cart/cart-drawer"
import { formatComplementaryAmount } from "@/lib/complementary"

interface ComplementaryItemsListProps {
  items: ComplementaryItem[]
  /** Quantity of the parent product – one freebie set per unit */
  parentQuantity: number
  getUnitPrice: (comp: ComplementaryItem) => number
  keyPrefix: string
  size?: "sm" | "md"
}

/** Details of the complimentary products attached to one cart line (image, name, qty, worth, FREE). */
export function ComplementaryItemsList({
  items,
  parentQuantity,
  getUnitPrice,
  keyPrefix,
  size = "md",
}: ComplementaryItemsListProps) {
  const qty = Number(parentQuantity) > 0 ? Number(parentQuantity) : 1
  const thumb = size === "sm" ? "w-9 h-9" : "w-11 h-11"
  const text = size === "sm" ? "text-xs" : "text-sm"

  return (
    <div className="space-y-2">
      {items.map((freeItem, idx) => {
        const unitPrice = getUnitPrice(freeItem)
        const worth = unitPrice * qty
        return (
          <div key={`${keyPrefix}-free-${idx}`} className="flex items-center gap-2">
            <div className={`relative ${thumb} shrink-0 overflow-hidden rounded border border-green-200 bg-white`}>
              <Image
                src={freeItem.image || "/placeholder.svg"}
                alt={freeItem.name || `Free Product ${idx + 1}`}
                fill
                className="object-cover"
                unoptimized
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className={`${text} font-medium text-gray-800 line-clamp-1`}>
                {freeItem.name || `Free Product ${idx + 1}`}
              </p>
              <p className="text-xs text-gray-600">Qty: {qty}</p>
            </div>
            <div className="text-right shrink-0">
              {worth > 0 && (
                <p className="text-xs text-gray-500 line-through">₹{formatComplementaryAmount(worth)}</p>
              )}
              <p className="text-xs font-bold text-green-700">FREE</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
