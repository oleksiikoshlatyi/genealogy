import { useEffect, useMemo, useRef, useState } from 'react'
import { childrenOf, fullName, lifeStatus, shownForm, years, type Person, type Project } from './types'
import { t } from './i18n'
import { LifeHeart, statusLabel } from './PersonView'

const CARD_W = 224
const CARD_H = 92
const GAP_X = 22
const ROW = 146

interface Node {
  key: string
  person: Person
  x: number
  y: number
  parentKey: string | null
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

export function Tree({ emptyActions, project, focusId, selectedId, onSelect, onFocus, photoUrl, ancestorDepth = 4, descendantDepth = 3 }: Props) {
  const focus = focusId ? project.people[focusId] : undefined

  const nodes = useMemo(() => {
    if (!focus) return []
    const P = project.people
    const anc = tidy(focus, (p) => [p.fatherId, p.motherId].filter((id): id is string => !!id && !!P[id]).map((id) => P[id]), ancestorDepth, -1, 'a')
    const des = tidy(focus, (p) => childrenOf(project, p.id), descendantDepth, 1, 'd').filter((n) => n.key !== 'd0')
    // descendants hang from the focus card that lives in the ancestor layout
    return [...anc, ...des.map((n) => (n.parentKey === 'd0' ? { ...n, parentKey: 'a0' } : n))]
  }, [project, focus, ancestorDepth, descendantDepth])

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
        if ((e.target as HTMLElement).closest('.tree-zoom')) return
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pointers.current.size === 2) {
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
      <div className="tree-canvas" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        <svg className="tree-lines" style={{ overflow: 'visible' }} width="1" height="1">
          {nodes.map((n) => {
            const parent = n.parentKey ? byKey.get(n.parentKey) : undefined
            if (!parent) return null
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
          const spouses = n.key === 'a0' ? p.spouseIds.map((id) => project.people[id]).filter(Boolean) : []
          const docCount = Object.values(project.docs).filter((d) => d.personIds.includes(p.id)).length
          const st = lifeStatus(p)
          const yr = years(p)
          return (
            <div
              key={n.key}
              className={`card sex-${p.sex} status-${st} ${p.id === selectedId ? 'selected' : ''} ${n.key === 'a0' ? 'focus' : ''}`}
              style={{ left: px(n) - CARD_W / 2, top: py(n) - CARD_H / 2, width: CARD_W, height: CARD_H }}
              onClick={() => !suppressClick.current && onSelect(p.id)}
              onDoubleClick={() => !suppressClick.current && onFocus(p.id)}
              title={t('tree.dblclick')}
            >
              {photo ? <img src={photo} alt="" /> : <div className="avatar">{(shownForm(p).firstName || shownForm(p).lastName || '?')[0]}</div>}
              <div className="card-body">
                <div className={`card-name ${docCount > 0 ? 'has-docs' : ''}`}>{fullName(p)}</div>
                {yr && <div className="card-years">{yr}</div>}
                {spouses.length > 0 && <div className="card-spouse" title={spouses.map((s) => fullName(s)).join(', ')}>⚭ {spouses.map((s) => fullName(s)).join(', ')}</div>}
              </div>
              {docCount > 0 && <div className="card-docs" title={t('tree.docs')}>📎{docCount}</div>}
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
  )
}
