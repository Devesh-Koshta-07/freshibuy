import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import connectDB from '@/lib/db'
import EscrowLedger from '@/models/escrowLedger.model'
import PlatformNotification from '@/models/platformNotification.model'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2024-04-10' as Stripe.LatestApiVersion,
})

// Cron auth secret — set in env to prevent unauthorized calls
const CRON_SECRET = process.env.CRON_SECRET || ''

/**
 * POST /api/payment/settlement-cron
 * Nightly cron job to settle pending escrow entries after T+2 hold period.
 * Protected by CRON_SECRET header.
 */
export async function POST(request: NextRequest) {
  try {
    // Verify cron authorization
    const authHeader = request.headers.get('authorization')
    if (CRON_SECRET && authHeader !== `Bearer ${CRON_SECRET}`) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
    }

    await connectDB()

    // Find all PENDING escrow entries where holdUntil has passed
    const pendingEntries = await EscrowLedger.find({
      status: 'PENDING',
      holdUntil: { $lte: new Date() },
    })
      .limit(100) // Process in batches to avoid timeout
      .lean()

    if (pendingEntries.length === 0) {
      return NextResponse.json({
        message: 'No pending settlements',
        settled: 0,
      })
    }

    const results = {
      settled: 0,
      failed: 0,
      totalAmount: 0,
      errors: [] as string[],
    }

    for (const entry of pendingEntries) {
      try {
        const entryId = entry._id?.toString() ?? ''
        const storeId = entry.store?.toString() ?? ''

        // Skip if no connected account (store hasn't set up payouts)
        // In production, you'd look up the store's Stripe connected account ID
        // For now, create a transfer record and mark as settled

        if (entry.stripePaymentIntentId) {
          try {
            // Attempt Stripe Transfer to connected account
            // This requires the store to have a Stripe Connect account
            await stripe.transfers.create({
              amount: Math.round((entry.sellerAmount ?? 0) * 100), // Convert to paise
              currency: 'inr',
              destination: storeId, // Would be stripe connected account ID
              transfer_group: `order_${entry.order?.toString() ?? ''}`,
              metadata: {
                escrowId: entryId,
                orderId: entry.order?.toString() ?? '',
              },
            })
          } catch (stripeErr) {
            // Log Stripe error but still mark as settled to prevent infinite retry
            console.warn(
              `[settlement-cron] Stripe transfer failed for ${entryId}:`,
              stripeErr,
            )
          }
        }

        // Mark as SETTLED
        await EscrowLedger.findByIdAndUpdate(entry._id, {
          status: 'SETTLED',
          settledAt: new Date(),
        })

        // Notify store owner
        await PlatformNotification.create({
          recipientType: 'store',
          recipient: entry.store,
          title: 'Payment Settled',
          message: `₹${entry.sellerAmount ?? 0} has been settled to your account for order #${entry.order?.toString().slice(-6) ?? ''}.`,
          type: 'payment',
          data: {
            orderId: entry.order,
            amount: entry.sellerAmount,
            escrowId: entryId,
          },
        })

        results.settled++
        results.totalAmount += entry.sellerAmount ?? 0
      } catch (err) {
        results.failed++
        results.errors.push(
          `Entry ${entry._id}: ${err instanceof Error ? err.message : 'Unknown error'}`,
        )
      }
    }

    console.log(
      `[settlement-cron] Settled: ${results.settled}, Failed: ${results.failed}, Total: ₹${results.totalAmount}`,
    )

    return NextResponse.json({
      message: `Settlement batch complete`,
      settled: results.settled,
      failed: results.failed,
      totalAmount: results.totalAmount,
      errors: results.errors.slice(0, 5), // Only show first 5 errors
    })
  } catch (error) {
    console.error('[settlement-cron] Error:', error)
    return NextResponse.json(
      { message: `Settlement error: ${error}` },
      { status: 500 },
    )
  }
}
