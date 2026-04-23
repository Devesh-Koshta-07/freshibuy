/**
 * WhatsApp Cloud API integration for Freshiby notifications.
 *
 * Uses the Meta WhatsApp Business Cloud API to send template messages.
 * Requires: WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN env vars.
 *
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 */

const WHATSAPP_API = "https://graph.facebook.com/v21.0"

type WhatsAppTemplateParams = {
  to: string          // E.164 format phone number (e.g., "+919876543210")
  templateName: string
  languageCode?: string
  bodyParams?: string[]  // Template body parameter values
}

type WhatsAppTextParams = {
  to: string
  text: string
}

/**
 * Check if WhatsApp credentials are configured.
 */
export function isWhatsAppConfigured(): boolean {
  return !!(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN)
}

/**
 * Send a WhatsApp template message.
 * Templates must be pre-approved in Meta Business Manager.
 */
export async function sendWhatsAppTemplate(params: WhatsAppTemplateParams): Promise<{
  success: boolean
  messageId?: string
  error?: string
}> {
  if (!isWhatsAppConfigured()) {
    return { success: false, error: "WhatsApp not configured" }
  }

  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN!

  const bodyComponents = params.bodyParams?.length
    ? [
        {
          type: "body",
          parameters: params.bodyParams.map((text) => ({
            type: "text",
            text: text.slice(0, 1024),
          })),
        },
      ]
    : []

  try {
    const res = await fetch(`${WHATSAPP_API}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: params.to.replace(/[^+\d]/g, ""),
        type: "template",
        template: {
          name: params.templateName,
          language: { code: params.languageCode || "en" },
          components: bodyComponents,
        },
      }),
    })

    const data = await res.json()

    if (!res.ok) {
      console.error("[whatsapp] Template send failed:", data)
      return { success: false, error: data?.error?.message || "Send failed" }
    }

    const messageId = data?.messages?.[0]?.id
    return { success: true, messageId }
  } catch (error) {
    console.error("[whatsapp] Network error:", error)
    return { success: false, error: String(error) }
  }
}

/**
 * Send a plain text WhatsApp message (only for testing / approved numbers).
 */
export async function sendWhatsAppText(params: WhatsAppTextParams): Promise<{
  success: boolean
  messageId?: string
  error?: string
}> {
  if (!isWhatsAppConfigured()) {
    return { success: false, error: "WhatsApp not configured" }
  }

  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN!

  try {
    const res = await fetch(`${WHATSAPP_API}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: params.to.replace(/[^+\d]/g, ""),
        type: "text",
        text: { body: params.text.slice(0, 4096) },
      }),
    })

    const data = await res.json()

    if (!res.ok) {
      console.error("[whatsapp] Text send failed:", data)
      return { success: false, error: data?.error?.message || "Send failed" }
    }

    const messageId = data?.messages?.[0]?.id
    return { success: true, messageId }
  } catch (error) {
    console.error("[whatsapp] Network error:", error)
    return { success: false, error: String(error) }
  }
}

// ── Pre-defined templates for Freshiby events ──

export const FRESHIBY_TEMPLATES = {
  /** Sent when a demanded product becomes available */
  demandFulfilled: (productName: string, storeName: string) => ({
    templateName: "demand_fulfilled",
    bodyParams: [productName, storeName],
  }),

  /** Sent when an order is confirmed */
  orderConfirmed: (orderId: string, eta: string) => ({
    templateName: "order_confirmed",
    bodyParams: [orderId, eta],
  }),

  /** Sent when an order is delivered */
  orderDelivered: (orderId: string) => ({
    templateName: "order_delivered",
    bodyParams: [orderId],
  }),

  /** Sent when credits are earned */
  creditsEarned: (amount: string, reason: string) => ({
    templateName: "credits_earned",
    bodyParams: [amount, reason],
  }),

  /** Sent to store owner when payment is received */
  paymentReceived: (amount: string, orderId: string) => ({
    templateName: "payment_received",
    bodyParams: [amount, orderId],
  }),
} as const
