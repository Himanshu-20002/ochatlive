import type { ReactNode } from 'react'

import type { OfficialTier } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

type OfficialAvatarFrameProps = {
  tier?: OfficialTier | string | null
  children: ReactNode
  className?: string
  /** Fine-tune overlay scale/offset if needed for tiny room seats vs large profile avatars */
  frameClassName?: string
}

export function isOfficialTier(tier?: OfficialTier | string | null): boolean {
  return tier === 'INTERNAL' || tier === 'EXTERNAL'
}

export function isOfficialMember(
  user?: { officialTier?: OfficialTier | string | null; isHost?: boolean | null } | null,
): boolean {
  if (!user) return false
  return isOfficialTier(user.officialTier) || Boolean(user.isHost)
}

/**
 * Wraps a circular user avatar with the shared Royal Gold Official circular frame
 * for all Official accounts (both INTERNAL and EXTERNAL).
 */
export function OfficialAvatarFrame({
  tier,
  children,
  className,
  frameClassName,
}: OfficialAvatarFrameProps) {
  if (!isOfficialTier(tier)) {
    return <>{children}</>
  }

  return (
    <span className={cn('relative inline-flex items-center justify-center', className)}>
      {children}
      <img
        src="/images/official/official-avatar-frame.webp"
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        className={cn(
          'pointer-events-none absolute top-[47%] left-1/2 z-10 h-[132%] w-[132%] max-w-none -translate-x-1/2 -translate-y-1/2 select-none object-contain',
          frameClassName,
        )}
      />
    </span>
  )
}
