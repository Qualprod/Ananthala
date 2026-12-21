import { type NextRequest, NextResponse } from "next/server"
import { jwtVerify } from "@/lib/jwt"
import { connectDB } from "@/lib/mongodb"
import Order from "@/models/order"
import Product from "@/models/Product"
import { sendOrderStatusUpdateEmail } from "@/lib/email-service"
import { sendOrderStatusWhatsApp } from "@/lib/whatsapp-service"

// Helper function to reduce product stock when order is delivered
async function reduceProductStock(order: any) {
  try {
    console.log("Reducing stock for delivered order:", order.orderId)
    
    for (const item of order.items) {
      if (!item.productId) continue

      const product = await Product.findById(item.productId)
      if (!product) {
        console.warn(`Product not found for item in order ${order.orderId}:`, item.productId)
        continue
      }

      // Handle single products with variants (fabric-based)
      if (product.productType === "single") {
        const fabricId = item.fabricId || item.fabric
        const dimensions = item.dimensions
        const matchesDimensions = (variant: any) =>
          !dimensions ||
          (
            variant.length === Number(dimensions.length) &&
            variant.width === Number(dimensions.width) &&
            variant.height === Number(dimensions.height)
          )
        const variant = product.variants.find((entry: any) =>
          item.sku
            ? entry.sku === item.sku
            : entry.fabric === fabricId && matchesDimensions(entry),
        )
        const sizeVariant = dimensions
          ? product.sizeVariants?.find(
              (entry: any) =>
                entry.length === Number(dimensions.length) &&
                entry.width === Number(dimensions.width) &&
                entry.height === Number(dimensions.height) &&
                (!item.sizeLabel || entry.sizeLabel === item.sizeLabel),
            )
          : null
        const fabricVariant = product.fabricVariants?.find((entry: any) => entry.fabric === fabricId)
        const inventoryRecord = product.inventory?.find((entry: any) =>
          item.sku
            ? entry.sku === item.sku
            : sizeVariant &&
              fabricVariant &&
              entry.sizeVariantId === sizeVariant.sizeVariantId &&
              entry.fabricVariantId === fabricVariant.fabricVariantId,
        )
        const quantityToDeduct = Math.max(
          0,
          Math.min(
            Number(item.quantity) || 0,
            Number(variant?.stock ?? inventoryRecord?.stock ?? 0),
            Number(inventoryRecord?.stock ?? variant?.stock ?? 0),
          ),
        )
        const variantArrayFilters = item.sku
          ? [{ "entry.sku": item.sku }]
          : [
              {
                "entry.fabric": fabricId,
                ...(dimensions
                  ? {
                      "entry.length": Number(dimensions.length),
                      "entry.width": Number(dimensions.width),
                      "entry.height": Number(dimensions.height),
                    }
                  : {}),
              },
            ]

        if (quantityToDeduct > 0) {
          if (inventoryRecord) {
            await Product.findByIdAndUpdate(
              item.productId,
              { $inc: { "inventory.$[entry].stock": -quantityToDeduct } },
              { arrayFilters: [{ "entry.sku": inventoryRecord.sku }] },
            )
          }
          if (variant) {
            await Product.findByIdAndUpdate(
              item.productId,
              { $inc: { "variants.$[entry].stock": -quantityToDeduct } },
              { arrayFilters: variantArrayFilters },
            )
          }
          if (!dimensions && fabricVariant && Number.isFinite(Number(fabricVariant.stock))) {
            await Product.findByIdAndUpdate(
              item.productId,
              { $inc: { "fabricVariants.$[entry].stock": -quantityToDeduct } },
              { arrayFilters: [{ "entry.fabricVariantId": fabricVariant.fabricVariantId }] },
            )
          }
          console.log(
            `Reduced ${product.productTitle} (${item.sku || `${fabricId} / ${item.size}`}) stock by ${quantityToDeduct}`,
          )
        }
      }
      // Handle hamper products
      else if (product.productType === "hamper") {
        // For hampers, reduce stock from hamper items based on product color/variant
        // This assumes hamper items also have stock tracking
        const hamperItems = product.hamperItems || []
        
        for (const hamperItem of hamperItems) {
          // Find matching hamper item variant by checking available variants
          if (hamperItem.variants && hamperItem.variants.length > 0) {
            const firstVariant = hamperItem.variants[0]
            const newStock = Math.max(0, firstVariant.stock - item.quantity)
            
            console.log(
              `Reducing hamper item ${hamperItem.name} stock from ${firstVariant.stock} to ${newStock}`
            )

            // Update the first variant of the hamper item
            const itemIndex = hamperItems.indexOf(hamperItem)
            await Product.findByIdAndUpdate(
              item.productId,
              {
                $inc: {
                  [`hamperItems.${itemIndex}.variants.0.stock`]: -item.quantity,
                },
              },
              { new: true }
            )
          }
        }
      }
    }

    console.log("Stock reduction completed for order:", order.orderId)
  } catch (error) {
    console.error("Error reducing product stock:", error)
    // Don't fail the API call if stock reduction fails
    // This ensures order status update completes even if stock update has issues
  }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const token = request.cookies.get("admin_token")?.value

    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const decoded = jwtVerify(token)
    if (!decoded || decoded.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    await connectDB()

    const order = await Order.findById(id).lean()

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    return NextResponse.json({ order }, { status: 200 })
  } catch (error) {
    console.error("Order details error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const token = request.cookies.get("admin_token")?.value

    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const decoded = jwtVerify(token)
    if (!decoded || decoded.role !== "admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    await connectDB()

    const { orderStatus, trackingNumber, trackingUrl, shippingProvider, notes, paymentStatus } = await request.json()

    // Validate orderStatus
    const validStatuses = ["pending", "processing", "shipped", "in-transit", "delivered", "cancelled", "payment_failed"]
    if (orderStatus && !validStatuses.includes(orderStatus)) {
      return NextResponse.json({ error: "Invalid order status" }, { status: 400 })
    }

    // Validate tracking number is required for shipping statuses
    const shippingStatuses = ["shipped", "in-transit", "delivered"]
    if (orderStatus && shippingStatuses.includes(orderStatus) && !trackingNumber?.trim()) {
      return NextResponse.json(
        { error: "Tracking number is required for shipping status updates (Shipped, In Transit, Delivered)" },
        { status: 400 }
      )
    }

    const updateData: Record<string, unknown> = {}
    if (orderStatus) updateData.orderStatus = orderStatus
    if (trackingNumber) updateData.trackingNumber = trackingNumber.trim()
    if (trackingUrl) updateData.trackingUrl = trackingUrl.trim()
    if (shippingProvider) updateData.shippingProvider = shippingProvider.trim()
    if (notes) updateData.notes = notes
    if (paymentStatus) updateData.paymentStatus = paymentStatus

    // Build timeline entry
    const timelineEntry = {
      status: orderStatus || "unknown",
      timestamp: new Date(),
      description: notes || `Order status updated to ${orderStatus}`,
    }

    const order = await Order.findByIdAndUpdate(
      id,
      {
        ...updateData,
        $push: {
          orderTimeline: timelineEntry,
        },
      },
      { new: true },
    )

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 })
    }

    // Reduce product stock if order is being marked as delivered
    if (orderStatus === "delivered") {
      console.log("Order marked as delivered, reducing stock")
      await reduceProductStock(order)
    }

    // Send status update email if orderStatus was changed
    if (orderStatus) {
      try {
        console.log(`Sending status update email for order ${order.orderId}`)
        const emailSent = await sendOrderStatusUpdateEmail({
          orderId: order.orderId,
          customerName: order.customerName,
          customerEmail: order.customerEmail,
          newStatus: orderStatus,
          trackingNumber: trackingNumber || order.trackingNumber,
          notes: notes || undefined,
          totalAmount: order.totalAmount,
          items: order.items,
        })
        console.log(`Status update email ${emailSent ? "sent" : "failed to send"} for order ${order.orderId}`)
        const whatsappResult = await sendOrderStatusWhatsApp({
          phone: order.customerPhone,
          customerName: order.customerName,
          orderId: order.orderId,
          status: orderStatus,
          trackingNumber: trackingNumber || order.trackingNumber,
          trackingUrl: trackingUrl || order.trackingUrl,
          shippingProvider: shippingProvider || order.shippingProvider,
          notes: notes || order.notes,
        })
        console.log("WhatsApp order status notification", {
          orderId: order.orderId,
          action: "order_status_update",
          orderStatus,
          ok: whatsappResult.ok,
          ...(whatsappResult.ok
            ? { messageId: whatsappResult.messageId }
            : { reason: whatsappResult.reason, statusCode: whatsappResult.status }),
        })
      } catch (emailError) {
        console.error(`Error sending status update email: ${emailError}`)
        // Don't fail the API call if email fails - order update is complete
      }
    }

    return NextResponse.json({ order }, { status: 200 })
  } catch (error) {
    console.error("Order update error:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}