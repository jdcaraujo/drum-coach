import { useRef, useState } from 'react'
import { useApp, getAudio } from '../state'
import { exportAll, importAll } from '../db/dexie'
import { calibrate } from '../audio/calibration'
import type { CalibrationMethod } from '../audio/calibration'
import { track, deviceInfo, BUILD } from '../telemetry'
import { Icon } from './Icon'
import type { IconName } from './Icon'
import { Confirm } from './Confirm'
import { MicTest } from './MicTest'
import { Seg } from './Seg'
import { getLook, setLook } from './theme'
import type { Look } from './theme'

const LOOKS: Array<[Look, IconName]> = [
  ['auto', 'contrast'],
  ['light', 'sun'],
  ['dark', 'moon'],
]

export function Settings() {
  const { t, settings, updateSettings, refresh } = useApp()
  const [calState, setCalState] = useState<{ method: CalibrationMethod; progress: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [look, setLookState] = useState(getLook)
  const [backup, setBackup] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function runCalibration(method: CalibrationMethod) {
    setMessage(null)
    setCalState({ method, progress: 0 })
    try {
      const ctx = await getAudio()
      const r = await calibrate(ctx, method, settings.micSensitivity, (p) => setCalState({ method, progress: p }))
      track('calibration', {
        method,
        sensitivity: settings.micSensitivity,
        previousMs: settings.latencyMs,
        outputLatencyMs: Math.round((ctx.outputLatency || 0) * 1000),
        ...r,
      })
      if (r.latencyMs !== null) await updateSettings({ latencyMs: r.latencyMs })
      else setMessage(t('set.calFailed'))
    } catch (e) {
      track('calibration', { method, error: (e as Error).message })
      setMessage(t('player.micError', { msg: (e as Error).message }))
    } finally {
      setCalState(null)
    }
  }

  async function doExport() {
    track('export')
    const json = await exportAll({ build: BUILD, device: deviceInfo() })
    const blob = new Blob([json], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `drum-coach-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function doImport(file: File) {
    try {
      await importAll(await file.text())
      track('import', { bytes: file.size })
      await refresh()
      setMessage(t('set.imported'))
    } catch (e) {
      setMessage(t('set.importFailed', { msg: (e as Error).message }))
    }
  }

  return (
    <>
      <section className="group">
        <h2>{t('set.general')}</h2>
        <div className="row col">
          <span>{t('set.language')}</span>
          <Seg
            label={t('set.language')}
            value={settings.lang}
            options={[
              { value: 'en', label: 'English' },
              { value: 'pt', label: 'Português' },
            ]}
            onChange={(lang) => updateSettings({ lang })}
          />
        </div>
        <div className="row col">
          <span>{t('set.look')}</span>
          <Seg
            label={t('set.look')}
            value={look}
            options={LOOKS.map(([value, icon]) => ({
              value,
              label: (
                <>
                  <Icon name={icon} />
                  {t(`set.look.${value}`)}
                </>
              ),
            }))}
            onChange={(v) => {
              track('setting_change', { key: 'look', from: look, to: v })
              setLook(v)
              setLookState(v)
            }}
          />
        </div>
      </section>

      <section className="group">
        <h2>{t('set.practice')}</h2>
        <label className="row col">
          <span>
            {t('set.clickVolume')} <span className="muted mono">{Math.round(settings.clickVolume * 100)}%</span>
          </span>
          <input
            type="range"
            style={{ '--at': (settings.clickVolume - 0.1) / 0.9 } as React.CSSProperties}
            min={0.1}
            max={1}
            step={0.05}
            value={settings.clickVolume}
            onChange={(e) => updateSettings({ clickVolume: Number(e.target.value) })}
          />
        </label>
        <label className="row">
          <span>{t('set.guide')}</span>
          <input type="checkbox"
            role="switch" checked={settings.guide} onChange={(e) => updateSettings({ guide: e.target.checked })} />
        </label>
        <label className="row">
          <span>{t('set.newPerSession')}</span>
          <span className="pick">
          <select
            value={settings.newPerSession}
            onChange={(e) => updateSettings({ newPerSession: Number(e.target.value) })}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          <Icon name="chevron-down" />
          </span>
        </label>
        <label className="row">
          <span>
            {t('set.unlockAll')}
            <span className="block small muted">{t('set.unlockAllHint')}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.unlockAll}
            onChange={(e) => updateSettings({ unlockAll: e.target.checked })}
          />
        </label>
      </section>

      <section className="group">
        <h2>{t('set.microphone')}</h2>
        <label className="row">
          <span>{t('set.mic')}</span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.micEnabled}
            onChange={(e) => updateSettings({ micEnabled: e.target.checked })}
          />
        </label>
        <label className="row col">
          <span>
            {t('set.micSensitivity')} <span className="muted mono">{Math.round(settings.micSensitivity * 100)}%</span>
          </span>
          <input
            type="range"
            style={{ '--at': settings.micSensitivity } as React.CSSProperties}
            min={0}
            max={1}
            step={0.05}
            value={settings.micSensitivity}
            onChange={(e) => updateSettings({ micSensitivity: Number(e.target.value) })}
          />
        </label>
        <MicTest />
        <strong>{t('set.calibration')}</strong>
        <p className="small">
          {settings.latencyMs !== null ? t('set.latency', { n: settings.latencyMs }) : t('set.latencyNone')}
        </p>
        <div className="cal-buttons">
          {(['loopback', 'tap'] as const).map((m) => (
            <button key={m} className="btn cal" disabled={!!calState} onClick={() => runCalibration(m)}>
              <strong>{t(m === 'loopback' ? 'set.loopback' : 'set.tap')}</strong>
              <span className="small muted">{t(m === 'loopback' ? 'set.loopbackHint' : 'set.tapHint')}</span>
              {calState?.method === m && (
                <span className="cal-progress">
                  {t('set.calibrating')} <progress value={calState.progress} max={1} />
                </span>
              )}
            </button>
          ))}
        </div>
        <p className="muted small">{t('set.headphones')}</p>
      </section>

      <section className="group">
        <h2>{t('set.backup')}</h2>
        <p className="muted small">{t('set.exportHint')}</p>
        <div className="actions">
          <button className="btn" onClick={doExport}>
            <Icon name="download" />
            {t('set.export')}
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" />
            {t('set.import')}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              setBackup(e.target.files?.[0] ?? null)
              e.target.value = '' // so the same file can be chosen again
            }}
          />
        </div>
      </section>

      {backup && (
        <Confirm
          title={t('set.importSure')}
          text={t('set.importSureText')}
          yes={t('set.importYes')}
          onNo={() => setBackup(null)}
          onYes={() => {
            setBackup(null)
            doImport(backup)
          }}
        />
      )}
      {message && <p className="notice" role="status">{message}</p>}
      <p className="aside">{t('set.about')}</p>
    </>
  )
}
