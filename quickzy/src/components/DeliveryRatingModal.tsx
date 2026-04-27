'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Star, Loader2, X, Send } from 'lucide-react'
import toast from 'react-hot-toast'

/**
 * DeliveryRatingModal
 *
 * Shown after an order is delivered so the customer can rate the delivery boy
 * out of 5 stars. The rating updates the delivery boy's priority tier.
 */
export default function DeliveryRatingModal({
  orderId,
  deliveryBoyName,
  onClose,
  onRated,
}: {
  orderId: string
  deliveryBoyName?: string
  onClose: () => void
  onRated?: (score: number) => void
}) {
  const [score, setScore] = useState(0)
  const [hoveredScore, setHoveredScore] = useState(0)
  const [review, setReview] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const labels: Record<number, string> = {
    1: 'Poor',
    2: 'Fair',
    3: 'Good',
    4: 'Great',
    5: 'Excellent!',
  }

  const handleSubmit = async () => {
    if (score < 1) {
      toast.error('Please select a star rating')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(`/api/delivery/rate/${orderId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ score, review }),
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.message || 'Failed to submit rating')
      }

      toast.success(data.message || 'Rating submitted!')
      onRated?.(score)
      onClose()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit rating')
    } finally {
      setSubmitting(false)
    }
  }

  const displayScore = hoveredScore || score

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
        onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative w-full max-w-md overflow-hidden rounded-[2rem] border border-white/35 bg-white/95 p-8 shadow-2xl backdrop-blur-2xl dark:border-white/10 dark:bg-[#0f1814]/95"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute right-5 top-5 rounded-full p-1.5 text-black/30 transition hover:bg-black/5 hover:text-black/60 dark:text-white/30 dark:hover:bg-white/10 dark:hover:text-white/60"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Header */}
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-400 to-orange-500 shadow-[0_18px_50px_-20px_rgba(245,158,11,0.6)]">
              <Star className="h-8 w-8 text-white" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-[#052614] dark:text-white">
              Rate Your Delivery
            </h2>
            {deliveryBoyName && (
              <p className="mt-2 text-sm text-[#6b8176] dark:text-white/50">
                How was your delivery experience with <span className="font-semibold text-[#052614] dark:text-white">{deliveryBoyName}</span>?
              </p>
            )}
          </div>

          {/* Stars */}
          <div className="mt-6 flex justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onMouseEnter={() => setHoveredScore(star)}
                onMouseLeave={() => setHoveredScore(0)}
                onClick={() => setScore(star)}
                className="group relative p-1 transition-transform hover:scale-110"
              >
                <Star
                  className={`h-10 w-10 transition-all duration-200 ${
                    star <= displayScore
                      ? 'fill-amber-400 text-amber-400 drop-shadow-[0_4px_12px_rgba(251,191,36,0.4)]'
                      : 'fill-transparent text-black/15 dark:text-white/15'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Label */}
          <div className="mt-3 h-6 text-center">
            {displayScore > 0 && (
              <motion.p
                key={displayScore}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-sm font-bold text-amber-600 dark:text-amber-400"
              >
                {labels[displayScore]}
              </motion.p>
            )}
          </div>

          {/* Review text */}
          <div className="mt-4">
            <textarea
              value={review}
              onChange={(e) => setReview(e.target.value)}
              placeholder="Tell us more (optional)..."
              maxLength={500}
              rows={3}
              className="w-full resize-none rounded-2xl border border-black/10 bg-black/3 px-4 py-3 text-sm font-semibold text-[#052614] placeholder-black/25 outline-none transition focus:border-amber-400/50 focus:ring-2 focus:ring-amber-400/20 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder-white/25"
            />
            <p className="mt-1 text-right text-[10px] text-black/30 dark:text-white/20">
              {review.length}/500
            </p>
          </div>

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={submitting || score < 1}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 py-4 text-sm font-bold text-white shadow-[0_18px_40px_-20px_rgba(245,158,11,0.55)] transition hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <>
                <Send className="h-4 w-4" />
                Submit Rating
              </>
            )}
          </button>

          <p className="mt-3 text-center text-[10px] text-black/30 dark:text-white/20">
            Your rating helps delivery partners earn better rewards
          </p>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
