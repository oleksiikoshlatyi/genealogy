import { useEffect, useRef, useState } from 'react'
import { LANGS, setLang, t, useLang } from './i18n'

/**
 * Language picker: compact "RU ▾" button with a custom list that always opens downward.
 * (A native <select> on macOS opens the list around the selected item, i.e. upward for the last one.)
 */
export function LangSwitch() {
  const lang = useLang()
  const cur = LANGS.find((l) => l.code === lang)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!open) return
    setActive(Math.max(0, LANGS.findIndex((l) => l.code === lang)))
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [open, lang])
  useEffect(() => {
    if (open) list.current?.focus()
  }, [open])

  const choose = (i: number) => {
    setLang(LANGS[i].code)
    setOpen(false)
    btn.current?.focus()
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false)
      btn.current?.focus()
    } else if (e.key === 'ArrowDown') setActive((a) => (a + 1) % LANGS.length)
    else if (e.key === 'ArrowUp') setActive((a) => (a - 1 + LANGS.length) % LANGS.length)
    else if (e.key === 'Enter' || e.key === ' ') choose(active)
    else return
    e.preventDefault()
  }

  return (
    <div className="lang-select" ref={box}>
      <button
        ref={btn}
        className="lang-select-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('lang.label')}
        title={t('lang.label')}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => e.key === 'ArrowDown' && (e.preventDefault(), setOpen(true))}
      >
        <span className="lang-select-code">{cur?.short}</span>
        <span className="lang-select-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <ul className="lang-menu" role="listbox" tabIndex={-1} ref={list} aria-label={t('lang.label')} onKeyDown={onKey}>
          {LANGS.map((l, i) => (
            <li
              key={l.code}
              role="option"
              aria-selected={l.code === lang}
              className={`${i === active ? 'active' : ''} ${l.code === lang ? 'on' : ''}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(i)}
            >
              <span className="lang-check">{l.code === lang ? '✓' : ''}</span>
              {l.label}
              <span className="lang-short">{l.short}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
