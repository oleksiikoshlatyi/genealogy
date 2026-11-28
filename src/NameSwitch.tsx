import { t } from './i18n'
import { setNameMode, useNameMode, type NameMode } from './names'
import { hasName, type Project } from './types'

export function NameSwitch({ project }: { project?: Project | null }) {
  const mode = useNameMode()
  // "alternative spelling: 3 of 9" — shown as an instant tooltip on the Alternative button
  const people = project ? Object.values(project.people) : []
  const withAlt = people.filter((p) => hasName(p.alt)).length
  const altTip = project ? (withAlt ? t('names.altCount', { n: withAlt, total: people.length }) : t('names.altNone')) : undefined
  const opts: NameMode[] = ['orig', 'alt']
  return (
    <div className="lang-switch name-switch" role="group" aria-label={t('names.label')} title={t('names.hint')}>
      <span className="switch-label">{t('names.label')}</span>
      {opts.map((m) => (
        <button
          key={m}
          className={m === mode ? 'on' : ''}
          aria-pressed={m === mode}
          onClick={() => setNameMode(m)}
          data-tip={m === 'alt' ? altTip : undefined}
          data-tip-align={m === 'alt' ? 'right' : undefined}
        >
          {t('names.' + m)}
        </button>
      ))}
    </div>
  )
}
