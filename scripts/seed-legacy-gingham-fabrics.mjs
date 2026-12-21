const fabricsApiUrl =
  process.env.FABRICS_API_URL || "http://localhost:3000/api/fabrics"

const legacyFabrics = [
  {
    fabricId: "gingham-beige",
    fabricName: "Fabric",
    fabricColour: "Gingham Beige",
    costPerSqMeter: 0,
    image: "/gingham_small_beige.jpeg",
  },
  {
    fabricId: "gingham-blue",
    fabricName: "Fabric",
    fabricColour: "Gingham Blue",
    costPerSqMeter: 0,
    image: "/gingham_small_blue.jpeg",
  },
  {
    fabricId: "gingham-pink",
    fabricName: "Fabric",
    fabricColour: "Gingham Pink",
    costPerSqMeter: 0,
    image: "/gingham_small_pink.jpeg",
  },
]

async function main() {
  const listResponse = await fetch(fabricsApiUrl)
  const listData = await listResponse.json()
  if (!listResponse.ok || !listData?.success || !Array.isArray(listData.fabrics)) {
    throw new Error(listData?.message || `Unable to read fabrics from ${fabricsApiUrl}`)
  }

  const existingIds = new Set(
    listData.fabrics.map((fabric) => fabric.fabricId || fabric.id),
  )

  for (const fabric of legacyFabrics) {
    if (existingIds.has(fabric.fabricId)) {
      console.log(`Skipped existing fabric: ${fabric.fabricId}`)
      continue
    }

    const response = await fetch(fabricsApiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fabric),
    })
    const result = await response.json()
    if (!response.ok || !result?.success) {
      throw new Error(result?.message || `Unable to add ${fabric.fabricId}`)
    }

    existingIds.add(fabric.fabricId)
    console.log(`Added ${fabric.fabricId} (${fabric.fabricName} - ${fabric.fabricColour})`)
  }
}

main().catch((error) => {
  console.error("[GINGHAM_FABRIC_SEED_ERROR]", error)
  process.exitCode = 1
})
