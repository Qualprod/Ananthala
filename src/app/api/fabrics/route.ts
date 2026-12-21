import { NextResponse } from "next/server"
import { put } from "@vercel/blob"
import connectDB from "@/lib/mongodb"
import Fabric, { removeLegacyFabricIndexes } from "@/models/Fabric"
import { toFabricDto } from "@/lib/fabric"

export const runtime = "nodejs"

function isFileLike(value: unknown): value is File {
  if (!value || typeof value !== "object") return false
  return typeof (value as any).arrayBuffer === "function"
}

// GET - Fetch all fabrics
export async function GET() {
  try {
    await connectDB()
    const fabrics = await Fabric.find().sort({ createdAt: -1 }).lean()
    
    return NextResponse.json(
      {
        success: true,
        fabrics: fabrics.map(toFabricDto),
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error("[v0] FABRICS_FETCH_ERROR:", error)
    return NextResponse.json(
      { success: false, message: error.message || "Failed to fetch fabrics" },
      { status: 500 }
    )
  }
}

// POST - Create new fabric
export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type")
    let fabricName: string
    let fabricColour: string
    let fabricId: string
    let costPerSqMeter: number
    let pattern = "pattern-solid"
    let imageFile: File | null = null
    let imageUrl = ""

    if (contentType?.includes("application/json")) {
      const body = await request.json()
      fabricName = String(body.fabricName ?? body.name ?? "")
      fabricColour = String(body.fabricColour ?? "")
      fabricId = String(body.fabricId ?? body.id ?? "")
      costPerSqMeter = body.costPerSqMeter == null || body.costPerSqMeter === ""
        ? 0
        : Number(body.costPerSqMeter)
      pattern = String(body.pattern || "pattern-solid")
      imageUrl = typeof body.image === "string" ? body.image.trim() : ""
    } else if (contentType?.includes("multipart/form-data")) {
      const formData = await request.formData()
      fabricName = String(formData.get("fabricName") || formData.get("name") || "")
      fabricColour = String(formData.get("fabricColour") || "")
      fabricId = String(formData.get("fabricId") || formData.get("id") || "")
      const rawCostPerSqMeter = formData.get("costPerSqMeter")
      costPerSqMeter = rawCostPerSqMeter == null || rawCostPerSqMeter === ""
        ? 0
        : Number(rawCostPerSqMeter)
      pattern = (formData.get("pattern") as string) || "pattern-solid"
      imageFile = formData.get("image") as File | null
    } else {
      return NextResponse.json(
        { success: false, message: "Invalid content type" },
        { status: 400 }
      )
    }

    if (!fabricName.trim() || !fabricColour.trim() || !fabricId.trim()) {
      return NextResponse.json(
        { success: false, message: "Fabric name, colour, and ID are required" },
        { status: 400 }
      )
    }
    if (!Number.isFinite(costPerSqMeter) || costPerSqMeter < 0) {
      return NextResponse.json(
        { success: false, message: "Cost per square meter must be a non-negative number" },
        { status: 400 },
      )
    }

    await connectDB()
    await removeLegacyFabricIndexes()

    const normalizedId = fabricId.trim()
    const existingFabric = await Fabric.findOne({
      $or: [{ fabricId: normalizedId }, { id: normalizedId }],
    })
    if (existingFabric) {
      return NextResponse.json(
        { success: false, message: "Fabric with this ID already exists" },
        { status: 400 }
      )
    }

    if (imageFile && isFileLike(imageFile)) {
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        return NextResponse.json(
          {
            success: false,
            message: "Image storage is not configured",
          },
          { status: 500 }
        )
      }

      const timestamp = Date.now()
      const filename = `fabrics/${timestamp}_${imageFile.name}`

      try {
        const blob = await put(filename, imageFile, {
          access: "public",
          addRandomSuffix: true,
          token: process.env.BLOB_READ_WRITE_TOKEN,
        })
        imageUrl = blob.url
      } catch (uploadError: any) {
        console.error("[v0] Error uploading fabric image:", uploadError)
        return NextResponse.json(
          {
            success: false,
            message: `Failed to upload image: ${uploadError.message || "Unknown error"}`,
          },
          { status: 500 }
        )
      }
    }

    const fabric = await Fabric.create({
      fabricName: fabricName.trim(),
      fabricColour: fabricColour.trim(),
      fabricId: normalizedId,
      costPerSqMeter,
      image: imageUrl,
      pattern,
    })

    console.log("[v0] Fabric created successfully:", fabric._id)

    return NextResponse.json(
      {
        success: true,
        message: "Fabric created successfully",
        fabric: toFabricDto(fabric),
      },
      { status: 201 }
    )
  } catch (error: any) {
    console.error("[v0] FABRIC_CREATE_ERROR:", error)
    return NextResponse.json(
      { success: false, message: error.message || "Failed to create fabric" },
      { status: 500 }
    )
  }
}
