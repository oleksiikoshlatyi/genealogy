import { LANGS, setLang, t, useLang } from './i18n'

export function LangSwitch() {
  const lang = useLang()
  return (
    <div className="lang-switch" role="group" aria-label={t('lang.label')} title={t('lang.label')}>
      {LANGS.map((l) => (
        <button key={l.code} className={l.code === lang ? 'on' : ''} aria-pressed={l.code === lang} onClick={() => setLang(l.code)}>
          {l.label}
        </button>
      ))}
    </div>
  )
}
