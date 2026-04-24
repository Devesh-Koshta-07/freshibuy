'use client'

import React, { useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { Clock, Globe, Loader2, Mail, MapPin, Navigation, Phone, Save, Store as StoreIcon, Upload } from 'lucide-react'
import toast from 'react-hot-toast'

type PlainStoreProfile = {
  name: string
  logo?: string
  banner?: string
  address?: string
  about?: string
  phone?: string
  email?: string
  businessHours?: string
  website?: string
  latitude?: number
  longitude?: number
  radiusKm?: number
}

const asNumberOrNull = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return null
  const numeric = Number(trimmed)
  return Number.isFinite(numeric) ? numeric : null
}

export default function StoreProfileClient({
  initialProfile,
  errorMessage,
}: {
  initialProfile: PlainStoreProfile
  errorMessage: string | null
}) {
  const [name, setName] = useState(initialProfile.name ?? '')
  const [address, setAddress] = useState(initialProfile.address ?? '')
  const [about, setAbout] = useState(initialProfile.about ?? '')
  const [phone, setPhone] = useState(initialProfile.phone ?? '')
  const [email, setEmail] = useState(initialProfile.email ?? '')
  const [businessHours, setBusinessHours] = useState(initialProfile.businessHours ?? '')
  const [website, setWebsite] = useState(initialProfile.website ?? '')
  const [latitude, setLatitude] = useState(
    typeof initialProfile.latitude === 'number' ? String(initialProfile.latitude) : '',
  )
  const [longitude, setLongitude] = useState(
    typeof initialProfile.longitude === 'number' ? String(initialProfile.longitude) : '',
  )
  const [radiusKm, setRadiusKm] = useState(typeof initialProfile.radiusKm === 'number' ? String(initialProfile.radiusKm) : '10')
  const [logoUrl, setLogoUrl] = useState<string | undefined>(initialProfile.logo)
  const [bannerUrl, setBannerUrl] = useState<string | undefined>(initialProfile.banner)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [bannerFile, setBannerFile] = useState<File | null>(null)

  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const bannerInputRef = useRef<HTMLInputElement>(null)

  const previewUrl = useMemo(() => {
    if (!logoFile) return null
    return URL.createObjectURL(logoFile)
  }, [logoFile])

  const normalizedName = name.trim()

  const labelClass =
    'mb-1.5 block text-xs font-semibold uppercase tracking-[0.18em] text-[#335044] dark:text-white/60'
  const fieldClass =
    'w-full rounded-2xl border border-white/55 bg-white/60 px-4 py-2.5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur outline-none placeholder:text-[#6b8176] focus:outline-none focus:ring-2 focus:ring-emerald-400/35 dark:border-white/10 dark:bg-white/5 dark:text-white dark:placeholder:text-white/45 sm:py-3'

  const handlePickLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported in this browser.')
      return
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(String(pos.coords.latitude))
        setLongitude(String(pos.coords.longitude))
        toast.success('Location captured.')
      },
      () => {
        toast.error('Could not get your location.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const handleSave = async () => {
    if (saving) return

    const payload: Record<string, unknown> = {}

    if (!normalizedName) {
      toast.error('Store name is required.')
      return
    }
    payload.name = normalizedName
    payload.address = address.trim()
    payload.about = about.trim()
    payload.phone = phone.trim()
    payload.email = email.trim()
    payload.businessHours = businessHours.trim()
    payload.website = website.trim()

    if (bannerUrl) {
      payload.banner = bannerUrl
    }

    const lat = asNumberOrNull(latitude)
    const lng = asNumberOrNull(longitude)
    const radius = asNumberOrNull(radiusKm)

    if (latitude.trim() && lat === null) {
      toast.error('Invalid latitude.')
      return
    }
    if (longitude.trim() && lng === null) {
      toast.error('Invalid longitude.')
      return
    }
    if (radiusKm.trim() && radius === null) {
      toast.error('Invalid radius.')
      return
    }

    if (lat !== null) payload.latitude = lat
    if (lng !== null) payload.longitude = lng
    if (radius !== null) payload.radiusKm = radius

    setSaving(true)
    try {
      const response = await fetch('/api/admin/store-profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = (await response.json().catch(() => null)) as { message?: string } | null
      if (!response.ok) {
        const message = data?.message?.trim() || `Failed to save (${response.status}).`
        throw new Error(message)
      }

      toast.success('Store profile saved.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save store profile.')
    } finally {
      setSaving(false)
    }
  }

  const handleUploadLogo = async () => {
    if (!logoFile || uploading) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('logo', logoFile)

      const response = await fetch('/api/admin/store-profile', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      })

      const data = (await response.json().catch(() => null)) as { message?: string; logo?: string } | null
      if (!response.ok) {
        const message = data?.message?.trim() || `Logo upload failed (${response.status}).`
        throw new Error(message)
      }

      if (!data?.logo) {
        throw new Error('Logo upload failed.')
      }

      setLogoUrl(data.logo)
      setLogoFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      toast.success('Logo updated.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to upload logo.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <header className="max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-emerald-700/85 dark:text-emerald-300/85">
          FRESHIBY Admin
        </p>
        <h1 className="mt-2 text-4xl font-extrabold leading-[1.05] tracking-[-0.045em] text-[#052614] dark:text-white sm:text-[2.85rem]">
          Store Profile
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#335044] dark:text-white/60">
          Control your branding, store coordinates, and the rider radius used for delivery assignment coverage.
        </p>
      </header>

      {errorMessage ? (
        <div className="mt-8 rounded-[1.65rem] border border-red-200 bg-red-500/10 p-4 text-sm font-semibold text-red-800 shadow-sm backdrop-blur dark:border-red-400/20 dark:bg-red-500/10 dark:text-red-200">
          {errorMessage}
        </div>
      ) : null}

      <section className="mt-8 overflow-hidden rounded-[1.9rem] border border-white/35 bg-white/55 shadow-[0_24px_70px_-56px_rgba(7,26,19,0.55)] backdrop-blur-2xl dark:border-white/10 dark:bg-white/5">
        <div className="border-b border-black/5 px-6 py-6 dark:border-white/10 sm:px-7">
          <div className="flex items-start gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl border border-emerald-200 bg-emerald-500/10 text-emerald-700 shadow-sm dark:border-emerald-400/20 dark:text-emerald-200">
              <StoreIcon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#6b8176] dark:text-white/45">
                Public details
              </p>
              <h2 className="mt-2 text-lg font-extrabold tracking-[-0.02em] text-[#052614] dark:text-white">
                Store settings
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Keep your store name, location, and logo current for customers.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-7">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={labelClass}>Store Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Fresh Mart"
                maxLength={80}
                className={fieldClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>Address</label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Store address (optional)"
                rows={3}
                className={`${fieldClass} resize-none`}
              />
            </div>

            <div>
              <label className={labelClass}>Latitude</label>
              <input
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="18.5204"
                inputMode="decimal"
                className={fieldClass}
              />
            </div>

            <div>
              <label className={labelClass}>Longitude</label>
              <input
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="73.8567"
                inputMode="decimal"
                className={fieldClass}
              />
            </div>

            <div>
              <label className={labelClass}>Delivery Radius (km)</label>
              <input
                value={radiusKm}
                onChange={(e) => setRadiusKm(e.target.value)}
                placeholder="5"
                inputMode="decimal"
                className={fieldClass}
              />
              <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">
                Tip
              </p>
              <p className="mt-1 text-sm leading-7 text-[#335044] dark:text-white/60">
                This radius is used when Freshiby shows assignable delivery boys and broadcasts out-for-delivery requests.
              </p>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={handlePickLocation}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
              >
                <MapPin className="h-4 w-4" />
                Use my location
              </button>
            </div>

            {/* About / Bio */}
            <div className="sm:col-span-2">
              <label className={labelClass}>About Your Store</label>
              <textarea
                value={about}
                onChange={(e) => setAbout(e.target.value)}
                placeholder="Tell customers about your store — what makes it special, what you sell, your story..."
                rows={3}
                maxLength={500}
                className={`${fieldClass} resize-none`}
              />
              <p className="mt-1 text-right text-[10px] text-white/30">{about.length}/500</p>
            </div>

            {/* Contact Info */}
            <div>
              <label className={labelClass}><Phone className="inline h-3 w-3 mr-1" />Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                type="tel"
                className={fieldClass}
              />
            </div>

            <div>
              <label className={labelClass}><Mail className="inline h-3 w-3 mr-1" />Email</label>
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="store@example.com"
                type="email"
                className={fieldClass}
              />
            </div>

            <div>
              <label className={labelClass}><Clock className="inline h-3 w-3 mr-1" />Business Hours</label>
              <input
                value={businessHours}
                onChange={(e) => setBusinessHours(e.target.value)}
                placeholder="Mon-Sat: 9am - 9pm, Sun: 10am - 6pm"
                className={fieldClass}
              />
            </div>

            <div>
              <label className={labelClass}><Globe className="inline h-3 w-3 mr-1" />Website / Social Link</label>
              <input
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://instagram.com/yourstore"
                className={fieldClass}
              />
            </div>
          </div>

          <div className="mt-7 grid gap-6 sm:grid-cols-2">
            <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Store Logo</p>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Upload a square logo for best results.
              </p>

              <div className="mt-5 flex items-center gap-4">
                <div className="relative h-16 w-16 overflow-hidden rounded-2xl border border-white/55 bg-white/40 shadow-sm dark:border-white/10 dark:bg-white/5">
                  {previewUrl || logoUrl ? (
                    <Image src={previewUrl || logoUrl!} alt="" fill className="object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-[#6b8176] dark:text-white/45">
                      <Navigation className="h-5 w-5" />
                    </div>
                  )}
                </div>

                <div className="flex-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setLogoFile(e.target.files?.[0] ?? null)}
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-4 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
                  >
                    <Upload className="h-4 w-4" />
                    Choose file
                  </button>

                  <button
                    type="button"
                    onClick={handleUploadLogo}
                    disabled={!logoFile || uploading}
                    className={[
                      'mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold text-white shadow-[0_18px_40px_-26px_rgba(16,185,129,0.62)] transition',
                      logoFile && !uploading
                        ? 'bg-gradient-to-r from-emerald-600 to-green-500 hover:-translate-y-0.5'
                        : 'cursor-not-allowed bg-white/30 text-[#335044] shadow-sm backdrop-blur dark:bg-white/10 dark:text-white/60',
                    ].join(' ')}
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    {uploading ? 'Uploading...' : 'Upload Logo'}
                  </button>
                </div>
              </div>
            </div>

            {/* Banner Upload */}
            <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Store Banner</p>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Upload a wide banner image (16:9 ratio recommended).
              </p>

              {bannerUrl && (
                <div className="mt-3 relative h-28 overflow-hidden rounded-2xl border border-white/20">
                  <Image src={bannerUrl} alt="Banner" fill className="object-cover" />
                </div>
              )}

              <div className="mt-3">
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    setBannerFile(file)
                    const formData = new FormData()
                    formData.append('file', file)
                    try {
                      setUploading(true)
                      const res = await fetch('/api/upload/image', { method: 'POST', body: formData })
                      const data = await res.json()
                      if (data.url) {
                        setBannerUrl(data.url)
                        toast.success('Banner uploaded!')
                      } else throw new Error(data.error || 'Upload failed')
                    } catch (error: any /* eslint-disable-line @typescript-eslint/no-explicit-any */) { 
                      toast.error(error.message || 'Banner upload failed') 
                    } finally {
                      setUploading(false)
                      if (bannerInputRef.current) bannerInputRef.current.value = ''
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={uploading}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/55 bg-white/60 px-5 text-sm font-semibold text-[#0c2c1b] shadow-sm backdrop-blur transition hover:bg-emerald-100/60 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-emerald-400/10"
                >
                  {uploading && bannerFile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {uploading && bannerFile ? 'Uploading...' : bannerUrl ? 'Change Banner' : 'Upload Banner'}
                </button>

              </div>
            </div>

            <div className="rounded-[1.65rem] border border-white/55 bg-white/60 p-5 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6b8176] dark:text-white/45">Preview</p>
              <p className="mt-2 text-sm leading-7 text-[#335044] dark:text-white/60">
                Customers see this store name on product cards.
              </p>

              <div className="mt-5 flex items-center gap-3 rounded-[1.65rem] border border-white/55 bg-white/50 px-4 py-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                <div className="relative h-12 w-12 overflow-hidden rounded-2xl border border-white/55 bg-white/40 shadow-sm dark:border-white/10 dark:bg-white/5">
                  {logoUrl ? (
                    <Image src={logoUrl} alt="" fill className="object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center text-[#6b8176] dark:text-white/45">
                      <StoreIcon className="h-5 w-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#052614] dark:text-white">
                    {normalizedName || 'Your store'}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-semibold text-[#6b8176] dark:text-white/45">
                    Sold by {normalizedName || 'your store'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 px-6 text-sm font-semibold text-white shadow-[0_20px_44px_-26px_rgba(16,185,129,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_28px_62px_-32px_rgba(16,185,129,0.75)] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

