"use client"

import { useEffect, useMemo, useState } from "react"
import type { CartItem, ComplementaryItem } from "@/components/cart/cart-drawer"
import { getComplementaryUnitPrice, toComplementaryPrice } from "@/lib/complementary"

// Shared across pages for the browser session (cart → checkout won't refetch)
const priceCache = new Map<string, number>()
const inFlight = new Map<string, Promise<number>>()

const fetchComplementaryPrice = (id: string): Promise<number> => {
  if (priceCache.has(id)) return Promise.resolve(priceCache.get(id) as number)
  const pending = inFlight.get(id)
  if (pending) return pending

  const request = fetch(`/api/products/${encodeURIComponent(id)}`)
    .then((res) => res.json())
    .then((data) => {
      const price = data?.success && data?.product ? getComplementaryUnitPrice(data.product) : 0
      priceCache.set(id, price)
      return price
    })
    .catch(() => 0)
    .finally(() => {
      inFlight.delete(id)
    })

  inFlight.set(id, request)
  return request
}

/**
 * Resolves the unit "worth" of every complimentary product in the cart.
 * Uses the price stored on the cart item; only items added before prices
 * were stored are looked up from the product API.
 */
export function useComplementaryPrices(cartItems: CartItem[]) {
  const [, setVersion] = useState(0)

  const missingIds = useMemo(() => {
    const ids = new Set<string>()
    cartItems.forEach((item) =>
      (item.complementaryItems || []).forEach((comp) => {
        if (comp?.id && toComplementaryPrice(comp.originalPrice) === undefined && !priceCache.has(String(comp.id))) {
          ids.add(String(comp.id))
        }
      }),
    )
    return Array.from(ids)
  }, [cartItems])

  useEffect(() => {
    if (missingIds.length === 0) return
    let active = true
    Promise.all(missingIds.map(fetchComplementaryPrice)).then(() => {
      if (active) setVersion((v) => v + 1)
    })
    return () => {
      active = false
    }
  }, [missingIds.join("|")]) // eslint-disable-line react-hooks/exhaustive-deps

  const getUnitPrice = (comp: ComplementaryItem | undefined | null): number => {
    if (!comp) return 0
    const stored = toComplementaryPrice(comp.originalPrice)
    if (stored !== undefined) return stored
    return comp.id ? priceCache.get(String(comp.id)) || 0 : 0
  }

  /** Total worth of all freebies in the cart (unit worth × parent line quantity). */
  const totalValue = cartItems.reduce(
    (sum, item) =>
      sum +
      (item.complementaryItems || []).reduce((s, comp) => s + getUnitPrice(comp) * (Number(item.quantity) || 1), 0),
    0,
  )

  const freebieCount = cartItems.reduce((n, item) => n + (item.complementaryItems?.length || 0), 0)

  return { getUnitPrice, totalValue, freebieCount }
}
