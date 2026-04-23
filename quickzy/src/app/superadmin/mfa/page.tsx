'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Shield, Loader2, QrCode, CheckCircle, AlertTriangle, KeyRound, Copy, Download } from 'lucide-react'
import toast from 'react-hot-toast'

const cardClass =
  'rounded-[1.75rem] border border-white/35 bg-white/60 p-6 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5'

type SetupState = 'idle' | 'loading' | 'qr' | 'verifying' | 'codes' | 'done'

export default function MfaSetupPage() {
  const [state, setState] = useState<SetupState>('idle')
  const [secret, setSecret] = useState('')
  const [qrUrl, setQrUrl] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([])

  const handleSetup = async () => {
    setState('loading')
    setError('')
    try {
      const res = await fetch('/api/superadmin/mfa/setup', {
        method: 'POST',
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)

      setSecret(data.secret)
      setQrUrl(data.qrCodeDataUrl)
      setRecoveryCodes(data.recoveryCodes || [])
      setState('qr')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Setup failed')
      setState('idle')
    }
  }

  const handleVerify = async () => {
    if (code.length !== 6) {
      setError('Enter a 6-digit code')
      return
    }
    setState('verifying')
    setError('')
    try {
      const res = await fetch('/api/superadmin/mfa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code, secret, recoveryCodes }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.message)

      setState('codes')
      toast.success('MFA enabled successfully!')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Verification failed')
      setState('qr')
    }
  }

  return (
    <div className="space-y-8">
      <motion.header initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-red-600/80 dark:text-red-400/80">
          SECURITY
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.04em] text-[#052614] dark:text-white">
          Two-Factor Authentication
        </h1>
        <p className="mt-2 text-sm text-[#335044] dark:text-white/60">
          Protect your Super Admin account with TOTP-based multi-factor authentication.
        </p>
      </motion.header>

      {/* Step 1: Start setup */}
      {state === 'idle' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`${cardClass} max-w-lg`}
        >
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 shadow-lg">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#052614] dark:text-white">
                Enable MFA
              </h2>
              <p className="mt-1 text-sm text-[#6b8176] dark:text-white/50">
                Use Google Authenticator, Authy, or any TOTP-compatible app.
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </div>
          )}

          <button
            onClick={handleSetup}
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-rose-600 px-6 py-3 text-sm font-bold text-white shadow-[0_14px_35px_-14px_rgba(239,68,68,0.5)] transition hover:-translate-y-0.5"
          >
            <QrCode className="h-5 w-5" />
            Generate QR Code
          </button>
        </motion.div>
      )}

      {/* Loading */}
      {state === 'loading' && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-red-500" />
        </div>
      )}

      {/* Step 2: Scan QR + Enter Code */}
      {state === 'qr' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`${cardClass} max-w-lg`}
        >
          <h2 className="text-lg font-bold text-[#052614] dark:text-white">
            Scan the QR Code
          </h2>
          <p className="mt-1 text-sm text-[#6b8176] dark:text-white/50">
            Open your authenticator app and scan this QR code, then enter the 6-digit code below.
          </p>

          {qrUrl && (
            <div className="mt-4 flex justify-center">
              <div className="rounded-2xl bg-white p-4 shadow-inner">
                <img src={qrUrl} alt="MFA QR Code" className="h-48 w-48" />
              </div>
            </div>
          )}

          <div className="mt-4 rounded-xl bg-black/5 p-3 dark:bg-white/5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6b8176] dark:text-white/40">
              Manual entry key
            </p>
            <p className="mt-1 select-all font-mono text-sm tracking-wider text-[#052614] dark:text-white">
              {secret}
            </p>
          </div>

          <div className="mt-6">
            <label className="block text-sm font-semibold text-[#335044] dark:text-white/60">
              Verification Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="mt-2 w-full rounded-xl border border-black/10 bg-white/60 px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] text-[#052614] outline-none ring-red-500/30 transition focus:ring-2 dark:border-white/10 dark:bg-white/5 dark:text-white"
              maxLength={6}
              autoFocus
            />
          </div>

          {error && (
            <div className="mt-3 flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </div>
          )}

          <button
            onClick={handleVerify}
            disabled={code.length !== 6}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-red-500 to-rose-600 py-3.5 text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5 disabled:opacity-50"
          >
            <KeyRound className="h-5 w-5" />
            Verify &amp; Enable MFA
          </button>
        </motion.div>
      )}

      {/* Verifying spinner */}
      {state === 'verifying' && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-10 w-10 animate-spin text-red-500" />
        </div>
      )}

      {/* Step 3: Recovery codes */}
      {state === 'codes' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`${cardClass} max-w-lg`}
        >
          <div className="flex items-center gap-3">
            <Download className="h-6 w-6 text-amber-500" />
            <h2 className="text-lg font-bold text-[#052614] dark:text-white">
              Save Your Recovery Codes
            </h2>
          </div>
          <p className="mt-2 text-sm text-red-600 font-semibold dark:text-red-400">
            ⚠️ These codes will NOT be shown again. Save them in a secure location.
          </p>
          <p className="mt-1 text-sm text-[#6b8176] dark:text-white/50">
            Each code can only be used once. Use them if you lose access to your authenticator app.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {recoveryCodes.map((rc, i) => (
              <div
                key={i}
                className="select-all rounded-lg bg-black/5 px-3 py-2 text-center font-mono text-sm tracking-wider text-[#052614] dark:bg-white/5 dark:text-white"
              >
                {rc}
              </div>
            ))}
          </div>

          <div className="mt-4 flex gap-3">
            <button
              onClick={() => {
                navigator.clipboard.writeText(recoveryCodes.join('\n'))
                toast.success('Codes copied to clipboard!')
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white/60 py-2.5 text-sm font-semibold text-[#052614] transition hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:text-white"
            >
              <Copy className="h-4 w-4" />
              Copy All
            </button>
            <button
              onClick={() => {
                const blob = new Blob([`Freshiby MFA Recovery Codes\n${'='.repeat(30)}\n\n${recoveryCodes.join('\n')}\n\nGenerated: ${new Date().toISOString()}\n\nKeep these codes safe!`], { type: 'text/plain' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = 'freshiby-recovery-codes.txt'
                a.click()
                URL.revokeObjectURL(url)
                toast.success('Recovery codes downloaded!')
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-white/60 py-2.5 text-sm font-semibold text-[#052614] transition hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:text-white"
            >
              <Download className="h-4 w-4" />
              Download
            </button>
          </div>

          <button
            onClick={() => setState('done')}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 py-3.5 text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5"
          >
            <CheckCircle className="h-5 w-5" />
            I&apos;ve Saved My Codes — Continue
          </button>
        </motion.div>
      )}

      {/* Step 4: Success */}
      {state === 'done' && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`${cardClass} max-w-lg border-emerald-200/50 bg-emerald-50/40 text-center dark:border-emerald-500/20 dark:bg-emerald-500/5`}
        >
          <CheckCircle className="mx-auto h-14 w-14 text-emerald-500" />
          <h2 className="mt-4 text-xl font-extrabold text-[#052614] dark:text-white">
            MFA Enabled!
          </h2>
          <p className="mt-2 text-sm text-[#335044] dark:text-white/60">
            Your Super Admin account is now protected with two-factor authentication.
            All sensitive actions (God Mode, Settings) will require your authenticator code.
          </p>
          <a
            href="/superadmin"
            className="mt-6 inline-block rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 px-8 py-3 text-sm font-bold text-white shadow-lg transition hover:-translate-y-0.5"
          >
            Back to Dashboard
          </a>
        </motion.div>
      )}

      {/* Info cards */}
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          {
            title: 'What is MFA?',
            desc: 'Multi-Factor Authentication adds a second verification step beyond your password. Even if your password is compromised, attackers need your physical device.',
          },
          {
            title: 'Supported Apps',
            desc: 'Google Authenticator, Authy, Microsoft Authenticator, 1Password, and any TOTP-compatible app.',
          },
        ].map((card) => (
          <div key={card.title} className={`${cardClass} opacity-70`}>
            <h3 className="text-sm font-bold text-[#052614] dark:text-white">
              {card.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#6b8176] dark:text-white/45">
              {card.desc}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
