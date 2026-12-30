import { useEffect, useRef } from 'react'
import { useApp } from '../state'

/** A sheet that asks before something that can't be undone, as Beckon's "Delete this chat?". Back, Escape or a tap outside is no. */
export function Confirm({ title, text, yes, onYes, onNo }: { title: string; text: string; yes: string; onYes: () => void; onNo: () => void }) {
  const { t } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className="sheet"
      ref={ref}
      tabIndex={-1}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault()
        onNo()
      }}
      onClick={(e) => e.target === e.currentTarget && onNo()}
    >
      <div>
        <h1 id="confirm-title">{title}</h1>
        <p className="muted">{text}</p>
        <div className="actions">
          <button className="btn" onClick={onNo}>
            {t('confirm.cancel')}
          </button>
          <button className="btn danger" onClick={onYes}>
            {yes}
          </button>
        </div>
      </div>
    </dialog>
  )
}
