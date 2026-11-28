import { useEffect, useMemo, useRef, useState } from 'react'
import { getMarriage, marriageLine } from './types'
import { childrenOf, defaultCardFields, displayDate, fullName, joinName, lifeStatus, otherForm, shownForm, type CardFields, type Person, type Project } from './types'
import { t } from './i18n'
import { LifeHeart, statusLabel } from './PersonView'
import { canAddRelative, type RelativeKind } from './relatives'
import { checkPerson } from './gps'

const CARD_W = 248
const GAP_X = 22

interface Node {
  key: string
  person: Person
  x: number
  y: number
  parentKey: string | null
  /** sibling of the focus person: connected to the parents' bar above the focus card */
  sibling?: boolean
}

/** Sortable birth key "YYYYMMDD" from free-text birth/baptism date ('' if unknown). */
function birthKey(p: Person): string {
  const s = p.birth.date || p.baptism.date
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (m) return m[1] + m[2] + m[3]
  m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/)
  if (m) return m[3] + m[2].padStart(2, '0') + m[1].padStart(2, '0')
  m = s.match(/(\d{4})-(\d{2})/)
  if (m) return m[1] + m[2] + '00'
  m = s.match(/\d{4}/)
  return m ? m[0] + '0000' : ''
}

/** Full and half siblings, ordered by birth together with the person (unknown dates keep their order, last). */
export function siblingsInOrder(project: Project, p: Person): Person[] {
  const sibs = Object.values(project.people).filter(
    (x) => x.id !== p.id && ((!!p.fatherId && x.fatherId === p.fatherId) || (!!p.motherId && x.motherId === p.motherId)),
  )
  const all = [p, ...sibs]
  return all
    .map((x, i) => ({ x, i, k: birthKey(x) }))
    .sort((a, b) => (a.k && b.k ? a.k.localeCompare(b.k) || a.i - b.i : a.k ? -1 : b.k ? 1 : a.i - b.i))
    .map((e) => e.x)
}

interface Props {
  emptyActions?: React.ReactNode
  project: Project
  focusId: string | null
  selectedId: string | null
  onSelect: (id: string) => void
  onFocus: (id: string) => void
  photoUrl: (docId: string) => string | undefined
  ancestorDepth?: number
  descendantDepth?: number
  /** editor only: enables the card context menu (right click / long press / hover "+") */
  onAddRelative?: (personId: string, kind: RelativeKind) => void
  /** editor only: open a file picker for the person's photo / accept a dropped image */
  onPickPhoto?: (personId: string) => void
  onDropPhoto?: (personId: string, file: File) => void
}

interface Menu {
  personId: string
  x: number
  y: number
}

const MENU_ITEMS: { kind: RelativeKind; icon: string; label: string }[] = [
  { kind: 'father', icon: '👨', label: 'ctx.addFather' },
  { kind: 'mother', icon: '👩', label: 'ctx.addMother' },
  { kind: 'spouse', icon: '💍', label: 'ctx.addSpouse' },
  { kind: 'son', icon: '👦', label: 'ctx.addSon' },
  { kind: 'daughter', icon: '👧', label: 'ctx.addDaughter' },
  { kind: 'brother', icon: '🧑', label: 'ctx.addBrother' },
  { kind: 'sister', icon: '👱‍♀️', label: 'ctx.addSister' },
]
const MENU_W = 232

/** Card height for the enabled fields: room for a 2-line name plus one line per optional row. */
function cardHeight(f: CardFields): number {
  const rows =
    +f.altName + +f.maidenName + +(f.birthDate || f.birthPlace) + +(f.deathDate || f.deathPlace) +
    +f.residence + +f.estate + +f.religion + +f.occupation + +f.spouse
  return Math.max(72, 26 + 31 + rows * 15)
}

/** On the card a place is shortened to its first part (settlement); the full address shows on hover. */
const shortPlace = (s: string) => s.split(',')[0].trim()

interface CardLine {
  key: string
  sym?: string
  text: string
  title: string
  cls?: string
  /** card shows a shortened text — the popover has more */
  more?: boolean
}

