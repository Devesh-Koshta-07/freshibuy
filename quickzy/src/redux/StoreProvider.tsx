'use client'
import React, { useEffect } from 'react'
import { Provider } from 'react-redux'
import { store } from './store'
import { normalizeCartItems, setCartData, type CartItem } from './cartSlice'

function StoreProvider({children}:{children:React.ReactNode}) {
  useEffect(() => {
    const CART_STORAGE_KEY = 'freshiby_cart_v1'

    const isNonEmptyString = (value: unknown): value is string =>
      typeof value === 'string' && value.trim().length > 0

    const isCartItem = (value: unknown): value is CartItem => {
      if (!value || typeof value !== 'object') return false
      const item = value as Record<string, unknown>
      return (
        isNonEmptyString(item._id) &&
        isNonEmptyString(item.name) &&
        isNonEmptyString(item.category) &&
        isNonEmptyString(item.price) &&
        isNonEmptyString(item.unit) &&
        isNonEmptyString(item.image) &&
        typeof item.quantity === 'number' &&
        Number.isFinite(item.quantity) &&
        item.quantity > 0
      )
    }

    const sanitizeCart = (value: unknown): CartItem[] => {
      if (!Array.isArray(value)) return []
      const items: CartItem[] = []
      for (const entry of value) {
        if (!isCartItem(entry)) continue
        items.push({ ...entry, quantity: Math.max(1, Math.floor(entry.quantity)) })
      }
      return normalizeCartItems(items)
    }

    const readStoredCart = (): CartItem[] => {
      try {
        const raw = localStorage.getItem(CART_STORAGE_KEY)
        if (!raw) return []
        return sanitizeCart(JSON.parse(raw) as unknown)
      } catch {
        return []
      }
    }

    const storedCart = readStoredCart()
    if (!store.getState().cart.cartData.length && storedCart.length) {
      store.dispatch(setCartData(storedCart))
    }

    let lastSaved = ''
    const saveCart = () => {
      try {
        const cart = store.getState().cart.cartData
        const next = JSON.stringify(cart)
        if (next === lastSaved) return
        lastSaved = next
        localStorage.setItem(CART_STORAGE_KEY, next)
      } catch {
        // ignore quota/serialize errors
      }
    }

    saveCart()
    const unsubscribe = store.subscribe(saveCart)

    const onStorage = (event: StorageEvent) => {
      if (event.key !== CART_STORAGE_KEY) return
      if (event.newValue === lastSaved) return

      if (event.newValue == null) {
        store.dispatch(setCartData([]))
        return
      }

      try {
        const next = sanitizeCart(JSON.parse(event.newValue) as unknown)
        store.dispatch(setCartData(next))
      } catch {
        // ignore parse errors
      }
    }

    window.addEventListener('storage', onStorage)
    return () => {
      unsubscribe()
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return (
     <Provider store={store}>
        {children}
     </Provider>
  )
}

export default StoreProvider
