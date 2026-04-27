import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import { emitOrderRealtime } from '@/lib/emitEventHandler'
import Order from '@/models/order.model'
import User from '@/models/user.model'
import Grocery from '@/models/grocery.model'

// In-memory OTP store (production should use Redis)
const otpStore = new Map<string, { otp: string; orderId: string; expiresAt: number }>()

/**
 * POST /api/delivery/cancel-order
 * Two-step cancellation for delivery boys:
 * Step 1: { action: "request-otp", orderId } → Generates OTP and sends to delivery boy's email
 * Step 2: { action: "confirm", orderId, otp } → Verifies OTP and cancels the order
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const action = String(body.action ?? '')
    const orderId = String(body.orderId ?? '').trim()

    if (!orderId) {
      return NextResponse.json({ message: 'Order ID is required' }, { status: 400 })
    }

    await connectDB()

    // Verify delivery boy role
    const deliveryBoy = await User.findById(session.user.id)
      .select('role email name')
      .lean() as Record<string, unknown> | null

    if (!deliveryBoy || deliveryBoy.role !== 'deliveryboy') {
      return NextResponse.json({ message: 'Only delivery partners can use this endpoint' }, { status: 403 })
    }

    // Verify the order is assigned to this delivery boy
    const order = await Order.findById(orderId).lean() as Record<string, unknown> | null
    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 })
    }

    if (String(order.assignedDeliveryBoy) !== session.user.id) {
      return NextResponse.json({ message: 'This order is not assigned to you' }, { status: 403 })
    }

    const status = String(order.status ?? '')
    if (status === 'delivered' || status === 'cancelled') {
      return NextResponse.json({ message: `Order is already ${status}` }, { status: 400 })
    }

    // ── Step 1: Request OTP ──
    if (action === 'request-otp') {
      const otp = crypto.randomInt(100000, 999999).toString()
      const expiresAt = Date.now() + 10 * 60 * 1000 // 10 minutes

      otpStore.set(session.user.id, { otp, orderId, expiresAt })

      // In production, send via email/SMS. For now, log it server-side.
      console.log(`[delivery/cancel-order] OTP for ${deliveryBoy.email}: ${otp}`)

      // Try to send email if nodemailer is available
      try {
        const nodemailer = await import('nodemailer')
        const smtpUser = process.env.SMTP_USER || process.env.EMAIL_USER
        const smtpPass = process.env.SMTP_PASS || process.env.EMAIL_PASS

        if (smtpUser && smtpPass) {
          const transporter = nodemailer.default.createTransport({
            service: 'gmail',
            auth: { user: smtpUser, pass: smtpPass },
          })

          await transporter.sendMail({
            from: `"Freshiby Platform" <${smtpUser}>`,
            to: String(deliveryBoy.email),
            subject: 'Order Cancellation OTP — Freshiby',
            html: `
              <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#f8faf9;border-radius:16px">
                <h2 style="color:#052614;margin:0">Order Cancellation OTP</h2>
                <p style="color:#335044;margin-top:12px">
                  Hi ${String(deliveryBoy.name || 'Delivery Partner')},
                </p>
                <p style="color:#335044">
                  You requested to cancel an order. Use the OTP below to confirm:
                </p>
                <div style="background:#052614;color:white;font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:20px;border-radius:12px;margin:20px 0">
                  ${otp}
                </div>
                <p style="color:#6b8176;font-size:13px">
                  This OTP expires in 10 minutes. If you did not request this, ignore this email.
                </p>
              </div>
            `,
          })
        }
      } catch {
        // Email sending failed — OTP is still logged server-side
      }

      return NextResponse.json({
        message: 'Cancellation OTP sent to your registered email. Enter it to confirm.',
        otpSent: true,
      })
    }

    // ── Step 2: Confirm with OTP ──
    if (action === 'confirm') {
      const submittedOtp = String(body.otp ?? '').trim()

      if (!submittedOtp) {
        return NextResponse.json({ message: 'OTP is required' }, { status: 400 })
      }

      const stored = otpStore.get(session.user.id)

      if (!stored || stored.orderId !== orderId) {
        return NextResponse.json({ message: 'No OTP was requested for this order. Request one first.' }, { status: 400 })
      }

      if (Date.now() > stored.expiresAt) {
        otpStore.delete(session.user.id)
        return NextResponse.json({ message: 'OTP has expired. Please request a new one.' }, { status: 400 })
      }

      if (stored.otp !== submittedOtp) {
        return NextResponse.json({ message: 'Invalid OTP. Please try again.' }, { status: 400 })
      }

      // OTP verified — cancel the order
      otpStore.delete(session.user.id)

      await Order.findByIdAndUpdate(orderId, { $set: { status: 'cancelled' } })

      // Restore stock
      const items = (order.items ?? []) as Array<{ grocery?: unknown; quantity?: number }>
      for (const item of items) {
        if (item.grocery && typeof item.quantity === 'number') {
          try {
            await Grocery.updateOne({ _id: item.grocery }, { $inc: { stock: item.quantity } })
          } catch {
            // Non-blocking
          }
        }
      }

      // Increment delivery boy's cancelled count
      await User.findByIdAndUpdate(session.user.id, {
        $inc: { 'deliveryMetrics.cancelledCount': 1 },
      })

      // Emit realtime event — updates admin panel and user's order page
      try {
        await emitOrderRealtime({
          orders: [{ ...order, _id: orderId, status: 'cancelled' }],
          reason: 'order-cancelled-by-delivery',
        })
      } catch {
        // Non-blocking
      }

      return NextResponse.json({
        message: 'Order cancelled successfully. The customer and admin have been notified.',
        cancelled: true,
      })
    }

    return NextResponse.json({ message: 'Invalid action. Use "request-otp" or "confirm".' }, { status: 400 })
  } catch (error) {
    console.error('[delivery/cancel-order] Error:', error)
    return NextResponse.json({ message: 'Failed to process cancellation' }, { status: 500 })
  }
}
