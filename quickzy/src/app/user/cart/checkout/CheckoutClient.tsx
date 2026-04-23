'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, Banknote, CreditCard, Loader2, MapPin, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { useDispatch, useSelector } from 'react-redux'

import Nav from '@/components/Nav'
import { buildShortLocationLabel, persistStoredLocation, readStoredLocation } from '@/lib/locationStorage'
import { clearCart, getCartLineCount } from '@/redux/cartSlice'
import type { AppDispatch, RootState } from '@/redux/store'
import type { IUser } from '@/redux/userSlice'
import type { CheckoutMapLocation } from './CheckoutLeafletMap'
import type { GeoSearchResponse, PincodeLookupResponse } from './geo.types'

type PaymentMethod = 'online' | 'cod'

type SavedAddress = {
  _id: string
  label?: string
  fullName: string
  mobile: string
  city: string
  state: string
  pincode: string
  fullAddress: string
  latitude: number
  longitude: number
}

type CheckoutCartItem = {
  _id: string
  name: string
  image: string
  price: string
  unit: string
  quantity: number
}

const FREE_DELIVERY_THRESHOLD = 600
const DELIVERY_FEE = 40

const QZ_EASE: readonly [number, number, number, number] = [0.22, 1, 0.36, 1]

const CheckoutLeafletMap = dynamic(() => import('./CheckoutLeafletMap'), {
  ssr: false,
  loading: () => (
    <div className="relative h-[280px] w-full overflow-hidden rounded-2xl border border-[var(--freshiby-border)] bg-[rgba(28,43,28,0.82)] shadow-sm">
      <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-white/[0.06] via-white/[0.03] to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/20 to-transparent" />
      <div className="absolute left-4 top-4 rounded-full border border-white/10 bg-white/6 px-3 py-1 text-[11px] font-semibold text-[#FBBF24] backdrop-blur">
        Loading map...
      </div>
    </div>
  ),
})

const parsePrice = (value: string) => {
  const normalized = value.replace(/[^\d.-]/g, '').trim()
  const numeric = Number(normalized)
  return Number.isFinite(numeric) ? numeric : 0
}

const formatINR = (amount: number) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)

const money = (amount: number) => `${'\u20B9'}${formatINR(amount)}`

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FBBF24]"
    >
      {children}
    </label>
  )
}

function TextInput({
  id,
  value,
  onChange,
  placeholder,
  inputMode,
  type = 'text',
  autoComplete,
  maxLength,
  pattern,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  type?: string
  autoComplete?: string
  maxLength?: number
  pattern?: string
}) {
  return (
    <input
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      type={type}
      inputMode={inputMode}
      autoComplete={autoComplete}
      maxLength={maxLength}
      pattern={pattern}
      className="h-12 w-full rounded-2xl border border-[var(--freshiby-border)] bg-[rgba(26,42,42,0.96)] px-4 text-sm text-white placeholder:text-[var(--freshiby-text-soft)] shadow-sm backdrop-blur outline-none transition focus:border-[#22C55E]/45 focus:bg-[rgba(26,42,42,1)] focus:shadow-[0_0_0_4px_rgba(34,197,94,0.14)] focus:ring-2 focus:ring-[#22C55E]/25"
    />
  )
}

function TextArea({
  id,
  value,
  onChange,
  placeholder,
  rows = 4,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  rows?: number
}) {
  return (
    <textarea
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full resize-none rounded-2xl border border-[var(--freshiby-border)] bg-[rgba(26,42,42,0.96)] px-4 py-3 text-sm text-white placeholder:text-[var(--freshiby-text-soft)] shadow-sm backdrop-blur outline-none transition focus:border-[#22C55E]/45 focus:bg-[rgba(26,42,42,1)] focus:shadow-[0_0_0_4px_rgba(34,197,94,0.14)] focus:ring-2 focus:ring-[#22C55E]/25"
    />
  )
}

function PaymentOption({
  title,
  subtitle,
  icon,
  selected,
  onSelect,
  reduceMotion,
}: {
  title: string
  subtitle: string
  icon: React.ReactNode
  selected: boolean
  onSelect: () => void
  reduceMotion: boolean
}) {
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      whileHover={reduceMotion ? undefined : { y: -2 }}
      whileTap={reduceMotion ? undefined : { scale: 0.99 }}
      className={[
        'relative w-full overflow-hidden rounded-2xl border px-4 py-4 text-left backdrop-blur transition',
        selected
          ? 'border-[#22C55E]/35 bg-[rgba(34,197,94,0.1)] shadow-[0_0_0_1px_rgba(34,197,94,0.22),0_24px_60px_-42px_rgba(34,197,94,0.16)]'
          : 'border-white/10 bg-white/6 hover:border-white/16 hover:bg-white/8',
      ].join(' ')}
      aria-pressed={selected}
    >
      <div className="relative z-10 flex items-start gap-3">
        <div
          className={[
            'inline-flex h-11 w-11 items-center justify-center rounded-2xl border shadow-sm',
            selected
              ? 'border-white/14 bg-white/12'
              : 'border-white/10 bg-white/6',
          ].join(' ')}
        >
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold tracking-[-0.02em] text-white">{title}</p>
            <AnimatePresence initial={false}>
              {selected ? (
                <motion.span
                  initial={{ opacity: 0, y: 6, filter: 'blur(10px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -6, filter: 'blur(10px)' }}
                  transition={{ duration: 0.25 }}
                  className="rounded-full border border-white/14 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#4ADE80]"
                >
                  Selected
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
          <p className="mt-1 text-xs text-[var(--freshiby-text-muted)]">{subtitle}</p>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {selected ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.25, 0.4, 0.25] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 30% 0%, rgba(34,197,94,0.22) 0%, transparent 60%), radial-gradient(ellipse at 90% 75%, rgba(245,114,10,0.12) 0%, transparent 55%)',
            }}
          />
        ) : null}
      </AnimatePresence>
    </motion.button>
  )
}

