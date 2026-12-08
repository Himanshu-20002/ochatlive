import { cn } from '@/lib/utils'

type AvatarTone = 'lavender' | 'blush' | 'plum' | 'gold'
type AvatarSize = 'sm' | 'md' | 'lg' | 'xl'

const avatarToneClasses: Record<AvatarTone, string> = {
  lavender: 'bg-brand-primary text-surface',
  blush: 'bg-brand-romantic text-ink',
  plum: 'bg-brand-cta text-surface',
  gold: 'bg-brand-royal text-surface',
}

const avatarSizeClasses: Record<AvatarSize, string> = {
  sm: 'size-7 text-[10px]',
  md: 'size-9 text-xs',
  lg: 'size-12 text-base',
  xl: 'size-16 text-xl',
}

type AvatarProps = {
  initial: string
  tone?: AvatarTone
  size?: AvatarSize
  className?: string
}

export function Avatar({ initial, tone = 'lavender', size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-serif font-semibold',
        avatarToneClasses[tone],
        avatarSizeClasses[size],
        className,
      )}
    >
      {initial}
    </span>
  )
}
