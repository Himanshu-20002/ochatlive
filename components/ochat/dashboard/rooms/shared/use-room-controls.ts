'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { getRoomTheme, type RoomThemeId } from '@/Data/room-themes'
import {
  clearRoomChat,
  fetchRoomProfile,
  followRoom,
  unfollowRoom,
  updateRoomProfile,
  type RoomProfileDetail,
} from '@/lib/rooms-client'
import type { ModerationTarget } from './room-moderation-sheet'

type UseRoomControlsOptions = {
  roomCode: string
  fallbackTitle: string
  showToast: (text: string) => void
  onChatCleared?: () => void
}

export function useRoomControls({
  roomCode,
  fallbackTitle,
  showToast,
  onChatCleared,
}: UseRoomControlsOptions) {
  const [roomProfile, setRoomProfile] = useState<RoomProfileDetail | null>(null)
  const [isRoomProfileOpen, setIsRoomProfileOpen] = useState(false)
  const [isRoomFollowed, setIsRoomFollowed] = useState<boolean | null>(null)
  const [isFollowPending, setIsFollowPending] = useState(false)

  const [showThemeSheet, setShowThemeSheet] = useState(false)
  const [isSavingTheme, setIsSavingTheme] = useState(false)
  const [selectedThemeId, setSelectedThemeId] = useState<string>('royal-twilight')

  const [showClearChatModal, setShowClearChatModal] = useState(false)
  const [isClearingChat, setIsClearingChat] = useState(false)

  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [moderationTarget, setModerationTarget] = useState<ModerationTarget | null>(null)
  const [seatEmojis, setSeatEmojis] = useState<Record<string, string>>({})
  const seatEmojiTimersRef = useRef<Record<string, number>>({})

  const isFollowPendingRef = useRef(isFollowPending)
  isFollowPendingRef.current = isFollowPending
  const isRoomFollowedRef = useRef(isRoomFollowed)
  isRoomFollowedRef.current = isRoomFollowed
  const selectedThemeIdRef = useRef(selectedThemeId)
  selectedThemeIdRef.current = selectedThemeId
  const isSavingThemeRef = useRef(isSavingTheme)
  isSavingThemeRef.current = isSavingTheme
  const isClearingChatRef = useRef(isClearingChat)
  isClearingChatRef.current = isClearingChat
  const roomTitleRef = useRef(fallbackTitle)
  roomTitleRef.current = roomProfile?.title ?? fallbackTitle

  const activeTheme = useMemo(() => getRoomTheme(selectedThemeId), [selectedThemeId])

  useEffect(() => {
    let active = true
    fetchRoomProfile(roomCode)
      .then((profile) => {
        if (!active) return
        setRoomProfile(profile)
        setIsRoomFollowed(profile.isFollowed)
        if (profile.theme) setSelectedThemeId(profile.theme)
      })
      .catch(() => {})

    return () => {
      active = false
      for (const timer of Object.values(seatEmojiTimersRef.current)) {
        window.clearTimeout(timer)
      }
      seatEmojiTimersRef.current = {}
    }
  }, [roomCode])

  const triggerSeatEmoji = useCallback((userId: string, emoji: string) => {
    if (!userId || !emoji) return
    setSeatEmojis((prev) => ({ ...prev, [userId]: emoji }))
    const existingTimer = seatEmojiTimersRef.current[userId]
    if (existingTimer) window.clearTimeout(existingTimer)
    seatEmojiTimersRef.current[userId] = window.setTimeout(() => {
      setSeatEmojis((prev) => {
        const next = { ...prev }
        delete next[userId]
        return next
      })
      delete seatEmojiTimersRef.current[userId]
    }, 2000)
  }, [])

  const applyRemoteTheme = useCallback((theme: string) => {
    setSelectedThemeId(theme)
    setRoomProfile((prev) => (prev ? { ...prev, theme } : prev))
  }, [])

  const handleOpenRoomProfile = useCallback(() => {
    setIsRoomProfileOpen(true)
    fetchRoomProfile(roomCode)
      .then((profile) => {
        setRoomProfile(profile)
        setIsRoomFollowed(profile.isFollowed)
        if (profile.theme) setSelectedThemeId(profile.theme)
      })
      .catch(() => {})
  }, [roomCode])

  const handleCloseRoomProfile = useCallback(() => setIsRoomProfileOpen(false), [])
  const handleOpenThemeSheet = useCallback(() => setShowThemeSheet(true), [])
  const handleCloseThemeSheet = useCallback(() => setShowThemeSheet(false), [])
  const handleOpenClearChat = useCallback(() => setShowClearChatModal(true), [])
  const handleCloseClearChat = useCallback(() => setShowClearChatModal(false), [])
  const handleOpenEmojiPicker = useCallback(() => setShowEmojiPicker(true), [])
  const handleCloseEmojiPicker = useCallback(() => setShowEmojiPicker(false), [])
  const handleOpenModeration = useCallback((target: ModerationTarget) => setModerationTarget(target), [])
  const handleCloseModeration = useCallback(() => setModerationTarget(null), [])

  const handleToggleRoomFollow = useCallback(async () => {
    if (isFollowPendingRef.current) return
    const current = Boolean(isRoomFollowedRef.current)
    const next = !current
    setIsRoomFollowed(next)
    setRoomProfile((prev) =>
      prev
        ? {
            ...prev,
            isFollowed: next,
            followersCount: Math.max(0, prev.followersCount + (next ? 1 : -1)),
          }
        : prev,
    )
    setIsFollowPending(true)
    try {
      const result = next ? await followRoom(roomCode) : await unfollowRoom(roomCode)
      setIsRoomFollowed(result.isFollowed)
      setRoomProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowed: result.isFollowed,
              followersCount: result.followersCount,
            }
          : prev,
      )
      showToast(result.isFollowed ? 'Room followed' : 'Unfollowed room')
    } catch {
      setIsRoomFollowed(current)
      setRoomProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowed: current,
              followersCount: Math.max(0, prev.followersCount + (next ? -1 : 1)),
            }
          : prev,
      )
      showToast('Sign in to follow this room')
    } finally {
      setIsFollowPending(false)
    }
  }, [roomCode, showToast])

  const handleSelectTheme = useCallback(
    async (themeId: RoomThemeId) => {
      if (isSavingThemeRef.current) return
      const previousTheme = selectedThemeIdRef.current
      setSelectedThemeId(themeId)
      setIsSavingTheme(true)
      try {
        const updated = await updateRoomProfile(roomCode, { theme: themeId })
        setRoomProfile(updated)
        setShowThemeSheet(false)
        showToast(`Theme changed to ${getRoomTheme(themeId).name}`)
      } catch (err) {
        setSelectedThemeId(previousTheme)
        showToast(err instanceof Error ? err.message : 'Unable to change theme')
      } finally {
        setIsSavingTheme(false)
      }
    },
    [roomCode, showToast],
  )

  const handleConfirmClearChat = useCallback(async () => {
    if (isClearingChatRef.current) return
    setIsClearingChat(true)
    try {
      await clearRoomChat(roomCode)
      onChatCleared?.()
      setShowClearChatModal(false)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to clear chat')
    } finally {
      setIsClearingChat(false)
    }
  }, [onChatCleared, roomCode, showToast])

  const handleShareRoom = useCallback(async () => {
    const title = roomTitleRef.current
    const shareUrl = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({
          title,
          text: `Join ${title} (ID: ${roomCode}) on OChat Live`,
          url: shareUrl,
        })
        return
      }
    } catch {
      // User cancelled share sheet or share unavailable; fall back to copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl)
      showToast('Room link copied')
    } catch {
      showToast('Unable to share link')
    }
  }, [roomCode, showToast])

  const handleRoomUpdated = useCallback((updated: RoomProfileDetail) => {
    setRoomProfile(updated)
    setIsRoomFollowed(updated.isFollowed)
    if (updated.theme) setSelectedThemeId(updated.theme)
  }, [])

  return {
    roomProfile,
    isRoomProfileOpen,
    isRoomFollowed,
    isFollowPending,
    showThemeSheet,
    isSavingTheme,
    selectedThemeId,
    activeTheme,
    showClearChatModal,
    isClearingChat,
    showEmojiPicker,
    moderationTarget,
    seatEmojis,
    triggerSeatEmoji,
    applyRemoteTheme,
    handleOpenRoomProfile,
    handleCloseRoomProfile,
    handleOpenThemeSheet,
    handleCloseThemeSheet,
    handleOpenClearChat,
    handleCloseClearChat,
    handleOpenEmojiPicker,
    handleCloseEmojiPicker,
    handleOpenModeration,
    handleCloseModeration,
    handleToggleRoomFollow,
    handleSelectTheme,
    handleConfirmClearChat,
    handleShareRoom,
    handleRoomUpdated,
  }
}
