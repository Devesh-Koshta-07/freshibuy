import Stripe from "stripe"
import connectDB from "@/lib/db"
import User from "@/models/user.model"

/**
 * FRESHIBY Stripe Connect — Store & Delivery Partner Account Management
 *
 * Every store owner and delivery partner needs a Stripe Connected Account
 * so the platform can automatically transfer earned amounts.
 *
 * Flow:
 *  1. Store owner signs up → platform creates a Stripe Connect Express account
 *  2. Owner completes onboarding via Stripe-hosted form
 *  3. On each T+2 settlement, platform transfers netPayout to their connected account
 *  4. Delivery partners get weekly payouts via the same Connect mechanism
 */

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!)

/**
 * Create a Stripe Connect Express account for a store owner or delivery partner.
 * Stores the `stripeConnectedAccountId` on the User document.
 */
export async function createConnectedAccount({
  userId,
  email,
  businessName,
  type = "store",
}: {
  userId: string
  email: string
  businessName?: string
  type?: "store" | "delivery"
}): Promise<{ accountId: string; onboardingUrl: string }> {
  await connectDB()

  // Check if user already has a connected account
  const user = await User.findById(userId).select("stripeConnectedAccountId").lean() as {
    stripeConnectedAccountId?: string
  } | null

  if (user?.stripeConnectedAccountId) {
    // Generate a new onboarding link if they haven't completed it
    const loginLink = await stripe.accountLinks.create({
      account: user.stripeConnectedAccountId,
      refresh_url: `${process.env.NEXTAUTH_URL}/admin/store-profile?stripe=refresh`,
      return_url: `${process.env.NEXTAUTH_URL}/admin/store-profile?stripe=complete`,
      type: "account_onboarding",
    })

    return {
      accountId: user.stripeConnectedAccountId,
      onboardingUrl: loginLink.url,
    }
  }

  // Create new Express connected account
  const account = await stripe.accounts.create({
    type: "express",
    country: "IN",
    email,
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    business_type: "individual",
    business_profile: {
      name: businessName || (type === "store" ? "Freshiby Store" : "Freshiby Delivery"),
      product_description:
        type === "store"
          ? "Grocery store on Freshiby platform"
          : "Delivery partner on Freshiby platform",
    },
    metadata: {
      freshiby_user_id: userId,
      freshiby_role: type,
    },
  })

  // Save to user document
  await User.findByIdAndUpdate(userId, {
    $set: { stripeConnectedAccountId: account.id },
  })

  // Create onboarding link
  const accountLink = await stripe.accountLinks.create({
    account: account.id,
    refresh_url: `${process.env.NEXTAUTH_URL}/${type === "store" ? "admin" : "delivery"}/store-profile?stripe=refresh`,
    return_url: `${process.env.NEXTAUTH_URL}/${type === "store" ? "admin" : "delivery"}/store-profile?stripe=complete`,
    type: "account_onboarding",
  })

  return {
    accountId: account.id,
    onboardingUrl: accountLink.url,
  }
}

/**
 * Check the status of a Stripe Connected Account.
 */
export async function getConnectedAccountStatus(accountId: string): Promise<{
  isActive: boolean
  payoutsEnabled: boolean
  chargesEnabled: boolean
  requiresAction: boolean
  accountId: string
}> {
  try {
    const account = await stripe.accounts.retrieve(accountId)

    return {
      isActive: !!account.details_submitted,
      payoutsEnabled: !!account.payouts_enabled,
      chargesEnabled: !!account.charges_enabled,
      requiresAction: !account.details_submitted || !account.payouts_enabled,
      accountId: account.id,
    }
  } catch {
    return {
      isActive: false,
      payoutsEnabled: false,
      chargesEnabled: false,
      requiresAction: true,
      accountId,
    }
  }
}

/**
 * Transfer funds to a connected account (store settlement or delivery payout).
 * Returns the Stripe Transfer ID.
 */
export async function transferToConnectedAccount({
  connectedAccountId,
  amountInPaise,
  orderId,
  description,
  metadata,
}: {
  connectedAccountId: string
  amountInPaise: number
  orderId?: string
  description?: string
  metadata?: Record<string, string>
}): Promise<{ transferId: string; amount: number }> {
  if (amountInPaise <= 0) {
    throw new Error("Transfer amount must be positive")
  }

  const transfer = await stripe.transfers.create({
    amount: amountInPaise,
    currency: "inr",
    destination: connectedAccountId,
    transfer_group: orderId ? `order_${orderId}` : undefined,
    description: description || "Freshiby platform payout",
    metadata: {
      freshiby_order: orderId || "",
      ...metadata,
    },
  })

  return {
    transferId: transfer.id,
    amount: transfer.amount,
  }
}

/**
 * Issue an instant refund to the customer and debit the store's pending payout.
 * FRESHIBY controls refunds — stores have no say.
 */
export async function issueCustomerRefund({
  paymentIntentId,
  amountInPaise,
  reason,
}: {
  paymentIntentId: string
  amountInPaise?: number
  reason?: string
}): Promise<{ refundId: string; amount: number }> {
  const refundParams: Stripe.RefundCreateParams = {
    payment_intent: paymentIntentId,
    reason: "requested_by_customer",
    metadata: {
      freshiby_reason: reason || "Customer reported problem",
    },
  }

  if (amountInPaise && amountInPaise > 0) {
    refundParams.amount = amountInPaise
  }

  const refund = await stripe.refunds.create(refundParams)

  return {
    refundId: refund.id,
    amount: refund.amount,
  }
}

/**
 * Generate a Stripe dashboard login link for a connected account (store owner).
 */
export async function getExpressDashboardLink(
  connectedAccountId: string,
): Promise<string> {
  const loginLink = await stripe.accounts.createLoginLink(connectedAccountId)
  return loginLink.url
}