function cardLines(p: Person, f: CardFields, project: Project, isFocus: boolean): CardLine[] {
  const out: CardLine[] = []
  if (f.altName) {
    const o = otherForm(p)
    const s = o ? joinName(o) : ''
    if (s) out.push({ key: 'alt', text: s, title: s, cls: 'card-alt' })
  }
  if (f.maidenName) {
    const m = shownForm(p).maidenName
    if (m) out.push({ key: 'maiden', sym: t('card.maiden'), text: m, title: `${t('p.maidenName')}: ${m}` })
  }
  if (f.birthDate || f.birthPlace) {
    // birth falls back to baptism when nothing is known about the birth itself
    const useBapt = !p.birth.date.trim() && !p.birth.place.trim() && !!(p.baptism.date.trim() || p.baptism.place.trim())
    const ev = useBapt ? p.baptism : p.birth
    const d = f.birthDate ? displayDate(ev.date) : ''
    const pl = f.birthPlace ? ev.place.trim() : ''
    const s = [d, shortPlace(pl)].filter(Boolean).join(', ')
    const full = [d, pl].filter(Boolean).join(', ')
    if (s) out.push({ key: 'birth', sym: useBapt ? '≈' : '*', text: s, title: `${t(useBapt ? 'p.baptism' : 'p.birth')}: ${full}`, more: full !== s })
  }
  if (f.deathDate || f.deathPlace) {
    const d = f.deathDate ? displayDate(p.death.date) : ''
    const pl = f.deathPlace ? p.death.place.trim() : ''
    const s = [d, shortPlace(pl)].filter(Boolean).join(', ')
    const full = [d, pl].filter(Boolean).join(', ')
    if (s) out.push({ key: 'death', sym: '†', text: s, title: `${t('p.death')}: ${full}`, more: full !== s })
  }
  for (const k of ['residence', 'estate', 'religion', 'occupation'] as const) {
    const v = f[k] ? p[k].trim() : ''
    if (!v) continue
    const text = k === 'residence' ? shortPlace(v) : v
    out.push({ key: k, sym: t('card.' + k), text, title: `${t('p.' + k)}: ${v}`, more: text !== v })
  }
  if (f.spouse && isFocus) {
    const parts = p.spouseIds
      .map((id) => project.people[id])
      .filter(Boolean)
      .map((x) => {
        const m = getMarriage(project, p.id, x.id)
        const d = displayDate(m.date)
        return { short: (d ? d + ' ' : '') + fullName(x), full: fullName(x) + (marriageLine(m) ? ` (⚭ ${marriageLine(m)})` : '') }
      })
    if (parts.length) {
      const text = parts.map((x) => x.short).join(', ')
      const full = parts.map((x) => x.full).join('; ')
      out.push({ key: 'spouse', sym: '⚭', text, title: `${t('p.spouses')}: ${full}` })
    }
  }
  return out
}

/** Classic tidy layout: leaves get consecutive slots, parents sit over the middle of their kids. */
function tidy(
  root: Person,
  kids: (p: Person) => Person[],
  maxDepth: number,
  dir: 1 | -1,
  prefix: string,
): Node[] {
  const out: Node[] = []
  let slot = 0
  const walk = (p: Person, depth: number, key: string, parentKey: string | null, seen: Set<string>): number => {
    const ks = depth < maxDepth && !seen.has(p.id) ? kids(p) : []
    const next = new Set(seen).add(p.id)
    let x: number
    if (ks.length === 0) {
      x = slot++
    } else {
      const xs = ks.map((k, i) => walk(k, depth + 1, `${key}.${i}`, key, next))
      x = (xs[0] + xs[xs.length - 1]) / 2
    }
    out.push({ key: prefix + key, person: p, x, y: dir * depth, parentKey: parentKey === null ? null : prefix + parentKey })
    return x
  }
  walk(root, 0, '0', null, new Set())
  // re-centre so that the root is at x = 0
  const rootX = out.find((n) => n.key === prefix + '0')!.x
  return out.map((n) => ({ ...n, x: n.x - rootX }))
}

