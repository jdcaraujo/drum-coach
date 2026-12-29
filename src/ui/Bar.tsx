import type { ReactNode } from 'react'
import { useApp } from '../state'
import { Icon } from './Icon'

/** The bar of an inner screen: the way back, and where he is. */
export function Bar({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  const { t } = useApp()
  return (
    <header className="top">
      <button className="round" onClick={onBack} aria-label={t('nav.back')}>
        <Icon name="arrow-left" />
      </button>
      <div className="where">
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  )
}
