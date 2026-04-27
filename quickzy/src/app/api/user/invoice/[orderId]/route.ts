import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import connectDB from '@/lib/db'
import Order from '@/models/order.model'
import User from '@/models/user.model'

/**
 * GET /api/user/invoice/[orderId]
 * Generates a printable HTML invoice for a specific order.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    const { orderId } = await params
    await connectDB()

    const order = await Order.findById(orderId)
      .populate('store', 'name storeProfile email')
      .lean() as Record<string, unknown> | null

    if (!order) {
      return NextResponse.json({ message: 'Order not found' }, { status: 404 })
    }

    if (String(order.user) !== session.user.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 403 })
    }

    const customer = await User.findById(session.user.id)
      .select('name email mobile')
      .lean() as Record<string, unknown> | null

    // Build invoice data
    const items = (order.items ?? []) as Array<{
      name?: string
      price?: string
      unit?: string
      quantity?: number
    }>

    const address = (order.address ?? {}) as Record<string, unknown>
    const store = (order.store ?? {}) as Record<string, unknown>
    const storeProfile = (store.storeProfile ?? {}) as Record<string, unknown>
    const orderNumber = String(orderId).slice(-8).toUpperCase()
    const createdAt = order.createdAt ? new Date(order.createdAt as string) : new Date()
    const dateStr = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    }).format(createdAt)

    const totalAmount = Number(order.totalAmount ?? 0)
    const paymentMethod = order.paymentMethod === 'online' ? 'Online Payment' : 'Cash on Delivery'
    const isPaid = Boolean(order.isPaid)

    let itemsHtml = ''
    let subtotal = 0
    items.forEach((item, i) => {
      const price = Number(String(item.price ?? '0').replace(/[^\d.-]/g, ''))
      const qty = Math.max(1, item.quantity ?? 1)
      const lineTotal = price * qty
      subtotal += lineTotal
      itemsHtml += `
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333">${i + 1}</td>
          <td style="padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;font-weight:600">${item.name || 'Item'}</td>
          <td style="padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#666;text-align:center">${item.unit || '-'}</td>
          <td style="padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#666;text-align:center">${qty}</td>
          <td style="padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#666;text-align:right">₹${price.toFixed(2)}</td>
          <td style="padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:14px;color:#333;text-align:right;font-weight:600">₹${lineTotal.toFixed(2)}</td>
        </tr>
      `
    })

    const invoiceHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invoice #${orderNumber} — Freshiby</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8f9fa; color: #333; }
    .invoice { max-width: 800px; margin: 32px auto; background: #fff; border-radius: 16px; box-shadow: 0 4px 24px rgba(0,0,0,0.08); overflow: hidden; }
    .header { background: linear-gradient(135deg, #052614, #0d4627); color: white; padding: 40px; }
    .header h1 { font-size: 28px; font-weight: 800; letter-spacing: -0.5px; }
    .header .subtitle { color: rgba(255,255,255,0.65); font-size: 14px; margin-top: 4px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; padding: 32px 40px; border-bottom: 1px solid #f0f0f0; }
    .meta-block label { display: block; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 2px; color: #999; }
    .meta-block p { margin-top: 6px; font-size: 14px; font-weight: 600; color: #333; }
    .items { padding: 0 40px 32px; }
    .items h3 { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 2px; color: #999; margin-bottom: 12px; padding-top: 24px; }
    table { width: 100%; border-collapse: collapse; }
    thead th { padding: 10px 16px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #999; border-bottom: 2px solid #f0f0f0; text-align: left; }
    .totals { padding: 24px 40px 40px; background: #fafbfc; }
    .totals-row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; }
    .totals-row.grand { font-size: 20px; font-weight: 800; color: #052614; border-top: 2px solid #e5e5e5; padding-top: 16px; margin-top: 8px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700; }
    .badge-paid { background: #d1fae5; color: #065f46; }
    .badge-unpaid { background: #fef3c7; color: #92400e; }
    .footer { text-align: center; padding: 24px 40px; color: #aaa; font-size: 12px; border-top: 1px solid #f0f0f0; }
    @media print { body { background: white; } .invoice { margin: 0; box-shadow: none; border-radius: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="invoice">
    <div class="header">
      <div style="display:flex;align-items:center;justify-content:space-between">
        <div>
          <h1>Freshiby</h1>
          <p class="subtitle">Fresh Groceries, Delivered</p>
        </div>
        <div style="text-align:right">
          <p style="font-size:12px;color:rgba(255,255,255,0.5)">INVOICE</p>
          <p style="font-size:24px;font-weight:800;letter-spacing:2px">#${orderNumber}</p>
        </div>
      </div>
    </div>

    <div class="meta">
      <div class="meta-block">
        <label>Billed To</label>
        <p>${customer?.name || 'Customer'}</p>
        <p style="font-weight:400;color:#666;margin-top:2px">${customer?.email || ''}</p>
        <p style="font-weight:400;color:#666;margin-top:2px">${address.fullAddress || ''}</p>
        <p style="font-weight:400;color:#666;margin-top:2px">${[address.city, address.state, address.pincode].filter(Boolean).join(', ')}</p>
      </div>
      <div class="meta-block" style="text-align:right">
        <label>Order Details</label>
        <p>Date: ${dateStr}</p>
        <p style="margin-top:4px">Store: ${storeProfile.name || store.name || 'Freshiby Store'}</p>
        <p style="margin-top:4px">Payment: ${paymentMethod}</p>
        <p style="margin-top:8px">
          <span class="badge ${isPaid ? 'badge-paid' : 'badge-unpaid'}">${isPaid ? '✓ Paid' : '⏳ Pending'}</span>
        </p>
      </div>
    </div>

    <div class="items">
      <h3>Items</h3>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Item</th>
            <th style="text-align:center">Unit</th>
            <th style="text-align:center">Qty</th>
            <th style="text-align:right">Price</th>
            <th style="text-align:right">Total</th>
          </tr>
        </thead>
        <tbody>
          ${itemsHtml}
        </tbody>
      </table>
    </div>

    <div class="totals">
      <div class="totals-row"><span>Subtotal</span><span>₹${subtotal.toFixed(2)}</span></div>
      <div class="totals-row"><span>Delivery</span><span>Free</span></div>
      <div class="totals-row grand"><span>Total</span><span>₹${totalAmount.toFixed(2)}</span></div>
    </div>

    <div class="footer">
      <p>Thank you for shopping with Freshiby!</p>
      <p style="margin-top:4px">This is a computer-generated invoice. No signature required.</p>
    </div>

    <div class="no-print" style="text-align:center;padding:24px">
      <button onclick="window.print()" style="background:#052614;color:white;border:none;padding:12px 32px;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer">
        🖨️ Print Invoice
      </button>
    </div>
  </div>
</body>
</html>`

    return new NextResponse(invoiceHtml, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
      },
    })
  } catch (error) {
    console.error('[invoice] Error:', error)
    return NextResponse.json({ message: 'Failed to generate invoice' }, { status: 500 })
  }
}
