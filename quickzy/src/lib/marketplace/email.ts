type SendEmailPayload = {
  to: string
  subject: string
  html: string
  text?: string
}

export async function sendMarketplaceEmail(payload: SendEmailPayload) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.MARKETPLACE_EMAIL_FROM

  if (!apiKey || !from) {
    if (process.env.NODE_ENV !== 'production') {
      console.log('[marketplace/email] Skipping email (missing RESEND_API_KEY or MARKETPLACE_EMAIL_FROM):', {
        to: payload.to,
        subject: payload.subject,
      })
    }
    return { ok: false, skipped: true }
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      if (process.env.NODE_ENV !== 'production') {
        console.warn('[marketplace/email] Failed to send email:', response.status, body)
      }
      return { ok: false, skipped: false }
    }

    return { ok: true, skipped: false }
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[marketplace/email] Failed to send email:', error)
    }
    return { ok: false, skipped: false }
  }
}

