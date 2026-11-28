import { useEffect } from 'react'
import { t } from './i18n'
import { CARD_FIELD_GROUPS, defaultCardFields, type CardFieldKey, type CardFields } from './types'

interface Props {
  value: CardFields
  onChange: (v: CardFields) => void
  onClose: () => void
}

/** Checkbox dialog: what tree cards show. Changes apply live. */
export function CardSettings({ value, onChange, onClose }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const toggle = (k: CardFieldKey) => onChange({ ...value, [k]: !value[k] })
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="cf-title">
        <div className="modal-head">
          <h2 id="cf-title">{t('cf.title')}</h2>
          <button className="ghost close-btn" aria-label={t('cf.done')} onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="muted small">{t('cf.hint')}</p>
        <div className="cf-groups">
          {CARD_FIELD_GROUPS.map((g) => (
            <fieldset key={g.group} className="cf-group">
              <legend>{t(g.group)}</legend>
              {g.keys.map((k) => (
                <label key={k} className="cf-item">
                  <input type="checkbox" checked={value[k]} onChange={() => toggle(k)} />
                  <span>{t('cf.' + k)}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="modal-foot">
          <button className="ghost" onClick={() => onChange(defaultCardFields())}>
            {t('cf.reset')}
          </button>
          <button className="primary" onClick={onClose}>
            {t('cf.done')}
          </button>
        </div>
      </div>
    </div>
  )
}
