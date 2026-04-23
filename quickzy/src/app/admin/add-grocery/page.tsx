import { redirect } from 'next/navigation'

export default function AddGroceryPage() {
  redirect('/admin/listings?source=approval-only')
}
