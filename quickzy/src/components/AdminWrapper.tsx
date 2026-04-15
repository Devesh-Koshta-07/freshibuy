'use client'

import React, { useEffect, useState } from 'react'
import AdminFrame from '@/components/admin/AdminFrame'
import AdminDashboard from '@/components/AdminDashboard'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AdminWrapper({ user, initialSection }: { user: any; initialSection?: string }) {
    const normalizedSection = initialSection === 'view' || initialSection === 'background' || initialSection === 'earnings' ? initialSection : 'add'
    const [activeSection, setActiveSection] = useState(normalizedSection)

    useEffect(() => {
        setActiveSection(normalizedSection)
    }, [normalizedSection])

    return (
        <AdminFrame user={user} onMenuChange={setActiveSection}>
            <AdminDashboard activeSection={activeSection} />
        </AdminFrame>
    )
}
