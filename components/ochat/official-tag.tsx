import type { OfficialTier } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

type OfficialTagProps = {
  tier?: OfficialTier | string | null
  className?: string
}

/**
 * Renders the OchatLive "Official" pill tag beside the user ID.
 * Only INTERNAL official accounts render this placement/style; EXTERNAL
 * will use its own distinct tag and placement when enabled.
 */
export function OfficialTag({ tier, className }: OfficialTagProps) {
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
