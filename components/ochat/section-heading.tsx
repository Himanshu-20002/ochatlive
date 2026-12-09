import { cn } from '@/lib/utils'
import { Reveal } from './reveal'

type SectionHeadingProps = {
  eyebrow: string
  title: string
  titleId: string
  description?: string
  align?: 'left' | 'center'
  tone?: 'light' | 'dark'
}

export function SectionHeading({
  eyebrow,
  title,
  titleId,
  description,
  align = 'center',
  tone = 'light',
}: SectionHeadingProps) {
  const isDark = tone === 'dark'

  return (
    <Reveal
      className={cn(
        'flex max-w-2xl flex-col gap-3 sm:gap-5',
        align === 'center' ? 'mx-auto items-center text-center' : 'items-start text-left',
      )}
    >
      <p
        className={cn(
          'text-[11px] font-semibold uppercase tracking-[0.26em] sm:text-xs sm:tracking-[0.3em]',
          isDark ? 'text-blush' : 'text-plum-text',
        )}
      >
        {eyebrow}
      </p>
      <h2
        id={titleId}
        className={cn(
          'font-serif text-[1.75rem] leading-[1.12] font-medium text-balance sm:text-4xl lg:text-5xl',
          isDark ? 'text-surface' : 'text-ink',
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'text-sm leading-relaxed text-pretty sm:text-base lg:text-lg',
            isDark ? 'text-surface/80' : 'text-ink-soft',
          )}
        >
          {description}
        </p>
      )}
    </Reveal>
  )
}
