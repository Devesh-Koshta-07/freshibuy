'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { Heart } from 'lucide-react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'

interface WishlistButtonProps {
  productId: string
  isWishlisted?: boolean
  isLoggedIn?: boolean
  onToggle?: (productId: string, wishlisted: boolean) => void
  size?: number
  className?: string
}

export default function WishlistButton({
  productId,
  isWishlisted: initialWishlisted = false,
  isLoggedIn,
  onToggle,
  size = 20,
  className = '',
}: WishlistButtonProps) {
  const router = useRouter()
  const { status } = useSession()
  const [wishlisted, setWishlisted] = useState(Boolean(initialWishlisted))
  const [loading, setLoading] = useState(false)
  const canUseWishlist = typeof isLoggedIn === 'boolean' ? isLoggedIn : status === 'authenticated'

  useEffect(() => {
    setWishlisted(Boolean(initialWishlisted))
  }, [initialWishlisted, productId])

  const handleClick = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    if (!canUseWishlist) {
      router.push('/signin')
      return
    }

    setLoading(true)
    const newState = !wishlisted

    try {
      const res = await fetch('/api/user/wishlist', {
        method: newState ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      })

      if (res.ok) {
        setWishlisted(newState)
        onToggle?.(productId, newState)
      }
    } catch (err) {
      console.error('Wishlist toggle failed:', err)
    } finally {
      setLoading(false)
    }
  }, [wishlisted, canUseWishlist, productId, router, onToggle])

  return (
    <motion.button
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.85 }}
      onClick={handleClick}
      disabled={loading}
      className={`relative flex items-center justify-center w-8 h-8 rounded-full transition-all duration-200 ${
        wishlisted
          ? 'bg-red-50 dark:bg-red-500/20'
          : 'bg-white/80 dark:bg-gray-800/80 hover:bg-white dark:hover:bg-gray-700'
      } shadow-sm backdrop-blur-sm ${className}`}
      aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
    >
      <Heart
        size={size}
        className={`transition-all duration-200 ${
          wishlisted
            ? 'fill-red-500 text-red-500'
            : 'text-gray-400 hover:text-red-400'
        }`}
      />
      {wishlisted && (
        <motion.div
          initial={{ scale: 0, opacity: 1 }}
          animate={{ scale: 2, opacity: 0 }}
          transition={{ duration: 0.4 }}
          className="absolute inset-0 rounded-full border-2 border-red-400"
        />
      )}
    </motion.button>
  )
}
