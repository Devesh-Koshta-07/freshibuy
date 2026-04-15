export const PRODUCT_CATEGORIES = [
  'Fruits & Vegetables',
  'Dairy & Eggs',
  'Rice, Flour & Grains',
  'Snacks & Cookies',
  'Spices & Condiments',
  'Beverages & Juices',
  'Personal Care',
  'Household Essentials',
  'Instant & Ready-to-Eat',
  'Baby & Pet Care',
] as const

export const PRODUCT_UNITS = ['kg', 'g', 'litre', 'ml', 'piece', 'packet'] as const

export const PRODUCT_HIGHLIGHT_OPTIONS = [
  'Fast delivery',
  'Quality checked',
  'Store fulfilled',
  'Cold chain kept',
  'Sealed pack',
  'Popular pick',
] as const

export type ProductHighlightOption = (typeof PRODUCT_HIGHLIGHT_OPTIONS)[number]

export const SELLER_REQUEST_DESCRIPTION_MAX = 1500
export const SELLER_REQUEST_NAME_MAX = 90
export const SELLER_REQUEST_IMAGES_MAX = 6
export const SELLER_REQUEST_IMAGE_MAX_BYTES = 8 * 1024 * 1024

export const SELLER_REQUESTS_PER_DAY_LIMIT = 10

export const DEFAULT_PLATFORM_COMMISSION_PERCENT = 5
