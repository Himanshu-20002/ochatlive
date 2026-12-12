'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'

import { CtaButton } from './cta-button'
import { GoogleAuthPanel } from './google-auth-modal'

type AuthDialogContextValue = {
  openAuthModal: () => void
  closeAuthModal: () => void
}

const AuthDialogContext = createContext<AuthDialogContextValue | null>(null)

export function useAuthDialog() {
  const ctx = useContext(AuthDialogContext)
  if (!ctx) throw new Error('useAuthDialog must be used inside AuthDialogProvider')
  return ctx
}

export function AuthDialogProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)

  const openAuthModal = useCallback(() => setIsOpen(true), [])
  const closeAuthModal = useCallback(() => setIsOpen(false), [])

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  return (
    <AuthDialogContext.Provider value={{ openAuthModal, closeAuthModal }}>
      {children}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="auth-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="OChat Sign In or Sign Up"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeAuthModal}
            className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/45 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <motion.div
              key="auth-modal-card"
              initial={{ opacity: 0, y: 28, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex w-full justify-center"
            >
              <GoogleAuthPanel onClose={closeAuthModal} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthDialogContext.Provider>
  )
}

export function GetStartedButton({
  variant = 'primary',
  className,
  children = 'Get Started',
}: {
  variant?: 'primary' | 'secondary' | 'light'
  className?: string
  children?: ReactNode
}) {
  const { openAuthModal } = useAuthDialog()
  return (
    <CtaButton onClick={openAuthModal} variant={variant} className={className}>
      {children}
    </CtaButton>
  )
}
