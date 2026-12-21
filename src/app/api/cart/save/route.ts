import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import mongoose from "mongoose"
import dbConnect from "@/lib/mongodb"
import Cart from "@/models/cart"
import { verifyToken } from "@/lib/jwt"
import { nanoid } from "nanoid"

interface SaveCartRequest {
  items: Array<{
    id: string
    name: string
    image: string
    quantity: number
    price: number
    size?: string
    sizeLabel?: string
    dimensions?: { length: number; width: number; height: number }
    fabric?: string
    fabricId?: string
    fabricExtraCost?: number
    sku?: string
    isCustomSize?: boolean
    productColor?: string
    productColorHex?: string
    complementaryItems?: Array<{ id?: string; name?: string; image?: string | null; originalPrice?: number }>
  }>
  email?: string
  userId?: string
  userFullname?: string
  userAgent?: string
}

export async function POST(request: NextRequest) {
  try {
    await dbConnect()

    const body: SaveCartRequest = await request.json()

    // Validate required fields
    if (!body.items || !Array.isArray(body.items)) {
      return NextResponse.json(
        { error: "Cart items are required" },
        { status: 400 }
      )
    }

    // Try to extract user info from JWT token in cookies
    let userId: string | null = null
    let userEmail: string = body.email || "guest@ananthala.com"
    let userName: string | undefined = body.userFullname
    let userPhone: string | undefined = undefined

    try {
      const cookieStore = await cookies()
      const token = cookieStore.get("auth_token")?.value

      if (token) {
        const decoded = verifyToken(token)
        if (decoded) {
          userId = decoded.userId || null
          userEmail = decoded.email || userEmail
          userName = decoded.fullname || body.userFullname
        }
      }
    } catch (tokenError) {
      console.error("[Cart Save] Token verification error:", tokenError)
      // Continue with provided email if token verification fails
    }

    const ip = request.headers.get("x-forwarded-for") || request.headers.get("cf-connecting-ip") || "unknown"
    const userAgent = request.headers.get("user-agent") || "unknown"

    // Empty cart: only persisted for logged-in users (clears server cart). Guests cannot POST empty (invalid).
    if (body.items.length === 0) {
      if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
        return NextResponse.json(
          { error: "Cart cannot be empty" },
          { status: 400 }
        )
      }

      const existing = await Cart.findOne({
        userId: new mongoose.Types.ObjectId(userId),
        status: "active",
      }).sort({ updatedAt: -1 })

      if (existing) {
        existing.items = []
        existing.subtotal = 0
        existing.total = 0
        existing.shipping = 0
        existing.cartVersion = (existing.cartVersion || 1) + 1
        existing.lastActivityAt = new Date()
        existing.ipAddress = ip
        existing.userAgent = body.userAgent || userAgent
        await existing.save()
      }

      return NextResponse.json(
        {
          success: true,
          cartId: existing?.cartId ?? null,
          message: "Cart cleared",
        },
        { status: 200 }
      )
    }

    // Create unique cart ID
    const cartId = `cart_${Date.now()}_${nanoid(8)}`

    // Calculate totals
    const subtotal = body.items.reduce((sum, item) => sum + (item.price * item.quantity), 0)
    const shipping = 0
    const total = subtotal + shipping

    const mappedItems = body.items.map((item) => ({
      id: item.id,
      name: item.name,
      image: item.image,
      quantity: item.quantity,
      price: item.price,
      size: item.size,
      sizeLabel: item.sizeLabel,
      dimensions: item.dimensions,
      fabric: item.fabric,
      fabricId: item.fabricId,
      fabricExtraCost: item.fabricExtraCost,
      sku: item.sku,
      isCustomSize: item.isCustomSize,
      productColor: item.productColor,
      productColorHex: item.productColorHex,
      // Persist freebies – otherwise the 5s cart sync overwrites the local cart
      // with this server copy and the free products disappear before checkout.
      complementaryItems: Array.isArray(item.complementaryItems)
        ? item.complementaryItems
            .filter((comp) => comp && comp.id)
            .map((comp) => ({
              id: String(comp.id),
              name: comp.name?.trim() || "Free gift",
              image: typeof comp.image === "string" && comp.image.trim() ? comp.image : undefined,
              price: 0,
              originalPrice:
                Number.isFinite(Number(comp.originalPrice)) && Number(comp.originalPrice) > 0
                  ? Number(comp.originalPrice)
                  : undefined,
            }))
        : [],
    }))

    // Logged-in users: update their active cart instead of creating a new document each save.
    // Otherwise findOne returns an arbitrary row among many "active" carts and reloads show stale items.
    if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      const existing = await Cart.findOne({
        userId: new mongoose.Types.ObjectId(userId),
        status: "active",
      }).sort({ updatedAt: -1 })

      if (existing) {
        existing.items = mappedItems
        existing.userEmail = userEmail
        existing.userName = userName
        existing.userPhone = userPhone
        existing.subtotal = subtotal
        existing.shipping = shipping
        existing.total = total
        existing.cartVersion = (existing.cartVersion || 1) + 1
        existing.lastActivityAt = new Date()
        existing.ipAddress = ip
        existing.userAgent = body.userAgent || userAgent
        await existing.save()

        return NextResponse.json(
          {
            success: true,
            cartId: existing.cartId,
            message: "Cart saved successfully",
          },
          { status: 200 }
        )
      }
    }

    const cart = await Cart.create({
      cartId,
      items: mappedItems,
      userId: userId && mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : undefined,
      userEmail,
      userName,
      userPhone,
      subtotal,
      shipping,
      discount: 0,
      total,
      status: "active",
      ipAddress: ip,
      userAgent: body.userAgent || userAgent,
      cartVersion: 1,
      lastActivityAt: new Date(),
    })

    return NextResponse.json(
      {
        success: true,
        cartId: cart.cartId,
        message: "Cart saved successfully",
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[Cart Save] Error:", error)
    return NextResponse.json(
      { error: "Failed to save cart" },
      { status: 500 }
    )
  }
}
