// Which name variant to display: as written in the documents (original) or the alternative spelling.
import { useSyncExternalStore } from 'react'

export type NameMode = 'orig' | 'alt'
const KEY = 'genealogy.names'
let mode: NameMode = 'orig'
try {
  if (localStorage.getItem(KEY) === 'alt') mode = 'alt'
} catch {
  /* file:// or privacy mode */
}
const listeners = new Set<() => void>()

export const getNameMode = () => mode
export function setNameMode(m: NameMode) {
  if (m === mode) return
  mode = m
  try {
    localStorage.setItem(KEY, m)
  } catch {
    /* ignore */
  }
  listeners.forEach((f) => f())
}
export function useNameMode(): NameMode {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => mode,
    () => mode,
  )
}
