import {
  Apple,
  Cookie,
  CupSoda,
  Home,
  Leaf,
  Milk,
  Package,
  ShieldPlus,
  Soup,
  Wheat,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type CategoryMeta = {
  slug: string
  name: string
  railLabel: string
  title: string
  subtitle: string
  icon: LucideIcon
  accent: string
  accentBg: string
}

export const toCategorySlug = (value: string) =>
  value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export const CATEGORY_META: CategoryMeta[] = [
  {
    slug: toCategorySlug('Fruits & Vegetables'),
    name: 'Fruits & Vegetables',
    railLabel: 'Fresh Produce',
    title: 'Fresh produce curated for sharper weekly baskets',
    subtitle: 'Seasonal fruits and vegetables, organized for quick top-ups and cleaner decision making.',
    icon: Apple,
    accent: 'text-emerald-300',
    accentBg: 'bg-emerald-500/20',
  },
  {
    slug: toCategorySlug('Dairy & Eggs'),
    name: 'Dairy & Eggs',
    railLabel: 'Milk & Eggs',
    title: 'Buy milk and breakfast staples in one calm lane',
    subtitle: 'The faster aisle-first explorer is back, with a compact left rail and product picks on the right.',
    icon: Milk,
    accent: 'text-sky-300',
    accentBg: 'bg-sky-500/20',
  },
  {
    slug: toCategorySlug('Rice, Flour & Grains'),
    name: 'Rice, Flour & Grains',
    railLabel: 'Rice & Grains',
    title: 'Daily staples arranged without aisle clutter',
    subtitle: 'Atta, rice, and grains surfaced in a denser, more premium shopping surface.',
    icon: Wheat,
    accent: 'text-amber-300',
    accentBg: 'bg-amber-500/20',
  },
  {
    slug: toCategorySlug('Snacks & Cookies'),
    name: 'Snacks & Cookies',
    railLabel: 'Snacks',
    title: 'Snacks, sweets, and fast add-ons in one place',
    subtitle: 'A tighter rail for impulse adds that still feels considered and polished.',
    icon: Cookie,
    accent: 'text-rose-300',
    accentBg: 'bg-rose-500/20',
  },
  {
    slug: toCategorySlug('Spices & Condiments'),
    name: 'Spices & Condiments',
    railLabel: 'Spices',
    title: 'Spices and pantry accents with less aisle noise',
    subtitle: 'Everyday masalas, oils, and condiments framed in a faster pantry lane.',
    icon: Leaf,
    accent: 'text-orange-300',
    accentBg: 'bg-orange-500/20',
  },
  {
    slug: toCategorySlug('Beverages & Juices'),
    name: 'Beverages & Juices',
    railLabel: 'Beverages',
    title: 'Cold picks and quick hydration, surfaced better',
    subtitle: 'Juices and drinks framed like a premium convenience aisle instead of a promo wall.',
    icon: CupSoda,
    accent: 'text-cyan-300',
    accentBg: 'bg-cyan-500/20',
  },
  {
    slug: toCategorySlug('Personal Care'),
    name: 'Personal Care',
    railLabel: 'Personal Care',
    title: 'Everyday care with less noise and better hierarchy',
    subtitle: 'Routine essentials in a sidebar-led browsing experience that feels fast and focused.',
    icon: ShieldPlus,
    accent: 'text-fuchsia-300',
    accentBg: 'bg-fuchsia-500/20',
  },
  {
    slug: toCategorySlug('Household Essentials'),
    name: 'Household Essentials',
    railLabel: 'Home Care',
    title: 'Household utility products in a sharper storefront',
    subtitle: 'Cleaning and home-care essentials arranged in a compact explorer instead of broad sections.',
    icon: Home,
    accent: 'text-lime-300',
    accentBg: 'bg-lime-500/20',
  },
  {
    slug: toCategorySlug('Instant & Ready-to-Eat'),
    name: 'Instant & Ready-to-Eat',
    railLabel: 'Instant Meals',
    title: 'Fast pantry wins, now easier to scan',
    subtitle: 'Quick meals and ready-to-eat picks sit in a sidebar explorer built for speed.',
    icon: Soup,
    accent: 'text-orange-300',
    accentBg: 'bg-orange-500/20',
  },
  {
    slug: toCategorySlug('Baby & Pet Care'),
    name: 'Baby & Pet Care',
    railLabel: 'Baby & Pet',
    title: 'Family care and pet staples, tucked into one steady lane',
    subtitle: 'Baby basics and pet care essentials organized into a calm, always-visible collection.',
    icon: Package,
    accent: 'text-violet-300',
    accentBg: 'bg-violet-500/20',
  },
]

export const getCategoryMetaBySlug = (slug: string) =>
  CATEGORY_META.find((category) => category.slug === slug)
