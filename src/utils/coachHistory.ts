export type EntryKind = 'question' | 'excerpt'
export interface CoachEntry {
  kind: EntryKind
  text: string
}
export interface CoachThread {
  id: string
  topic: string
  title: string
  updated: number
  entries: CoachEntry[]
}

export function historyKey(userId: string) {
  return 'codewise:coach:v1:' + (userId ? 'user:' + userId : 'guest')
}

function validEntry(item: CoachEntry) {
  return item && (item.kind === 'question' || item.kind === 'excerpt') && typeof item.text === 'string'
}

export function readThreads(raw: string | null): CoachThread[] {
  if (!raw) return []
  try {
    const list: CoachThread[] = JSON.parse(raw)
    if (!Array.isArray(list)) return []
    return list.filter(t => t && typeof t.id === 'string' && typeof t.title === 'string'
      && typeof t.topic === 'string' && Number.isFinite(t.updated)
      && Array.isArray(t.entries) && t.entries.length && t.entries.every(validEntry))
  } catch {
    return []
  }
}

// Only the explicitly saved editor text belongs here. The optional submission attachment
// is assembled separately for the clipboard and never passed to storage.
export function recordEntry(threads: CoachThread[], id: string, topic: string, kind: EntryKind, text: string) {
  const previous = threads.find(t => t.id === id)
  const clean = text.trim()
  if (!clean || (!previous && kind === 'excerpt')) return threads
  const title = previous?.title || clean.match(/《([^》]+)》/)?.[1] || clean.split('\n')[0]!.slice(0, 48)
  const thread: CoachThread = {
    id, topic: previous?.topic ?? topic, title, updated: Date.now(),
    entries: [...(previous?.entries ?? []), { kind, text: clean }],
  }
  return [thread, ...threads.filter(t => t.id !== id)].slice(0, 30)
}

export function makeFollowup(thread: CoachThread | undefined, text: string) {
  if (!thread) return text
  return [
    '以下是我整理的复盘记录：',
    ...thread.entries.map(e => (e.kind === 'question' ? '我的问题：' : '回复摘录：') + e.text),
    '这次想追问：' + text,
  ].join('\n\n')
}
