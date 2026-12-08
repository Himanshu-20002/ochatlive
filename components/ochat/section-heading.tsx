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
        'flex max-w-2xl flex-col gap-5',
        align === 'center' ? 'mx-auto items-center text-center' : 'items-start text-left',
      )}
    >
      <p
        className={cn(
          'text-xs font-semibold uppercase tracking-[0.3em]',
          isDark ? 'text-blush' : 'text-plum-text',
        )}
      >
        {eyebrow}
      </p>
      <h2
        id={titleId}
        className={cn(
          'font-serif text-4xl leading-[1.1] font-medium text-balance sm:text-5xl',
          isDark ? 'text-surface' : 'text-ink',
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'text-base leading-relaxed text-pretty sm:text-lg',
            isDark ? 'text-surface/80' : 'text-ink-soft',
          )}
        >
          {description}
        </p>
      )}
    </Reveal>
  )
}
