import ProductDetailClient from '@/components/ProductDetailClient'
import SiteNav from '@/components/SiteNav'
import { getProductDetails } from '@/lib/catalog/product'
import { redirect } from 'next/navigation'

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const product = await getProductDetails(id)

  if (!product) {
    redirect('/dashboard')
  }

  return (
    <>
      <SiteNav />
      <ProductDetailClient product={product} />
    </>
  )
}
