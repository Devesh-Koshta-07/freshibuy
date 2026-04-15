const toBase64 = (value: string) =>
  typeof window === 'undefined' ? Buffer.from(value).toString('base64') : window.btoa(value)

const shimmerSvg = (accent: string) => `
  <svg width="800" height="800" viewBox="0 0 800 800" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="800" height="800" fill="${accent}"/>
    <path d="M0 0H220L460 800H240L0 0Z" fill="rgba(255,255,255,0.18)"/>
    <path d="M320 0H520L760 800H560L320 0Z" fill="rgba(255,255,255,0.1)"/>
  </svg>
`

export const getBlurDataURL = (accent = '#e8efe8') =>
  `data:image/svg+xml;base64,${toBase64(shimmerSvg(accent))}`

export const getOptimizedImageUrl = (source: string, width = 800) => {
  if (!source) return source
  if (source.startsWith('/')) return source

  try {
    const url = new URL(source)

    if (url.hostname === 'images.unsplash.com') {
      url.searchParams.set('auto', 'format')
      url.searchParams.set('fit', 'max')
      url.searchParams.set('fm', 'webp')
      url.searchParams.set('q', '80')
      url.searchParams.set('w', String(width))
      return url.toString()
    }

    if (url.hostname === 'res.cloudinary.com' && url.pathname.includes('/upload/')) {
      const nextPath = url.pathname.replace('/upload/', `/upload/f_auto,q_auto,w_${width},c_limit/`)
      return `${url.origin}${nextPath}${url.search}`
    }

    return url.toString()
  } catch {
    return source
  }
}
