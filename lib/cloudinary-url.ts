/**
 * Lightweight frontend helper to append responsive Cloudinary delivery parameters
 * (`f_auto,q_auto:good,dpr_auto,w_...`) to unsigned public Cloudinary URLs.
 *
 * Signed `/authenticated/s--...--/` URLs, legacy local paths, and data URLs
 * are returned untouched so signatures and compatibility are never broken.
 */
export function getOptimizedCloudinaryUrl(
  url: string | null | undefined,
  options?: {
    width?: number
    height?: number
    crop?: 'limit' | 'fill' | 'fit' | 'scale'
  },
): string {
  if (!url) return ''
  if (!url.startsWith('https://res.cloudinary.com/')) return url
  if (!url.includes('/image/upload/')) return url

  const marker = '/image/upload/'
  const idx = url.indexOf(marker)
  if (idx === -1) return url

  const afterMarker = url.slice(idx + marker.length)
  // If already transformed with explicit sizing or f_auto/q_auto, leave as-is unless width is missing
  const firstSegment = afterMarker.split('/')[0] ?? ''
  const isTransformSegment = firstSegment.includes('_') && !firstSegment.match(/^v\d+$/)
  if (isTransformSegment && (firstSegment.includes('w_') || !options?.width)) {
    return url
  }

  const transforms = ['f_auto', 'q_auto:good', 'dpr_auto']
  if (options?.width) transforms.push(`w_${Math.round(options.width)}`)
  if (options?.height) transforms.push(`h_${Math.round(options.height)}`)
  if (options?.crop) transforms.push(`c_${options.crop}`)

  if (isTransformSegment) {
    return `${url.slice(0, idx + marker.length)}${transforms.join(',')}/${afterMarker.slice(firstSegment.length + 1)}`
  }

  return `${url.slice(0, idx + marker.length)}${transforms.join(',')}/${afterMarker}`
}

export function isDirectImageUrl(url: string | null | undefined): boolean {
  if (!url) return false
  return (
    url.startsWith('https://res.cloudinary.com/') ||
    url.startsWith('/images/') ||
    url.startsWith('data:')
  )
}
