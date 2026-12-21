"use client"

import { useEffect, useState } from "react"
import type { FabricDto } from "@/lib/fabric"

export interface FabricOption extends FabricDto {
  value: string
  label: string
}

export function useFabrics() {
  const [fabrics, setFabrics] = useState<FabricOption[]>([])

  useEffect(() => {
    let active = true

    const fetchFabrics = async () => {
      try {
        const response = await fetch("/api/fabrics")
        const data = await response.json()

        if (!response.ok || !data?.success || !Array.isArray(data.fabrics)) {
          throw new Error(data?.message || "Failed to fetch fabrics")
        }

        if (active) {
          setFabrics(
            data.fabrics.map((fabric: FabricDto) => ({
              ...fabric,
              value: fabric.fabricId || fabric.id,
              label: fabric.displayName,
            })),
          )
        }
      } catch (error) {
        console.error("[FABRICS_FETCH_ERROR]", error)
      }
    }

    fetchFabrics()
    return () => {
      active = false
    }
  }, [])

  return fabrics
}
