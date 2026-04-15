'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'

import { PRODUCT_CATEGORIES, PRODUCT_UNITS } from '@/lib/marketplace/constants'

export type StoreItem = { _id: string; name: string }

export type SellerRequestItem = {
  _id: string
  storeId?: string
  storeName?: string
  storeLogo?: string
  productName?: string
  productCategory?: string
  productPrice?: string
  productUnit?: string
  availableQuantity?: number
  commissionOfferPercent?: number
  status?: 'pending' | 'approved' | 'rejected'
  imageUrls?: string[]
  pickupLocation?: { address?: string }
  createdAt?: string
  negotiation?: { counterOfferPercent?: number; counterMessage?: string; sellerAcceptedAt?: string }
}

export type SellerEarningItem = {
  _id: string
  grocery?: { _id?: string; name?: string; image?: string; storeId?: string }
  quantity?: number
  itemTotal?: number
  sellerShare?: number
  payoutStatus?: string
  createdAt?: string
}

const safeText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

export function useSellerWorkspace() {
  const [stores, setStores] = useState<StoreItem[]>([])
  const [requests, setRequests] = useState<SellerRequestItem[]>([])
  const [earnings, setEarnings] = useState<SellerEarningItem[]>([])
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [productName, setProductName] = useState('')
  const [productDescription, setProductDescription] = useState('')
  const [productCategory, setProductCategory] = useState<string>(PRODUCT_CATEGORIES[0] ?? '')
  const [productUnit, setProductUnit] = useState<string>(PRODUCT_UNITS[4] ?? 'piece')
  const [productPrice, setProductPrice] = useState('')
  const [availableQuantity, setAvailableQuantity] = useState('1')
  const [pickupLocation, setPickupLocation] = useState('')
  const [suggestedStore, setSuggestedStore] = useState('')
  const [commissionOfferPercentage, setCommissionOfferPercentage] = useState('20')
  const [images, setImages] = useState<File[]>([])
  const fileRef = useRef<HTMLInputElement | null>(null)

  const resetForm = useCallback(() => {
    setProductName('')
    setProductDescription('')
    setProductPrice('')
    setAvailableQuantity('1')
    setPickupLocation('')
    setCommissionOfferPercentage('20')
    setImages([])
    if (fileRef.current) fileRef.current.value = ''
  }, [])

  const stats = useMemo(() => {
    const totalEarnings = earnings.reduce(
      (sum, row) => sum + (typeof row.sellerShare === 'number' ? row.sellerShare : 0),
      0,
    )
    const grossRevenue = earnings.reduce(
      (sum, row) => sum + (typeof row.itemTotal === 'number' ? row.itemTotal : 0),
      0,
    )
    const pendingRequests = requests.filter((request) => request.status === 'pending').length
    const approvedRequests = requests.filter((request) => request.status === 'approved').length
    const rejectedRequests = requests.filter((request) => request.status === 'rejected').length
    const sellingProducts = new Set(
      earnings.map((row) => row.grocery?._id).filter((value): value is string => Boolean(value)),
    ).size
    const connectedStores = new Set(
      requests.map((request) => request.storeId).filter((value): value is string => Boolean(value)),
    ).size
    const requestAcceptanceRate = requests.length ? Math.round((approvedRequests / requests.length) * 100) : 0

    return {
      totalEarnings,
      grossRevenue,
      pendingRequests,
      approvedRequests,
      rejectedRequests,
      totalRequests: requests.length,
      sellingProducts,
      connectedStores: Math.max(connectedStores, stores.length),
      requestAcceptanceRate,
    }
  }, [earnings, requests, stores.length])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [storesRes, requestsRes, earningsRes] = await Promise.all([
        fetch('/api/user/stores', { credentials: 'include' }),
        fetch('/api/user/seller-requests?limit=50', { credentials: 'include' }),
        fetch('/api/user/seller-earnings?limit=24', { credentials: 'include' }),
      ])

      const storesPayload = (await storesRes.json().catch(() => null)) as { items?: StoreItem[]; message?: string } | null
      if (storesRes.ok) {
        const items = Array.isArray(storesPayload?.items) ? storesPayload.items : []
        setStores(items)
        if (!suggestedStore && items[0]?._id) setSuggestedStore(items[0]._id)
      }

      const requestsPayload = (await requestsRes.json().catch(() => null)) as { items?: SellerRequestItem[]; message?: string } | null
      if (requestsRes.ok) setRequests(Array.isArray(requestsPayload?.items) ? requestsPayload.items : [])

      const earningsPayload = (await earningsRes.json().catch(() => null)) as { items?: SellerEarningItem[]; message?: string } | null
      if (earningsRes.ok) setEarnings(Array.isArray(earningsPayload?.items) ? earningsPayload.items : [])

      if (!storesRes.ok) throw new Error(storesPayload?.message || 'Failed to load stores')
      if (!requestsRes.ok) throw new Error(requestsPayload?.message || 'Failed to load requests')
      if (!earningsRes.ok) throw new Error(earningsPayload?.message || 'Failed to load earnings')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to load seller workspace')
    } finally {
      setLoading(false)
    }
  }, [suggestedStore])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  const onPickImages = useCallback((files: FileList | null) => {
    if (!files) return
    const picked = Array.from(files).slice(0, 6)
    for (const file of picked) {
      if (!file.type.startsWith('image/')) {
        toast.error('Only images are allowed')
        return
      }
      if (file.size > 8 * 1024 * 1024) {
        toast.error('Each image must be under 8 MB')
        return
      }
    }
    setImages(picked)
  }, [])

  const submit = useCallback(async () => {
    if (submitting) return
    if (!safeText(productName) || !safeText(productDescription) || !safeText(productPrice) || !safeText(pickupLocation)) {
      toast.error('Please fill product name, description, price, and pickup location.')
      return
    }
    if (!suggestedStore) {
      toast.error('Select a store first.')
      return
    }
    if (!images.length) {
      toast.error('Upload at least one image.')
      return
    }

    setSubmitting(true)
    try {
      const formData = new FormData()
      formData.append('product_name', safeText(productName))
      formData.append('product_description', safeText(productDescription))
      formData.append('product_category', productCategory)
      formData.append('product_unit', productUnit)
      formData.append('product_price', safeText(productPrice))
      formData.append('available_quantity', safeText(availableQuantity) || '1')
      formData.append('pickup_location', safeText(pickupLocation))
      formData.append('suggested_store', suggestedStore)
      formData.append('commission_offer_percentage', safeText(commissionOfferPercentage) || '0')
      for (const image of images) formData.append('product_images', image)

      const response = await fetch('/api/user/seller-requests', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      })
      const payload = (await response.json().catch(() => null)) as { message?: string } | null
      if (!response.ok) throw new Error(payload?.message || `Request failed (${response.status})`)

      toast.success('Product request submitted.')
      resetForm()
      await loadAll()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to submit request')
    } finally {
      setSubmitting(false)
    }
  }, [
    availableQuantity,
    commissionOfferPercentage,
    images,
    loadAll,
    pickupLocation,
    productCategory,
    productDescription,
    productName,
    productPrice,
    productUnit,
    resetForm,
    suggestedStore,
    submitting,
  ])

  const actOnRequest = useCallback(
    async (requestId: string, action: 'accept_counter' | 'cancel') => {
      try {
        const response = await fetch(`/api/user/seller-requests/${encodeURIComponent(requestId)}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action }),
        })
        const payload = (await response.json().catch(() => null)) as { message?: string } | null
        if (!response.ok) throw new Error(payload?.message || 'Action failed')
        toast.success(action === 'cancel' ? 'Request cancelled.' : 'Counter offer accepted.')
        await loadAll()
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Action failed')
      }
    },
    [loadAll],
  )

  return {
    stores,
    requests,
    earnings,
    loading,
    submitting,
    productName,
    setProductName,
    productDescription,
    setProductDescription,
    productCategory,
    setProductCategory,
    productUnit,
    setProductUnit,
    productPrice,
    setProductPrice,
    availableQuantity,
    setAvailableQuantity,
    pickupLocation,
    setPickupLocation,
    suggestedStore,
    setSuggestedStore,
    commissionOfferPercentage,
    setCommissionOfferPercentage,
    images,
    fileRef,
    loadAll,
    onPickImages,
    submit,
    actOnRequest,
    stats,
  }
}
