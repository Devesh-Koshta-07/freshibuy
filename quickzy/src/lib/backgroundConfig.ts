'use client';

import { useCallback, useEffect, useState } from 'react';

export const DEFAULT_AUTH_BACKGROUND =
  'linear-gradient(to bottom right, rgb(88, 28, 135), rgb(30, 58, 138), rgb(88, 28, 135))';

export const BACKGROUND_UPDATED_EVENT = 'freshiby:background-updated';
const BACKGROUND_CACHE_TTL_MS = 60_000;

let cachedBackgroundUrl: string | null | undefined;
let backgroundFetchPromise: Promise<string | null> | null = null;
let lastBackgroundFetchAt = 0;

async function fetchBackgroundUrl() {
    const response = await fetch('/api/site-settings?key=backgroundImageUrl', {
        cache: 'no-store',
    });

    if (!response.ok) {
        throw new Error('Failed to fetch background');
    }

    const data = await response.json();
    return data.value ?? null;
}

async function getCachedBackgroundUrl(force = false): Promise<string | null> {
    const now = Date.now();
    const cacheIsFresh =
        !force &&
        cachedBackgroundUrl !== undefined &&
        now - lastBackgroundFetchAt < BACKGROUND_CACHE_TTL_MS;

    if (cacheIsFresh) {
        return cachedBackgroundUrl ?? null;
    }

    if (!force && backgroundFetchPromise) {
        return backgroundFetchPromise;
    }

    backgroundFetchPromise = fetchBackgroundUrl()
        .then((url) => {
            cachedBackgroundUrl = url;
            lastBackgroundFetchAt = Date.now();
            return url;
        })
        .catch(() => {
            cachedBackgroundUrl = null;
            lastBackgroundFetchAt = Date.now();
            return null;
        })
        .finally(() => {
            backgroundFetchPromise = null;
        });

    return backgroundFetchPromise;
}

export function notifyBackgroundUpdated() {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(BACKGROUND_UPDATED_EVENT));
    }
}

/**
 * Hook to fetch the dynamic background image URL from the database.
 * Returns null while loading or if no custom background is set (falls back to gradient).
 */
export function useBackgroundUrl() {
    const [url, setUrl] = useState<string | null>(cachedBackgroundUrl ?? null);
    const [loading, setLoading] = useState(cachedBackgroundUrl === undefined);

    const refreshBackground = useCallback(async (force = false) => {
        try {
            const nextUrl = await getCachedBackgroundUrl(force);
            setUrl(nextUrl);
        } catch {
            setUrl(null);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void refreshBackground();

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void refreshBackground();
            }
        };

        const handleWindowRefresh = () => {
            void refreshBackground();
        };

        const handleForcedRefresh = () => {
            void refreshBackground(true);
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('focus', handleWindowRefresh);
        window.addEventListener(BACKGROUND_UPDATED_EVENT, handleForcedRefresh);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('focus', handleWindowRefresh);
            window.removeEventListener(BACKGROUND_UPDATED_EVENT, handleForcedRefresh);
        };
    }, [refreshBackground]);

    return { backgroundUrl: url, loading, refreshBackground };
}
