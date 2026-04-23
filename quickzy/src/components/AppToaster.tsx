'use client'

import { Toaster } from 'react-hot-toast'

export default function AppToaster() {
  return (
    <Toaster
      position="bottom-right"
      gutter={12}
      toastOptions={{
        duration: 3000,
        className: 'freshiby-toast',
        style: {
          background: 'var(--freshiby-surface-strong)',
          color: 'var(--freshiby-text)',
          border: '1px solid var(--freshiby-border-strong)',
          boxShadow: 'var(--freshiby-card-shadow-hover)',
          borderRadius: '16px',
          backdropFilter: 'blur(18px)',
          padding: '14px 16px',
        },
        success: {
          iconTheme: {
            primary: '#22C55E',
            secondary: '#FFFFFF',
          },
        },
        error: {
          iconTheme: {
            primary: '#F43F5E',
            secondary: '#FFFFFF',
          },
        },
      }}
    />
  )
}
