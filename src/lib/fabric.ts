export interface FabricDto {
  fabricId: string
  fabricName: string
  id: string
  name: string
  fabricColour: string
  displayName: string
  image: string
  pattern: string
  costPerSqMeter: number
}

export interface FabricLike {
  fabricId?: string
  fabricName?: string
  fabricColour?: string
  costPerSqMeter?: number
  id?: string
  name?: string
  image?: string
  pattern?: string
}

export function toFabricDto(fabric: FabricLike): FabricDto {
  const rawColour =
    typeof fabric.fabricColour === "string" && fabric.fabricColour.trim()
      ? fabric.fabricColour.trim()
      : String(fabric.name || "Colour")
  const fabricName =
    typeof fabric.fabricName === "string" && fabric.fabricName.trim()
      ? fabric.fabricName.trim()
      : fabric.fabricColour
        ? String(fabric.name || "Fabric")
        : "Fabric"
  const rawId = fabric.fabricId || fabric.id
  const rawCost = Number(fabric.costPerSqMeter)
  const fabricId = typeof rawId === "string" ? rawId : ""

  return {
    fabricId,
    fabricName,
    id: fabricId,
    name: fabricName,
    fabricColour: rawColour,
    displayName: `${fabricName} - ${rawColour}`,
    image: typeof fabric.image === "string" ? fabric.image : "",
    pattern: typeof fabric.pattern === "string" ? fabric.pattern : "pattern-solid",
    costPerSqMeter:
      Number.isFinite(rawCost) && rawCost >= 0
        ? rawCost
        : 0,
  }
}
