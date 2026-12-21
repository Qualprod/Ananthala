import { NextResponse } from "next/server"
import { put } from "@vercel/blob"
import connectDB from "@/lib/mongodb"
import Fabric, { removeLegacyFabricIndexes } from "@/models/Fabric"
import { toFabricDto } from "@/lib/fabric"

export const runtime = "nodejs"

function isFileLike(value: unknown): value is File {
  return Boolean(value && typeof value === "object" && typeof (value as any).arrayBuffer === "function")
}

// Update a fabric record, preserving its current image unless a replacement is uploaded.
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: routeFabricId } = await params
    const contentType = request.headers.get("content-type")
    let fabricName: string
    let fabricColour: string
    let fabricId: string
    let costPerSqMeter: number
    let imageFile: File | null = null
    let imageUrl = ""

    if (contentType?.includes("multipart/form-data")) {
      const formData = await request.formData()
      fabricName = String(formData.get("fabricName") || formData.get("name") || "")
      fabricColour = String(formData.get("fabricColour") || "")
      fabricId = String(formData.get("fabricId") || formData.get("id") || "")
      const rawCostPerSqMeter = formData.get("costPerSqMeter")
      costPerSqMeter = rawCostPerSqMeter == null || rawCostPerSqMeter === ""
        ? 0
        : Number(rawCostPerSqMeter)
      const imageValue = formData.get("image")
      imageFile = isFileLike(imageValue) ? imageValue : null
    } else if (contentType?.includes("application/json")) {
      const body = await request.json()
      fabricName = String(body.fabricName || body.name || "")
      fabricColour = String(body.fabricColour || "")
      fabricId = String(body.fabricId || body.id || "")
      costPerSqMeter = body.costPerSqMeter == null || body.costPerSqMeter === ""
        ? 0
        : Number(body.costPerSqMeter)
      imageUrl = typeof body.image === "string" ? body.image.trim() : ""
    } else {
      return NextResponse.json({ success: false, message: "Invalid content type" }, { status: 400 })
    }

    if (!fabricName.trim() || !fabricColour.trim() || !fabricId.trim()) {
      return NextResponse.json(
        { success: false, message: "Fabric name, colour, and ID are required" },
        { status: 400 },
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

    const existingFabric = await Fabric.findOne({
      $or: [{ fabricId: routeFabricId }, { id: routeFabricId }],
    })
    if (!existingFabric) {
      return NextResponse.json({ success: false, message: "Fabric not found" }, { status: 404 })
    }

    const normalizedId = fabricId.trim()
    if (normalizedId !== routeFabricId) {
      return NextResponse.json(
        { success: false, message: "Fabric ID cannot be changed because products reference it" },
        { status: 400 },
      )
    }

    const [duplicateId, duplicateNameAndColour] = await Promise.all([
      Fabric.findOne({
        $or: [{ fabricId: normalizedId }, { id: normalizedId }],
        _id: { $ne: existingFabric._id },
      }),
      Fabric.findOne({
        $or: [{ fabricName: fabricName.trim() }, { name: fabricName.trim() }],
        fabricColour: fabricColour.trim(),
        _id: { $ne: existingFabric._id },
      }),
    ])
    if (duplicateId) {
      return NextResponse.json({ success: false, message: "Fabric with this ID already exists" }, { status: 409 })
    }
    if (duplicateNameAndColour) {
      return NextResponse.json(
        { success: false, message: "A fabric with this name and colour already exists" },
        { status: 409 },
      )
    }

    imageUrl = imageUrl || existingFabric.image || ""
    if (imageFile && isFileLike(imageFile)) {
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        return NextResponse.json({ success: false, message: "Image storage is not configured" }, { status: 500 })
      }

      try {
        const blob = await put(`fabrics/${Date.now()}_${imageFile.name}`, imageFile, {
          access: "public",
          addRandomSuffix: true,
          token: process.env.BLOB_READ_WRITE_TOKEN,
        })
        imageUrl = blob.url
      } catch (error) {
        console.error("[FABRIC_IMAGE_UPDATE_ERROR]", error)
        return NextResponse.json({ success: false, message: "Failed to upload fabric image" }, { status: 500 })
      }
    }

    const updatedFabric = await Fabric.findOneAndUpdate(
      { _id: existingFabric._id },
      {
        $set: {
          fabricName: fabricName.trim(),
          fabricColour: fabricColour.trim(),
          fabricId: normalizedId,
          costPerSqMeter,
          image: imageUrl,
        },
        $unset: { name: "", id: "" },
      },
      { new: true, runValidators: true },
    )

    if (!updatedFabric) {
      return NextResponse.json({ success: false, message: "Fabric not found" }, { status: 404 })
    }

    return NextResponse.json(
      { success: true, message: "Fabric updated successfully", fabric: toFabricDto(updatedFabric) },
      { status: 200 },
    )
  } catch (error: any) {
    console.error("[FABRIC_UPDATE_ERROR]", error)
    return NextResponse.json(
      { success: false, message: error.message || "Failed to update fabric" },
      { status: 500 },
    )
  }
}

// DELETE - Remove a fabric
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const fabricId = id

    if (!fabricId) {
      return NextResponse.json(
        { success: false, message: "Fabric ID is required" },
        { status: 400 }
      )
    }

    await connectDB()

    const fabric = await Fabric.findOneAndDelete({
      $or: [{ fabricId }, { id: fabricId }],
    })

    if (!fabric) {
      return NextResponse.json(
        { success: false, message: "Fabric not found" },
        { status: 404 }
      )
    }

    console.log("[v0] Fabric deleted successfully:", fabricId)

    return NextResponse.json(
      {
        success: true,
        message: "Fabric deleted successfully",
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error("[v0] FABRIC_DELETE_ERROR:", error)
    return NextResponse.json(
      { success: false, message: error.message || "Failed to delete fabric" },
      { status: 500 }
    )
  }
}
