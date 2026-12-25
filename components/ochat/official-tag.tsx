import type { OfficialTier } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

type OfficialTagProps = {
  tier?: OfficialTier | string | null
  /**
   * 'id-pill' (default): clean lavender pill beside user ID (INTERNAL officials only)
   * 'crest': ornate Gold & Obsidian Official crest (EXTERNAL officials only)
   */
  variant?: 'id-pill' | 'crest'
  className?: string
}

/**
 * Renders the OchatLive Official badge with distinct design/placement per official tier,
 * never exposing tier names on the UI.
 */
export function OfficialTag({ tier, variant = 'id-pill', className }: OfficialTagProps) {
  if (variant === 'crest') {
    if (tier !== 'EXTERNAL') return null
    return (
      <img
        src="/images/official/official-external-tag.webp"
        alt="Official"
        draggable={false}
        decoding="async"
        className={cn('inline-block h-10 w-auto shrink-0 select-none object-contain', className)}
      />
    )
  }

  if (tier !== 'INTERNAL') return null

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#9b8ce8] bg-white/95 px-2.5 py-[2px] text-[10.5px] font-semibold leading-tight tracking-[0.01em] text-[#624fc6] select-none',
        className,
      )}
    >
      Official
    </span>
  )
}