export function Tree({ emptyActions, project, focusId, selectedId, onSelect, onFocus, photoUrl, ancestorDepth = 4, descendantDepth = 3, onAddRelative, onPickPhoto, onDropPhoto }: Props) {
  const focus = focusId ? project.people[focusId] : undefined

  const fields = project.cardFields ?? defaultCardFields()
  const showSiblings = fields.siblings
  const nodes = useMemo(() => {
    if (!focus) return []
    const P = project.people
    const anc = tidy(focus, (p) => [p.fatherId, p.motherId].filter((id): id is string => !!id && !!P[id]).map((id) => P[id]), ancestorDepth, -1, 'a')
    const des = tidy(focus, (p) => childrenOf(project, p.id), descendantDepth, 1, 'd').filter((n) => n.key !== 'd0')
    // descendants hang from the focus card that lives in the ancestor layout
    const out: Node[] = [...anc, ...des.map((n) => (n.parentKey === 'd0' ? { ...n, parentKey: 'a0' } : n))]
    if (showSiblings) {
      // brothers & sisters share the focus row: older to the left, younger to the right
      const row = siblingsInOrder(project, focus)
      const at = row.indexOf(focus)
      row.forEach((x, i) => {
        if (x.id !== focus.id) out.push({ key: 's' + x.id, person: x, x: i - at, y: 0, parentKey: 'a0', sibling: true })
      })
    }
    return out
  }, [project, focus, ancestorDepth, descendantDepth, showSiblings])

  // ---- pan & zoom (mouse + touch + pinch) ----
  const box = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ x: 0, y: 0, k: 1 })
  const viewRef = useRef(view)
  viewRef.current = view
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map())
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null)
  const pinch = useRef<{ dist: number; midX: number; midY: number; vx: number; vy: number; vk: number } | null>(null)
  const suppressClick = useRef(false)
  const sizeRef = useRef<{ w: number; h: number } | null>(null)

  // ---- card context menu ----
  const [menu, setMenu] = useState<Menu | null>(null)
  // instant popover with the full text of a card line (places get truncated on the card)
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  const showTip = (e: React.MouseEvent<HTMLElement>, text: string) => {
    const el = box.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const lr = e.currentTarget.getBoundingClientRect()
    setTip({ text, x: Math.max(8, Math.min(lr.left - r.left, r.width - 328)), y: lr.bottom - r.top + 4 })
  }
  const longPress = useRef<number | null>(null)
  const cancelLongPress = () => {
    if (longPress.current !== null) window.clearTimeout(longPress.current)
    longPress.current = null
  }
  const openMenu = (personId: string, clientX: number, clientY: number) => {
    const el = box.current
    if (!el || !onAddRelative) return
    const r = el.getBoundingClientRect()
    const menuH = 340
    const x = Math.max(8, Math.min(clientX - r.left, r.width - MENU_W - 8))
    const y = Math.max(8, Math.min(clientY - r.top, r.height - menuH - 8))
    setMenu({ personId, x, y })
  }
  useEffect(() => {
    if (!menu) return
    const close = (e: Event) => {
      if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Escape') return
      if (e.type === 'pointerdown' && (e.target as HTMLElement)?.closest('.tree-menu')) return
      setMenu(null)
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', close)
    window.addEventListener('resize', close)
    window.addEventListener('wheel', close, true)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('wheel', close, true)
    }
  }, [menu])
  useEffect(() => setMenu(null), [focusId])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const r = el.getBoundingClientRect()
    sizeRef.current = { w: r.width, h: r.height }
    setView({ x: r.width / 2, y: r.height / 2, k: 1 })
  }, [focusId])

  // keep tree centered when canvas resizes (window resize or side panel open/close)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect
      if (!cr || cr.width === 0 || cr.height === 0) return
      const prev = sizeRef.current
      sizeRef.current = { w: cr.width, h: cr.height }
      if (!prev) setView({ x: cr.width / 2, y: cr.height / 2, k: 1 })
      else if (prev.w !== cr.width || prev.h !== cr.height)
        setView((v) => ({ ...v, x: v.x + (cr.width - prev.w) / 2, y: v.y + (cr.height - prev.h) / 2 }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [focusId])

  // non-passive wheel & touchmove listeners so browser never scrolls/bounces the page
  useEffect(() => {
    const el = box.current
    if (!el) return
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const mx = e.clientX - r.left
      const my = e.clientY - r.top
      setView((v) => {
        const k = Math.min(2.5, Math.max(0.25, v.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))
        return { k, x: mx - ((mx - v.x) * k) / v.k, y: my - ((my - v.y) * k) / v.k }
      })
    }
    const preventTouch = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest('.tree-zoom')) return
      e.preventDefault()
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    el.addEventListener('touchmove', preventTouch, { passive: false })
    return () => {
      el.removeEventListener('wheel', handleWheel)
      el.removeEventListener('touchmove', preventTouch)
    }
  }, [focusId])

  const zoomCenter = (factor: number) => {
    const el = box.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const cx = r.width / 2
    const cy = r.height / 2
    setView((v) => {
      const k = Math.min(2.5, Math.max(0.25, v.k * factor))
      return { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k }
    })
  }

  if (!focus)
    return (
      <div className="tree-empty">
        <div className="tree-empty-icon">🌳</div>
        <div>{t(emptyActions ? 'tree.emptyEdit' : 'tree.emptyView')}</div>
        {emptyActions && <div className="tree-empty-actions">{emptyActions}</div>}
      </div>
    )

  const CARD_H = cardHeight(fields)
  const ROW = CARD_H + 54
  const px = (n: Node) => n.x * (CARD_W + GAP_X)
  const py = (n: Node) => n.y * ROW
  const byKey = new Map(nodes.map((n) => [n.key, n]))

  const startPinch = () => {
    const pts = [...pointers.current.values()]
    if (pts.length < 2 || !box.current) return
    const r = box.current.getBoundingClientRect()
    const [a, b] = pts
    const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const midX = (a.x + b.x) / 2 - r.left
    const midY = (a.y + b.y) / 2 - r.top
    const v = viewRef.current
    pinch.current = { dist, midX, midY, vx: v.x, vy: v.y, vk: v.k }
    drag.current = null
  }

  const endPointer = (e: React.PointerEvent) => {
    cancelLongPress()
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 1) {
      const [only] = pointers.current.values()
      const v = viewRef.current
      drag.current = { x: only.x, y: only.y, vx: v.x, vy: v.y, moved: true }
    } else if (pointers.current.size === 0) {
      if (drag.current?.moved) {
        suppressClick.current = true
        setTimeout(() => {
          suppressClick.current = false
        }, 50)
      }
      drag.current = null
    }
  }

  return (
    <div
      className="tree"
      ref={box}
      onPointerDown={(e) => {
        setTip(null)
        if ((e.target as HTMLElement).closest('.tree-zoom, .tree-menu, .card-add')) return
        cancelLongPress()
        const cardEl = (e.target as HTMLElement).closest<HTMLElement>('.card')
        if (onAddRelative && e.pointerType !== 'mouse' && cardEl?.dataset.pid) {
          const pid = cardEl.dataset.pid, cx = e.clientX, cy = e.clientY
          longPress.current = window.setTimeout(() => {
            longPress.current = null
            if (drag.current?.moved || pointers.current.size !== 1) return
            drag.current = null
            pointers.current.clear()
            suppressClick.current = true
            setTimeout(() => {
              suppressClick.current = false
            }, 400)
            openMenu(pid, cx, cy)
          }, 550)
        }
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.current.size === 2) {
          cancelLongPress()
          startPinch()
        } else if (pointers.current.size === 1) {
          const v = viewRef.current
          drag.current = { x: e.clientX, y: e.clientY, vx: v.x, vy: v.y, moved: false }
        }
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId)) return
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.current.size >= 2 && pinch.current && box.current) {
          const r = box.current.getBoundingClientRect()
          const [a, b] = [...pointers.current.values()]
          const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1
          const midX = (a.x + b.x) / 2 - r.left
          const midY = (a.y + b.y) / 2 - r.top
          const p = pinch.current
          const k = Math.min(2.5, Math.max(0.25, (p.vk * dist) / p.dist))
          const x = midX - ((p.midX - p.vx) * k) / p.vk
          const y = midY - ((p.midY - p.vy) * k) / p.vk
          setView({ x, y, k })
          return
        }
        const d = drag.current
        if (d) {
          const dx = e.clientX - d.x
          const dy = e.clientY - d.y
          if (!d.moved && Math.hypot(dx, dy) > 6) {
            d.moved = true
            cancelLongPress()
            try {
              ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
            } catch {
              /* ignore */
            }
          }
          if (d.moved) setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }))
        }
      }}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
    >
      <div className="tree-zoom">
        <button title={t('tree.zoomIn')} aria-label={t('tree.zoomIn')} onClick={() => zoomCenter(1.2)}>+</button>
        <button title={t('tree.zoomOut')} aria-label={t('tree.zoomOut')} onClick={() => zoomCenter(1 / 1.2)}>−</button>
        <button
          title={t('tree.center')}
          aria-label={t('tree.center')}
          onClick={() => {
            const r = box.current!.getBoundingClientRect()
            setView({ x: r.width / 2, y: r.height / 2, k: 1 })
          }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="8" cy="8" r="5" />
            <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
            <path d="M8 0.8v2.6M8 12.6v2.6M0.8 8h2.6M12.6 8h2.6" />
          </svg>
        </button>
      </div>
      {/* Zoom in (k >= 1): CSS zoom, so text is re-rendered crisply (transform: scale blurs it).
          Zoom out (k < 1): transform: scale, because CSS zoom hits the browser's minimum font size
          and text stops shrinking with the cards. */}
      <div className="tree-canvas" style={{ transform: `translate(${view.x}px, ${view.y}px)${view.k < 1 ? ` scale(${view.k})` : ''}` }}>
        <div className="tree-zoomed" style={{ zoom: view.k >= 1 ? view.k : 1 }}>
        <svg className="tree-lines" style={{ overflow: 'visible' }} width="1" height="1">
          {nodes.map((n) => {
            const parent = n.parentKey ? byKey.get(n.parentKey) : undefined
            if (!parent) return null
            if (n.sibling) {
              // from the parents' bar above the focus card down to the sibling
              const yTop = py(n) - CARD_H / 2
              const ym = yTop - (ROW - CARD_H) / 2
              return <path key={n.key} d={`M${px(parent)},${ym} H${px(n)} V${yTop}`} />
            }
            const [a, b] = n.y < parent.y ? [n, parent] : [parent, n] // a above b
            const x1 = px(a), y1 = py(a) + CARD_H / 2
            const x2 = px(b), y2 = py(b) - CARD_H / 2
            const ym = (y1 + y2) / 2
            return <path key={n.key} d={`M${x1},${y1} V${ym} H${x2} V${y2}`} />
          })}
        </svg>
        {nodes.map((n) => {
          const p = n.person
          const photo = p.photoDocId ? photoUrl(p.photoDocId) : undefined
          const docCount = fields.docs ? Object.values(project.docs).filter((d) => d.personIds.includes(p.id)).length : 0
          const st = fields.status ? lifeStatus(p) : 'unknown'
          const lines = cardLines(p, fields, project, n.key === 'a0')
          return (
            <div
              key={n.key}
              className={`card sex-${p.sex} status-${st} ${p.id === selectedId ? 'selected' : ''} ${n.key === 'a0' ? 'focus' : ''}`}
              style={{ left: px(n) - CARD_W / 2, top: py(n) - CARD_H / 2, width: CARD_W, height: CARD_H }}
              onClick={() => !suppressClick.current && onSelect(p.id)}
              onDoubleClick={() => !suppressClick.current && onFocus(p.id)}
              onContextMenu={
                onAddRelative
                  ? (e) => {
                      e.preventDefault()
                      openMenu(p.id, e.clientX, e.clientY)
                    }
                  : undefined
              }
              data-pid={p.id}
              onDragOver={
                onDropPhoto
                  ? (e) => {
                      if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) {
                        e.preventDefault()
                        e.currentTarget.classList.add('drop')
                      }
                    }
                  : undefined
              }
              onDragLeave={onDropPhoto ? (e) => e.currentTarget.classList.remove('drop') : undefined}
              onDrop={
                onDropPhoto
                  ? (e) => {
                      e.preventDefault()
                      e.currentTarget.classList.remove('drop')
                      const f = e.dataTransfer.files?.[0]
                      if (f) onDropPhoto(p.id, f)
                    }
                  : undefined
              }
            >
              {onAddRelative && (
                <button
                  className="card-add"
                  aria-label={t('ctx.more')}
                  title={t('ctx.more')}
                  onClick={(e) => {
                    e.stopPropagation()
                    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
                    openMenu(p.id, r.left, r.bottom + 4)
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                >
                  +
                </button>
              )}
              {fields.photo &&
                (photo ? (
                  <img src={photo} alt="" title={t(onAddRelative ? 'tree.dblclickEdit' : 'tree.dblclick')} />
                ) : (
                  <div className="avatar" title={t(onAddRelative ? 'tree.dblclickEdit' : 'tree.dblclick')}>
                    {(shownForm(p).firstName || shownForm(p).lastName || '?')[0]}
                  </div>
                ))}
              <div className="card-body">
                {(() => {
                  // hovering the name swaps it with the other spelling (original <-> alternative)
                  const o = otherForm(p)
                  const other = o ? joinName(o) : ''
                  const main = fullName(p)
                  const swap = !!other && other !== main
                  return (
                    <div className={`card-name ${docCount > 0 ? 'has-docs' : ''} ${swap ? 'has-other' : ''}`}>
                      <span className="nm-main">{main}</span>
                      {swap && <span className="nm-other">{other}</span>}
                    </div>
                  )
                })()}
                {lines.map((l, i) => (
                  <div
                    key={l.key}
                    className={`card-line ${l.cls ?? ''} ${l.more ? 'more' : ''} ${i === lines.length - 1 ? 'last' : ''}`}
                    onMouseEnter={(e) => showTip(e, l.title)}
                    onMouseLeave={() => setTip(null)}
                  >
                    {l.sym && <span className="card-sym">{l.sym}</span>}
                    {l.text}
                  </div>
                ))}
              </div>
              {docCount > 0 && <div className="card-docs" title={t('tree.docs')}>📎{docCount}</div>}
              {(() => {
                // GPS plausibility warnings (editor and mini-site alike)
                const iss = checkPerson(project, p)
                if (!iss.length) return null
                const text = `${t('gps.issuesTitle')}: ` + iss.map((x) => x.text).join(' · ')
                return (
                  <span className="card-warn" aria-label={text} onMouseEnter={(e) => showTip(e, text)} onMouseLeave={() => setTip(null)}>
                    ⚠️
                  </span>
                )
              })()}
              {st !== 'unknown' && (
                <div className="card-life" data-tip={statusLabel(p)} data-tip-align="right" aria-label={statusLabel(p)}>
                  <LifeHeart status={st} size={14} />
                </div>
              )}
            </div>
          )
        })}
        </div>
      </div>
      {tip && !menu && (
        <div className="card-tip" style={{ left: tip.x, top: tip.y }}>
          {tip.text}
        </div>
      )}
      {menu && onAddRelative && project.people[menu.personId] && (
        <div className="tree-menu" role="menu" style={{ left: menu.x, top: menu.y, width: MENU_W }} onContextMenu={(e) => e.preventDefault()}>
          <div className="tree-menu-title">{fullName(project.people[menu.personId])}</div>
          {MENU_ITEMS.filter((it) => it.kind !== 'father' && it.kind !== 'mother' ? true : canAddRelative(project.people[menu.personId], it.kind)).map((it) => {
            const ok = canAddRelative(project.people[menu.personId], it.kind)
            return (
              <button
                key={it.kind}
                role="menuitem"
                aria-disabled={!ok}
                className={ok ? undefined : 'off'}
                title={ok ? undefined : t('ctx.siblingNeedsParent')}
                onClick={() => {
                  if (!ok) return
                  setMenu(null)
                  onAddRelative(menu.personId, it.kind)
                }}
              >
                <span className="tm-icon">{it.icon}</span>
                {t(it.label)}
              </button>
            )
          })}
          <div className="tree-menu-sep" />
          {onPickPhoto && (
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null)
                onPickPhoto(menu.personId)
              }}
            >
              <span className="tm-icon">📷</span>
              {t('ctx.photo')}
            </button>
          )}
          <button
            role="menuitem"
            onClick={() => {
              setMenu(null)
              onSelect(menu.personId)
            }}
          >
            <span className="tm-icon">✏️</span>
            {t('ctx.open')}
          </button>
          {menu.personId !== focusId && (
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null)
                onFocus(menu.personId)
              }}
            >
              <span className="tm-icon">🌳</span>
              {t('p.focus')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
