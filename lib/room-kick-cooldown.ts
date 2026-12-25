export type RoomKickEntry = {
  roomCode: string
  kickedUntil: number
  reason?: string
}

const STORAGE_KEY = 'ochat_room_kicks'

function readStoredMap(): Record<string, RoomKickEntry> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, RoomKickEntry>
    const now = Date.now()
    const pruned: Record<string, RoomKickEntry> = {}
    let changed = false
    for (const [code, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.kickedUntil === 'number' && entry.kickedUntil > now) {
        pruned[code] = entry
      } else {
        changed = true
      }
    }
    if (changed) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pruned))
    }
    return pruned
  } catch {
    return {}
  }
}

export function saveRoomKickCooldown(
  roomCode: string,
  kickedUntil?: number,
  remainingSeconds?: number,
  reason?: string,
): void {
  if (typeof window === 'undefined' || !roomCode) return
  const until =
    typeof kickedUntil === 'number' && kickedUntil > Date.now()
      ? kickedUntil
      : Date.now() + Math.max(1, remainingSeconds ?? 30) * 1000
  const map = readStoredMap()
  map[roomCode] = { roomCode, kickedUntil: until, reason }
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota errors
  }
}

export function getActiveRoomKicks(): Record<string, RoomKickEntry> {
  return readStoredMap()
}

export function getRoomKickRemainingSeconds(roomCode: string): number {
  const entry = readStoredMap()[roomCode]
  if (!entry) return 0
  return Math.max(0, Math.ceil((entry.kickedUntil - Date.now()) / 1000))
}
