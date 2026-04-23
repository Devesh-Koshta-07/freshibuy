import { redirect } from 'next/navigation'

import Nav from '@/components/Nav'

import DemandRequestDetailClient from './DemandRequestDetailClient'
import { loadDemandViewer } from '../loadDemandViewer'

export default async function DemandRequestPage({
  params,
}: {
  params: Promise<{ requestId: string }>
}) {
  const plainUser = await loadDemandViewer()

  if (!plainUser?._id) {
    redirect('/signin')
  }

  const { requestId } = await params

  return (
    <>
      <Nav user={plainUser} />
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.14),transparent_24%),linear-gradient(180deg,#eef8f2_0%,#f4faf7_52%,#edf7f1_100%)] px-4 pb-16 pt-24 dark:bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.16),transparent_20%),linear-gradient(180deg,#07110d_0%,#0b1612_52%,#09110d_100%)] sm:px-6 sm:pt-28">
        <div className="mx-auto max-w-7xl">
          <DemandRequestDetailClient requestId={requestId} />
        </div>
      </div>
    </>
  )
}
