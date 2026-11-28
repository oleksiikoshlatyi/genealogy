// Icon-only button with an instant tooltip (CSS, via data-tip) and an accessible label.
export function IconButton({ icon, label, onClick, className = '', tipAlign }: { icon: string; label: string; onClick: () => unknown; className?: string; tipAlign?: 'left' | 'right' }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} data-tip={label} data-tip-align={tipAlign} onClick={onClick}>
      <span aria-hidden="true">{icon}</span>
    </button>
  )
}