function SummaryStep({
  cartData,
  subtotal,
  fullName,
  setFullName,
  phoneNumber,
  setPhoneNumber,
  onNext,
  glassCard,
}: {
  cartData: CheckoutCartItem[]
  subtotal: number
  fullName: string
  setFullName: (v: string) => void
  phoneNumber: string
  setPhoneNumber: (v: string) => void
  onNext: () => void
  glassCard: string
}) {
  const canNext = fullName.trim().length >= 3 && phoneNumber.trim().length >= 10

  return (
    <motion.section
      key="step1"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="mt-8 grid grid-cols-1 items-start gap-6 lg:mt-10 lg:grid-cols-12 lg:gap-8"
    >
      <div className="lg:col-span-8 space-y-6">
        <div className={[glassCard, 'p-6 sm:p-7'].join(' ')}>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">
            Checkout details
          </p>
          <h2 className="text-xl font-semibold tracking-[-0.03em] text-white">Identity Details</h2>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel htmlFor="fullName">Full Name</FieldLabel>
              <TextInput id="fullName" value={fullName} onChange={setFullName} placeholder="Aditi Sharma" />
            </div>
            <div className="space-y-1.5">
              <FieldLabel htmlFor="phoneNumber">Phone Number</FieldLabel>
              <TextInput
                id="phoneNumber"
                value={phoneNumber}
                onChange={setPhoneNumber}
                placeholder="98765 43210"
                inputMode="tel"
              />
            </div>
          </div>
        </div>

        <div className={[glassCard, 'p-6'].join(' ')}>
          <h2 className="text-xl font-semibold tracking-[-0.03em] text-white">Cart Summary</h2>
          <div className="mt-4 divide-y divide-[var(--freshiby-border)]">
            {cartData.map((item) => (
              <div key={item._id} className="flex items-center gap-4 py-3">
                <div className="relative h-12 w-12 flex-none rounded-xl border border-[var(--freshiby-border)] bg-white p-1 shadow-sm">
                  <Image src={item.image} alt={item.name} fill className="object-contain p-1" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium text-white">{item.name}</p>
                  <p className="text-xs text-[var(--freshiby-text-muted)]">
                    {item.quantity} x {item.unit}
                  </p>
                </div>
                <p className="text-sm font-semibold text-[#22C55E]">{money(parsePrice(item.price) * item.quantity)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="lg:col-span-4">
        <div className={[glassCard, 'p-6'].join(' ')}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FBBF24]">
            Order review
          </p>
          <h3 className="mt-3 text-lg font-semibold text-white">Summary</h3>
          <div className="mt-4 flex justify-between text-sm text-[var(--freshiby-text-secondary)]">
            <span>Subtotal</span>
            <span className="font-medium text-white">{money(subtotal)}</span>
          </div>
          <button
            onClick={onNext}
            disabled={!canNext}
            className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] px-5 text-sm font-medium text-white shadow-[0_18px_40px_-24px_rgba(34,197,94,0.48)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_24px_44px_-24px_rgba(34,197,94,0.58)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:grayscale"
          >
            Confirm & Continue
          </button>
          {!canNext && (
            <p className="mt-3 text-center text-[10px] font-medium uppercase tracking-[0.18em] text-[#FBBF24]/72">
              Please enter valid details
            </p>
          )}
        </div>
      </div>
    </motion.section>
  )
}


function AddressStep({
  savedAddresses,
  addressesLoading,
  addressesError,
  applySavedAddress,
  saveCurrentAddress,
  savingAddress,
  clearAddressForm,
  deleteSavedAddress,
  deletingAddressId,
  fullAddress,
  setFullAddress,
  postalCode,
  setPostalCode,
  city,
  setCity,
  stateName,
  setStateName,
  location,
  setLocation,
  mapZoom,
  setMapZoom,
  reduceMotion,
  onNext,
  onBack,
  glassCard,
}: {
  savedAddresses: SavedAddress[]
  addressesLoading: boolean
  addressesError: string | null
  applySavedAddress: (addr: SavedAddress) => void
  saveCurrentAddress: () => void
  savingAddress: boolean
  clearAddressForm: () => void
  deleteSavedAddress: (addressId: string) => void
  deletingAddressId: string | null
  fullAddress: string
  setFullAddress: (v: string) => void
  postalCode: string
  setPostalCode: (v: string) => void
  city: string
  setCity: (v: string) => void
  stateName: string
  setStateName: (v: string) => void
  location: CheckoutMapLocation
  setLocation: (loc: CheckoutMapLocation) => void
  mapZoom: number
  setMapZoom: (z: number) => void
  reduceMotion: boolean
  onNext: () => void
  onBack: () => void
  glassCard: string
}) {
  const normalizedPin = postalCode.replace(/[^\d]/gu, '')
  const canContinue =
    fullAddress.trim().length > 0 &&
    city.trim().length > 0 &&
    stateName.trim().length > 0 &&
    normalizedPin.length === 6

  const canSaveAddress = canContinue && Number.isFinite(location.lat) && Number.isFinite(location.lng)

  return (
    <motion.section
      key="step2"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="mt-8 grid grid-cols-1 items-start gap-6 lg:mt-10 lg:grid-cols-12 lg:gap-8"
    >
      <div className="lg:col-span-8">
        <div className={[glassCard, 'p-6 sm:p-7'].join(' ')}>
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">
                Delivery details
              </p>
              <h2 className="mt-3 text-xl font-semibold text-white">Delivery Address</h2>
            </div>
            <button
              onClick={onBack}
              className="text-xs font-semibold uppercase tracking-[0.18em] text-[#FBBF24] transition hover:text-white"
            >
              Back
            </button>
          </div>

          <div className="mb-6 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FBBF24]">
                  Saved addresses
                </p>
                <p className="mt-1 text-sm text-[var(--freshiby-text-secondary)]">
                  Reuse a saved location instantly or save the one you are editing now.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  type="button"
                  onClick={clearAddressForm}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.9)] px-4 py-2 text-sm font-medium text-white shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-[var(--freshiby-border-strong)] hover:bg-[rgba(42,61,42,0.96)]"
                >
                  <Plus className="h-4 w-4" />
                  Add another address
                </button>

                <button
                  type="button"
                  onClick={saveCurrentAddress}
                  disabled={!canSaveAddress || savingAddress}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] px-4 py-2 text-sm font-medium text-white shadow-[0_16px_34px_-18px_rgba(34,197,94,0.46)] transition hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-18px_rgba(34,197,94,0.56)] disabled:cursor-not-allowed disabled:opacity-60 disabled:grayscale"
                >
                  {savingAddress ? <Loader2 className="h-4 w-4 animate-spin" /> : <MapPin className="h-4 w-4" />}
                  {savingAddress ? 'Saving...' : 'Save delivery address'}
                </button>
              </div>
            </div>

            {addressesLoading ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 2 }).map((_, index) => (
                  <div
                    key={`address-skeleton-${index}`}
                    className="overflow-hidden rounded-2xl border border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.76)] p-4"
                  >
                    <div className="h-4 w-24 animate-pulse rounded-full bg-white/10" />
                    <div className="mt-3 h-3 w-full animate-pulse rounded-full bg-white/10" />
                    <div className="mt-2 h-3 w-2/3 animate-pulse rounded-full bg-white/10" />
                  </div>
                ))}
              </div>
            ) : savedAddresses.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {savedAddresses.map((addr) => {
                  const isSelected =
                    fullAddress.trim().toLowerCase() === addr.fullAddress.trim().toLowerCase() &&
                    city.trim().toLowerCase() === addr.city.trim().toLowerCase() &&
                    stateName.trim().toLowerCase() === addr.state.trim().toLowerCase() &&
                    normalizedPin === addr.pincode.replace(/[^\d]/gu, '').slice(0, 6)

                  return (
                    <div
                      key={addr._id}
                      onClick={() => applySavedAddress(addr)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          applySavedAddress(addr)
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className={[
                        'group relative overflow-hidden rounded-2xl border p-4 pr-12 text-left transition',
                        isSelected
                          ? 'border-[#22C55E]/42 bg-[rgba(34,197,94,0.12)] shadow-[0_0_0_1px_rgba(34,197,94,0.18)]'
                          : 'border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.76)] hover:border-[var(--freshiby-border-strong)] hover:bg-[rgba(42,61,42,0.9)]',
                      ].join(' ')}
                    >
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-[var(--freshiby-border)] bg-[rgba(15,26,15,0.82)] text-[#4ADE80] shadow-sm">
                          <MapPin className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-white">
                              {addr.label || 'Saved Address'}
                            </p>
                            {isSelected ? (
                              <span className="rounded-full bg-[#1E3A2A] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#4ADE80]">
                                Active
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs font-medium text-[var(--freshiby-text-secondary)]">{addr.fullName}</p>
                          <p className="mt-2 line-clamp-2 text-xs text-[var(--freshiby-text-secondary)]">
                            {addr.fullAddress}
                          </p>
                          <p className="mt-2 text-[11px] font-medium text-[var(--freshiby-text-muted)]">
                            {addr.city}, {addr.state} • {addr.pincode}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label={`Delete ${addr.label || 'saved address'}`}
                        onClick={(event) => {
                          event.stopPropagation()
                          void deleteSavedAddress(addr._id)
                        }}
                        disabled={deletingAddressId === addr._id}
                        className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--freshiby-border)] bg-[rgba(15,26,15,0.78)] text-[var(--freshiby-text-secondary)] shadow-sm transition hover:border-[#F43F5E]/24 hover:bg-[#F43F5E]/10 hover:text-[#FFD4DD] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {deletingAddressId === addr._id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--freshiby-border-strong)] bg-[rgba(36,51,36,0.58)] px-4 py-4 text-sm text-[var(--freshiby-text-secondary)]">
                No saved addresses yet. Fill the form below and use <span className="font-semibold">Save delivery address</span> to keep it for the next checkout.
              </div>
            )}

            {addressesError ? (
              <p className="rounded-2xl border border-[#F43F5E]/20 bg-[#F43F5E]/10 px-4 py-3 text-xs font-medium text-[#FFD4DD]">
                {addressesError}
              </p>
            ) : null}
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <FieldLabel htmlFor="fullAddress">Street address</FieldLabel>
                <TextInput
                  id="fullAddress"
                  value={fullAddress}
                  onChange={setFullAddress}
                  placeholder="Address Line 1"
                />
              </div>
              <div className="space-y-1.5">
                <FieldLabel htmlFor="postalCode">PIN code</FieldLabel>
                <TextInput id="postalCode" value={postalCode} onChange={setPostalCode} placeholder="Pincode" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <FieldLabel htmlFor="city">City</FieldLabel>
                <TextInput id="city" value={city} onChange={setCity} placeholder="City" />
              </div>
              <div className="space-y-1.5">
                <FieldLabel htmlFor="state">State</FieldLabel>
                <TextInput id="state" value={stateName} onChange={setStateName} placeholder="State" />
              </div>
            </div>
          </div>

          <div className="mt-6 h-[300px] overflow-hidden rounded-2xl border border-[var(--freshiby-border)] bg-[rgba(15,26,15,0.84)]">
            <CheckoutLeafletMap
              value={location}
              onChange={setLocation}
              zoom={mapZoom}
              onZoomChange={setMapZoom}
              reduceMotion={!!reduceMotion}
            />
          </div>
        </div>
      </div>
      <div className="lg:col-span-4">
        <div className={[glassCard, 'p-6'].join(' ')}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FBBF24]">
            Ready to continue
          </p>
          <h3 className="mt-3 text-lg font-semibold text-white">Confirm Location</h3>
          <button
            disabled={!canContinue}
            onClick={onNext}
            className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-full bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] px-5 text-sm font-medium text-white shadow-[0_18px_40px_-24px_rgba(34,197,94,0.48)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_24px_44px_-24px_rgba(34,197,94,0.58)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:grayscale"
          >
            Set Delivery Time
          </button>
          {!canContinue && (
            <p className="mt-3 text-center text-[10px] font-medium uppercase tracking-[0.18em] text-[#FBBF24]/72">
              Complete address, city, state and PIN
            </p>
          )}

        </div>
      </div>
    </motion.section>
  )
}

function SlotStep({
  deliverySlot,
  setDeliverySlot,
  onNext,
  onBack,
  glassCard,
}: {
  deliverySlot: string
  setDeliverySlot: (s: string) => void
  onNext: () => void
  onBack: () => void
  glassCard: string
}) {
  return (
    <motion.section
      key="step3"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="mt-8 max-w-2xl mx-auto w-full"
    >
      <div className={[glassCard, 'p-8'].join(' ')}>
        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">
          Delivery window
        </p>
        <h2 className="mb-6 text-2xl font-semibold text-white">When should we deliver?</h2>
        <div className="grid grid-cols-1 gap-4">
          {[
            { id: 'anytime', label: 'Anytime (Fastest)', sub: '30-45 mins' },
            { id: 'evening', label: 'Evening (6 PM - 9 PM)', sub: 'Today' },
            { id: 'morning', label: 'Morning (8 AM - 11 AM)', sub: 'Tomorrow' },
          ].map((slot) => (
            <button
              key={slot.id}
              onClick={() => setDeliverySlot(slot.id)}
              className={[
                'flex items-center justify-between rounded-2xl border p-5 text-left transition-all duration-200 hover:-translate-y-0.5',
                deliverySlot === slot.id
                  ? 'border-[#22C55E]/42 bg-[rgba(34,197,94,0.12)] shadow-[0_18px_40px_-28px_rgba(34,197,94,0.42)]'
                  : 'border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.72)] hover:border-[var(--freshiby-border-strong)] hover:bg-[rgba(42,61,42,0.92)]',
              ].join(' ')}
            >
              <div>
                <p className="font-medium text-white">{slot.label}</p>
                <p className="mt-1 text-sm text-[var(--freshiby-text-secondary)]">{slot.sub}</p>
              </div>
              <div
                className={[
                  'h-6 w-6 rounded-full border transition',
                  deliverySlot === slot.id
                    ? 'border-[#22C55E] bg-[#22C55E] bg-[radial-gradient(circle,white_28%,transparent_34%)]'
                    : 'border-[var(--freshiby-border-strong)]',
                ].join(' ')}
              />
            </button>
          ))}
        </div>

        <div className="mt-10 flex gap-4">
          <button
            onClick={onBack}
            className="flex h-12 flex-1 items-center justify-center rounded-full border border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.9)] px-4 text-sm font-medium text-white transition hover:border-[var(--freshiby-border-strong)] hover:bg-[rgba(42,61,42,0.96)]"
          >
            Back
          </button>
          <button
            onClick={onNext}
            className="flex h-12 flex-[2] items-center justify-center rounded-full bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] px-5 text-sm font-medium text-white shadow-[0_18px_40px_-24px_rgba(34,197,94,0.48)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_24px_44px_-24px_rgba(34,197,94,0.58)] active:scale-[0.98]"
          >
            Finalize Payment
          </button>
        </div>
      </div>
    </motion.section>
  )
}

function PaymentStep({
  paymentMethod,
  setPaymentMethod,
  reduceMotion,
  subtotal,
  deliveryFee,
  total,
  placeOrder,
  placingOrder,
  glassCard,
}: {
  paymentMethod: PaymentMethod
  setPaymentMethod: (m: PaymentMethod) => void
  reduceMotion: boolean
  subtotal: number
  deliveryFee: number
  total: number
  placeOrder: () => void
  placingOrder: boolean
  glassCard: string
}) {
  return (
    <motion.section
      key="step4"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="mt-8 grid grid-cols-1 items-start gap-6 lg:mt-10 lg:grid-cols-12 lg:gap-8"
    >
      <div className="lg:col-span-8">
        <div className={[glassCard, 'p-6 sm:p-7'].join(' ')}>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">
            Payment method
          </p>
          <h2 className="mb-4 text-xl font-semibold text-white">Select Payment</h2>
          <div className="space-y-4">
            <PaymentOption
              title="Pay Online"
              subtitle="Secure card payment via Stripe"
              selected={paymentMethod === 'online'}
              onSelect={() => setPaymentMethod('online')}
              reduceMotion={!!reduceMotion}
              icon={<CreditCard className="h-5 w-5" />}
            />
            <PaymentOption
              title="Cash on Delivery"
              subtitle="Pay when groceries arrive"
              selected={paymentMethod === 'cod'}
              onSelect={() => setPaymentMethod('cod')}
              reduceMotion={!!reduceMotion}
              icon={<Banknote className="h-5 w-5" />}
            />
          </div>
        </div>
      </div>
      <div className="lg:col-span-4">
        <div className={[glassCard, 'p-6'].join(' ')}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FBBF24]">
            Final review
          </p>
          <h3 className="mb-4 mt-3 text-lg font-semibold text-white">Order totals</h3>
          <div className="mb-6 space-y-3 text-sm text-[var(--freshiby-text-secondary)]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-medium text-white">{money(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery</span>
              <span className="font-medium text-white">{money(deliveryFee)}</span>
            </div>
            <div className="flex justify-between border-t border-[var(--freshiby-border)] pt-3 text-lg font-semibold text-white">
              <span>Total</span>
              <span className="text-[#22C55E]">{money(total)}</span>
            </div>
          </div>
          <button
            onClick={placeOrder}
            disabled={placingOrder}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] px-5 text-sm font-medium text-white shadow-[0_18px_40px_-24px_rgba(34,197,94,0.48)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_24px_44px_-24px_rgba(34,197,94,0.58)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {placingOrder ? <Loader2 className="animate-spin h-5 w-5" /> : 'Pay & Place Order'}
          </button>
        </div>
      </div>
    </motion.section>
  )
}

export default function CheckoutClient({ user, fontClassName }: { user: IUser; fontClassName?: string }) {

  const reduceMotion = useReducedMotion()
  const router = useRouter()
  const dispatch = useDispatch<AppDispatch>()
  const { cartData } = useSelector((state: RootState) => state.cart)
  const cartLineCount = getCartLineCount(cartData)

  const derived = useMemo(() => {
    const storeSubtotals = new Map<string, number>()
    let subtotal = 0
    let discountedSubtotal = 0

    for (const item of cartData) {
      const unitOriginal = parsePrice(item.originalPrice ?? item.price)
      const unitPrice = parsePrice(item.price)

      subtotal += unitOriginal * item.quantity
      discountedSubtotal += unitPrice * item.quantity

      const key = item.storeId ?? 'legacy'
      storeSubtotals.set(key, (storeSubtotals.get(key) ?? 0) + unitPrice * item.quantity)
    }

    const discount = Math.max(0, subtotal - discountedSubtotal)

    let deliveryFee = 0
    for (const storeSubtotal of storeSubtotals.values()) {
      if (storeSubtotal > 0 && storeSubtotal < FREE_DELIVERY_THRESHOLD) {
        deliveryFee += DELIVERY_FEE
      }
    }

    const total = Math.max(0, discountedSubtotal + deliveryFee)
    const storeCount = storeSubtotals.size
    const onlyStoreSubtotal = storeCount === 1 ? (Array.from(storeSubtotals.values())[0] ?? 0) : 0
    const remainingForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD - onlyStoreSubtotal)

    return {
      subtotal,
      discount,
      deliveryFee,
      total,
      storeCount,
      onlyStoreSubtotal,
      remainingForFreeDelivery,
    }
  }, [cartData])

  const isMultiStore = derived.storeCount > 1
  const subtotal = derived.subtotal
  const discount = derived.discount
  const deliveryFee = derived.deliveryFee
  const total = derived.total

  const [fullName, setFullName] = useState(user?.name ?? '')
  const [phoneNumber, setPhoneNumber] = useState(user?.mobile ?? '')
  const [fullAddress, setFullAddress] = useState('')
  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [postalCode, setPostalCode] = useState('')

  const cityTouchedRef = useRef(false)
  const stateTouchedRef = useRef(false)
  const addressTouchedRef = useRef(false)

  const [pincodeStatus, setPincodeStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [pincodeMessage, setPincodeMessage] = useState('')
  const lastResolvedPincodeRef = useRef<string | null>(null)

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('online')

  const [location, setLocation] = useState<CheckoutMapLocation>({ lat: 18.5204, lng: 73.8567 })
  const [mapZoom, setMapZoom] = useState(14)
  const [mapSearchQuery, setMapSearchQuery] = useState('')
  const [mapSearchStatus, setMapSearchStatus] = useState<'idle' | 'loading'>('idle')
  const [placingOrder, setPlacingOrder] = useState(false)
  const [currentStep, setCurrentStep] = useState(1)
  const [deliverySlot, setDeliverySlot] = useState('anytime')

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([])
  const [addressesLoading, setAddressesLoading] = useState(false)
  const [addressesError, setAddressesError] = useState<string | null>(null)
  const [savingAddress, setSavingAddress] = useState(false)
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null)

  const resolveStoredEtaMinutes = useCallback(async (latitude: number, longitude: number) => {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null

    try {
      const response = await fetch(`/api/stores/nearest-eta?lat=${latitude}&lon=${longitude}`, {
        cache: 'no-store',
      })
      const payload = (await response.json().catch(() => null)) as { etaMinutes?: number | null } | null

      return typeof payload?.etaMinutes === 'number' && Number.isFinite(payload.etaMinutes)
        ? Math.max(1, Math.round(payload.etaMinutes))
        : null
    } catch {
      return null
    }
  }, [])

  const syncStoredLocation = useCallback(
    async (input: {
      fullAddress: string
      city: string
      state: string
      pincode: string
      latitude: number
      longitude: number
    }) => {
      if (!Number.isFinite(input.latitude) || !Number.isFinite(input.longitude)) return

      const etaMinutes = await resolveStoredEtaMinutes(input.latitude, input.longitude)

      persistStoredLocation(
        {
          short: buildShortLocationLabel(input.fullAddress, input.city, input.pincode),
          fullAddress: input.fullAddress,
          city: input.city,
          state: input.state,
          lat: input.latitude,
          lon: input.longitude,
          pincode: input.pincode,
          etaMinutes,
        },
        etaMinutes,
      )
    },
    [resolveStoredEtaMinutes],
  )

  useEffect(() => {
    const pincode = postalCode.replace(/[^\d]/gu, '')

    if (pincode.length !== 6) {
      setPincodeStatus('idle')
      setPincodeMessage('')
      lastResolvedPincodeRef.current = null
      return
    }

    setPincodeStatus('loading')
    setPincodeMessage('Locating this PIN on the map...')

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/geo/pincode?pincode=${encodeURIComponent(pincode)}`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { message?: string } | null
          const message = payload?.message?.trim() || `Pincode lookup failed (${response.status}).`
          throw new Error(message)
        }

        const data = (await response.json()) as PincodeLookupResponse
        if (controller.signal.aborted) return

        lastResolvedPincodeRef.current = pincode

        if (typeof data.lat === 'number' && typeof data.lng === 'number') {
          setLocation({ lat: data.lat, lng: data.lng })
          setMapZoom(15)
        }

        setCity((prev) => {
          if ((cityTouchedRef.current && prev.trim()) || !data.city) return prev
          return data.city
        })

        setStateName((prev) => {
          if ((stateTouchedRef.current && prev.trim()) || !data.state) return prev
          return data.state
        })

        const localInfo = [data.locality, data.district, data.state].filter(Boolean).join(', ')
        const suggestedAddress = localInfo ? `${localInfo} - ${pincode}` : `PIN ${pincode}`
        setFullAddress((prev) => {
          if ((addressTouchedRef.current && prev.trim()) || prev.trim() || !suggestedAddress.trim()) return prev
          return suggestedAddress
        })

        const successLabel = data.locationLabel?.trim() || suggestedAddress
        setPincodeStatus('success')
        setPincodeMessage(successLabel ? `Pinned: ${successLabel}` : 'Pincode resolved.')
      } catch (error) {
        if (controller.signal.aborted) return
        setPincodeStatus('error')
        setPincodeMessage(error instanceof Error ? error.message : 'Pincode lookup failed.')
      }
    }, 450)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [postalCode])

  useEffect(() => {
    const stored = readStoredLocation().location
    if (!stored) return

    setFullAddress((prev) => (prev.trim() ? prev : stored.fullAddress?.trim() || stored.short))
    setCity((prev) => (prev.trim() ? prev : stored.city || prev))
    setStateName((prev) => (prev.trim() ? prev : stored.state?.trim() || prev))
    setPostalCode((prev) => (prev.replace(/[^\d]/gu, '').length === 6 ? prev : stored.pincode.replace(/[^\d]/gu, '').slice(0, 6)))
    setLocation((prev) => {
      if (Number.isFinite(prev.lat) && Number.isFinite(prev.lng) && !(prev.lat === 18.5204 && prev.lng === 73.8567)) {
        return prev
      }

      return { lat: stored.lat, lng: stored.lon }
    })
    setMapZoom((prev) => (prev >= 15 ? prev : 15))
  }, [])

  useEffect(() => {
    let active = true
    setAddressesLoading(true)
    setAddressesError(null)

    fetch('/api/user/addresses', { credentials: 'include', cache: 'no-store' })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as
          | { addresses?: SavedAddress[]; message?: string }
          | null

        if (!response.ok) {
          const message = payload?.message?.trim() || `Failed to load saved addresses (${response.status}).`
          throw new Error(message)
        }

        if (!active) return
        setSavedAddresses(Array.isArray(payload?.addresses) ? payload?.addresses : [])
        setAddressesError(null)
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : 'Failed to load saved addresses.'
        if (!active) return
        setAddressesError(message)
        toast.error(message)
      })
      .finally(() => {
        if (!active) return
        setAddressesLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const containerVariants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08, delayChildren: 0.06 } },
  }

  const cardVariants = {
    hidden: reduceMotion ? { opacity: 1 } : { opacity: 0, y: 22, filter: 'blur(14px)' },
    show: reduceMotion
      ? { opacity: 1 }
      : { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.6, ease: QZ_EASE } },
  }

  const glassCard =
    'relative overflow-hidden rounded-[18px] border border-[var(--freshiby-border)] bg-[linear-gradient(180deg,rgba(28,43,28,0.96)_0%,rgba(15,26,15,0.98)_100%)] shadow-[0_36px_90px_-60px_rgba(0,0,0,0.54)] backdrop-blur-[20px]'

  const handleMapSearchResolve = (data: GeoSearchResponse) => {
    setMapZoom(16)

    if (data.city) setCity((prev) => (prev.trim() ? prev : data.city ?? prev))
    if (data.state) setStateName((prev) => (prev.trim() ? prev : data.state ?? prev))

    const pinFromSearch = (data.postcode ?? '').replace(/[^\d]/gu, '').slice(0, 6)
    if (pinFromSearch.length === 6) {
      setPostalCode((prev) => {
        const prevPin = prev.replace(/[^\d]/gu, '')
        return prevPin.length === 6 ? prev : pinFromSearch
      })
    }

    const label = data.locationLabel?.trim()
    if (label) setFullAddress((prev) => (prev.trim() ? prev : label))

    const shortLabel = (data.locationLabel || data.query).split(',').slice(0, 3).join(', ').trim()
    toast.success(shortLabel ? `Pinned: ${shortLabel}` : 'Pinned on map.')
  }

  const handleMapSearch = async () => {
    const trimmed = mapSearchQuery.trim()
    if (!trimmed) {
      toast.error('Type an address or landmark to search.')
      return
    }
    if (trimmed.length < 3) {
      toast.error('Type a bit more of the address to search.')
      return
    }

    setMapSearchStatus('loading')
    try {
      const response = await fetch(`/api/geo/search?q=${encodeURIComponent(trimmed)}`)

      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string } | null
        const message = payload?.message?.trim() || `Address search failed (${response.status}).`
        throw new Error(message)
      }

      const data = (await response.json()) as GeoSearchResponse

      if (typeof data.lat !== 'number' || typeof data.lng !== 'number') {
        throw new Error('Could not pinpoint this address. Try adding a landmark or PIN.')
      }

      setLocation({ lat: data.lat, lng: data.lng })
      handleMapSearchResolve(data)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Address search failed.')
    } finally {
      setMapSearchStatus('idle')
    }
  }

  const applySavedAddress = (address: SavedAddress) => {
    if (!addressTouchedRef.current) addressTouchedRef.current = true
    if (!cityTouchedRef.current) cityTouchedRef.current = true
    if (!stateTouchedRef.current) stateTouchedRef.current = true

    setFullName(address.fullName)
    setPhoneNumber(address.mobile)
    setFullAddress(address.fullAddress)
    setCity(address.city)
    setStateName(address.state)
    setPostalCode(address.pincode.replace(/[^\d]/gu, '').slice(0, 6))
    setLocation({ lat: address.latitude, lng: address.longitude })
    setMapZoom(16)
    void syncStoredLocation({
      fullAddress: address.fullAddress,
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      latitude: address.latitude,
      longitude: address.longitude,
    })
    toast.success('Address applied.')
  }

  const clearAddressForm = () => {
    addressTouchedRef.current = false
    cityTouchedRef.current = false
    stateTouchedRef.current = false

    setFullAddress('')
    setCity('')
    setStateName('')
    setPostalCode('')
    setAddressesError(null)
    setPincodeStatus('idle')
    setPincodeMessage('')
    toast.success('Ready for a new address.')
  }

  const saveCurrentAddress = async () => {
    if (savingAddress) return

    const latitude = location.lat
    const longitude = location.lng

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      const message = 'Please pin your delivery location on the map.'
      setAddressesError(message)
      toast.error(message)
      return
    }

    const payload = {
      fullName: fullName.trim(),
      mobile: phoneNumber.trim(),
      city: city.trim(),
      state: stateName.trim(),
      pincode: postalCode.trim(),
      fullAddress: fullAddress.trim(),
      latitude,
      longitude,
    }

    if (
      !payload.fullName ||
      !payload.mobile ||
      !payload.city ||
      !payload.state ||
      payload.pincode.length !== 6 ||
      !payload.fullAddress
    ) {
      const message = 'Fill the full address, city, state, and 6-digit PIN before saving.'
      setAddressesError(message)
      toast.error(message)
      return
    }

    setSavingAddress(true)
    setAddressesError(null)
    try {
      const response = await fetch('/api/user/addresses', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = (await response.json().catch(() => null)) as
        | { addresses?: SavedAddress[]; message?: string }
        | null

      if (!response.ok) {
        const message = data?.message?.trim() || `Failed to save address (${response.status}).`
        throw new Error(message)
      }

      setSavedAddresses(Array.isArray(data?.addresses) ? data?.addresses : [])
      setAddressesError(null)
      void syncStoredLocation({
        fullAddress: payload.fullAddress,
        city: payload.city,
        state: payload.state,
        pincode: payload.pincode,
        latitude,
        longitude,
      })
      toast.success('Address saved.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to save address.'
      setAddressesError(message)
      toast.error(message)
    } finally {
      setSavingAddress(false)
    }
  }

  const deleteSavedAddress = async (addressId: string) => {
    if (!addressId || deletingAddressId) return
    setDeletingAddressId(addressId)
    setAddressesError(null)
    try {
      const response = await fetch(`/api/user/addresses?id=${encodeURIComponent(addressId)}`, {
        method: 'DELETE',
        credentials: 'include',
      })

      const data = (await response.json().catch(() => null)) as
        | { addresses?: SavedAddress[]; message?: string }
        | null

      if (!response.ok) {
        const message = data?.message?.trim() || `Failed to delete address (${response.status}).`
        throw new Error(message)
      }

      setSavedAddresses(Array.isArray(data?.addresses) ? data?.addresses : [])
      setAddressesError(null)
      toast.success('Address removed.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete address.'
      setAddressesError(message)
      toast.error(message)
    } finally {
      setDeletingAddressId(null)
    }
  }

  const handleCod = async () => {
    const userId = user?._id
    if (!userId) {
      toast.error('User not found. Please sign in again.')
      return
    }

    if (!Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
      toast.error('Please pin your delivery location on the map.')
      return
    }

    setPlacingOrder(true)
    try {
      const response = await fetch('/api/user/order', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          items: cartData.map((item) => ({
            grocery: item._id,
            name: item.name,
            price: item.price,
            unit: item.unit,
            quantity: item.quantity,
            image: item.image,
          })),
          paymentMethod: 'cod',
          totalAmount: total,
          address: {
            fullName: fullName.trim(),
            mobile: phoneNumber.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: postalCode.trim(),
            fullAddress: fullAddress.trim(),
            latitude: location.lat,
            longitude: location.lng,
          },
        }),
      })

      const payload = (await response.json().catch(() => null)) as
        | { _id?: unknown; groupId?: unknown; message?: string }
        | null
      if (!response.ok) {
        const message = payload?.message?.trim() || `Order failed (${response.status}).`
        throw new Error(message)
      }

      toast.success('Order placed successfully (Cash on Delivery).')
      dispatch(clearCart())
      void syncStoredLocation({
        fullAddress: fullAddress.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: postalCode.trim(),
        latitude: location.lat,
        longitude: location.lng,
      })

      const groupId = payload?.groupId ? String(payload.groupId) : null
      const orderId = payload?._id ? String(payload._id) : null
      if (groupId) {
        router.push(`/user/cart/order-success?groupId=${encodeURIComponent(groupId)}`)
      } else {
        router.push(orderId ? `/user/cart/order-success?orderId=${encodeURIComponent(orderId)}` : '/user/cart/order-success')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to place order.')
    } finally {
      setPlacingOrder(false)
    }
  }

  const handleOnlinePayment = async () => {
    const userId = user?._id
    if (!userId) {
      toast.error('User not found. Please sign in again.')
      return
    }

    if (!Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
      toast.error('Please pin your delivery location on the map.')
      return
    }

    setPlacingOrder(true)
    try {
      const response = await fetch('/api/user/payment', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          items: cartData.map((item) => ({
            grocery: item._id,
            name: item.name,
            price: item.price,
            unit: item.unit,
            quantity: item.quantity,
            image: item.image,
          })),
          paymentMethod: 'online',
          totalAmount: total,
          address: {
            fullName: fullName.trim(),
            mobile: phoneNumber.trim(),
            city: city.trim(),
            state: stateName.trim(),
            pincode: postalCode.trim(),
            fullAddress: fullAddress.trim(),
            latitude: location.lat,
            longitude: location.lng,
          },
        }),
      })

      const payload = (await response.json().catch(() => null)) as
        | { url?: string; message?: string }
        | null

      if (!response.ok) {
        const message = payload?.message?.trim() || `Payment failed (${response.status}).`
        throw new Error(message)
      }

      const url = payload?.url?.trim()
      if (!url) {
        throw new Error('Stripe session URL missing.')
      }

      void syncStoredLocation({
        fullAddress: fullAddress.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: postalCode.trim(),
        latitude: location.lat,
        longitude: location.lng,
      })

      toast.loading('Redirecting to Stripe...', { id: 'stripe_redirect' })
      window.location.assign(url)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to start online payment.')
    } finally {
      setPlacingOrder(false)
      toast.dismiss('stripe_redirect')
    }
  }

  const placeOrder = () => {
    if (placingOrder) return
    if (!cartData.length) {
      toast.error('Your cart is empty.')
      return
    }
    if (!fullName.trim() || !phoneNumber.trim() || !fullAddress.trim()) {
      toast.error('Please complete name, phone, and address.')
      return
    }

    if (paymentMethod === 'cod') {
      void handleCod()
      return
    }

    void handleOnlinePayment()
  }

  return (
    <div
      className={[
        fontClassName,
        'relative min-h-[100svh] w-full overflow-hidden bg-[var(--color-bg-page)] text-white',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-40 top-[-120px] h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(245,114,10,0.22)_0%,rgba(245,114,10,0.08)_38%,transparent_72%)] blur-3xl" />
        <div className="absolute -right-48 top-10 h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(34,197,94,0.18)_0%,rgba(34,197,94,0.08)_40%,transparent_72%)] blur-3xl" />
        <div className="absolute bottom-[-220px] left-[18%] h-[560px] w-[560px] rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.14)_0%,rgba(245,114,10,0.08)_42%,transparent_74%)] blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.12)_1px,transparent_0)] [background-size:18px_18px] opacity-[0.06]" />

        <motion.div
          className="absolute right-[-70px] top-[110px] hidden opacity-[0.12] blur-[0.4px] sm:block"
          animate={reduceMotion ? undefined : { y: [0, -16, 0], rotate: [-4, 2, -4] }}
          transition={reduceMotion ? undefined : { duration: 9.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Image src="/vegetables/tomato.png" width={260} height={260} alt="" className="select-none" />
        </motion.div>
        <motion.div
          className="absolute left-[-70px] bottom-[80px] hidden opacity-[0.1] blur-[0.6px] lg:block"
          animate={reduceMotion ? undefined : { y: [0, 18, 0], rotate: [3, -2, 3] }}
          transition={reduceMotion ? undefined : { duration: 11.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Image src="/vegetables/carrot.png" width={300} height={300} alt="" className="select-none" />
        </motion.div>
        <motion.div
          className="absolute right-[14%] bottom-[-120px] hidden opacity-[0.09] blur-[0.7px] xl:block"
          animate={reduceMotion ? undefined : { y: [0, -14, 0], rotate: [2, -2, 2] }}
          transition={reduceMotion ? undefined : { duration: 12.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Image src="/vegetables/broccoli.png" width={260} height={260} alt="" className="select-none" />
        </motion.div>
      </div>

      <Nav user={user} cartBadgeCount={cartLineCount} />

      <main className="relative mx-auto w-full max-w-6xl px-4 pb-24 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        {/* Step Indicator */}
        <div className="mb-12 flex items-center justify-between px-2 sm:px-10">
          {[
            { step: 1, label: 'Summary' },
            { step: 2, label: 'Address' },
            { step: 3, label: 'Slot' },
            { step: 4, label: 'Payment' },
          ].map(({ step, label }) => (
            <div key={step} className="flex flex-1 items-center last:flex-none">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => step < currentStep && setCurrentStep(step)}
                  className={[
                    'flex h-10 w-10 items-center justify-center rounded-full border text-sm font-semibold transition-all duration-500',
                    currentStep === step
                      ? 'border-[#22C55E]/36 bg-[rgba(34,197,94,0.14)] text-white shadow-[0_16px_32px_-22px_rgba(34,197,94,0.5)] ring-4 ring-[#22C55E]/12'
                      : step < currentStep
                        ? 'border-[#22C55E] bg-[#22C55E] text-white'
                        : 'border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.72)] text-[var(--freshiby-text-muted)]',
                  ].join(' ')}
                >
                  {step < currentStep ? '\u2713' : step}
                </button>
                <span
                  className={[
                    'text-[10px] font-semibold uppercase tracking-[0.18em]',
                    currentStep === step
                      ? 'text-[#FBBF24]'
                      : 'text-[var(--freshiby-text-muted)]',
                  ].join(' ')}
                >
                  {label}
                </span>
              </div>
              {step < 4 && (
                <div className="mx-2 h-[2px] flex-1 bg-[rgba(42,61,42,0.85)]">
                  <motion.div
                    className="h-full bg-[#22C55E]"
                    initial={false}
                    animate={{ width: step < currentStep ? '100%' : '0%' }}
                    transition={{ duration: 0.6 }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>

        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex items-center">
            <Link
              href="/user/cart"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.86)] px-4 py-2 text-sm font-medium text-white shadow-sm backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--freshiby-border-strong)] hover:bg-[rgba(42,61,42,0.94)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-page)]"
            >
              <ArrowLeft className="h-4 w-4 text-[#FBBF24]" />
              Back to Cart
            </Link>
          </div>

          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-[-0.04em] text-white sm:text-3xl">Checkout</h1>
            <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#FBBF24]">
              FRESHIBY Secure Flow
            </p>
          </div>

          <div className="hidden items-center justify-end sm:flex">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--freshiby-border)] bg-[rgba(36,51,36,0.86)] px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm backdrop-blur">
              <ShieldCheck className="h-4 w-4 text-[#FBBF24]" />
              Encrypted checkout
            </span>
          </div>
        </header>

        <AnimatePresence mode="wait">
          {currentStep === 1 && (
            <SummaryStep
              cartData={cartData}
              subtotal={subtotal}
              fullName={fullName}
              setFullName={setFullName}
              phoneNumber={phoneNumber}
              setPhoneNumber={setPhoneNumber}
              onNext={() => setCurrentStep(2)}
              glassCard={glassCard}
            />
          )}

          {currentStep === 2 && (
            <AddressStep
              savedAddresses={savedAddresses}
              addressesLoading={addressesLoading}
              addressesError={addressesError}
              applySavedAddress={applySavedAddress}
              saveCurrentAddress={saveCurrentAddress}
              savingAddress={savingAddress}
              clearAddressForm={clearAddressForm}
              deleteSavedAddress={deleteSavedAddress}
              deletingAddressId={deletingAddressId}
              fullAddress={fullAddress}
              setFullAddress={setFullAddress}
              postalCode={postalCode}
              setPostalCode={setPostalCode}
              city={city}
              setCity={setCity}
              stateName={stateName}
              setStateName={setStateName}
              location={location}
              setLocation={setLocation}
              mapZoom={mapZoom}
              setMapZoom={setMapZoom}
              reduceMotion={!!reduceMotion}
              onNext={() => setCurrentStep(3)}
              onBack={() => setCurrentStep(1)}
              glassCard={glassCard}
            />
          )}

          {currentStep === 3 && (
            <SlotStep
              deliverySlot={deliverySlot}
              setDeliverySlot={setDeliverySlot}
              onNext={() => setCurrentStep(4)}
              onBack={() => setCurrentStep(2)}
              glassCard={glassCard}
            />
          )}

          {currentStep === 4 && (
            <PaymentStep
              paymentMethod={paymentMethod}
              setPaymentMethod={setPaymentMethod}
              reduceMotion={!!reduceMotion}
              subtotal={subtotal}
              deliveryFee={deliveryFee}
              total={total}
              placeOrder={placeOrder}
              placingOrder={placingOrder}
              glassCard={glassCard}
            />
          )}
        </AnimatePresence>

      </main>
    </div>
  )
}






