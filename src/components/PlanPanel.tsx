import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DB } from '../db/db'
import { putSettings } from '../db/repo'
import type { PlanStep, Settings } from '../db/types'
import { newId } from '../domain/defaults'

interface Props { db: DB; settings: Settings; onChange: () => Promise<void> }

/** Plan kontrol listesi: kullanıcının kendi adımları; işaretle, ekle, sil. */
export function PlanPanel({ db, settings: s, onChange }: Props) {
  const { t } = useTranslation()
  const save = async (planSteps: PlanStep[]) => { await putSettings(db, { ...s, planSteps }); await onChange() }
  const [editId, setEditId] = useState<string | null>(null)
  const [subDraft, setSubDraft] = useState<Record<string, string>>({})
  const patch = (p: PlanStep, change: Partial<PlanStep>) => s.planSteps.map((x) => x.id === p.id ? { ...x, ...change } : x)
  const done = s.planSteps.filter((p) => p.done).length

  return (
    <section className="pan half">
      <h2>{t('plan.title')}</h2>
      {s.planSteps.length === 0 ? <p className="muted">{t('plan.empty')}</p> : (
        <>
          <p className="muted small">{t('plan.progress', { done, total: s.planSteps.length })}</p>
          <ul className="plan">
            {s.planSteps.map((p) => (
              <li key={p.id}>
                {editId === p.id ? (
                  <form className="form planedit" onSubmit={async (e) => {
                    e.preventDefault()
                    const f = new FormData(e.currentTarget)
                    const title = String(f.get('title')).trim()
                    if (!title) return
                    const description = String(f.get('description')).trim()
                    const { description: _old, ...rest } = p
                    setEditId(null)
                    await save(s.planSteps.map((x) => x.id === p.id ? { ...rest, title, ...(description && { description }) } : x))
                  }}>
                    <label>{t('plan.step')}<input name="title" required maxLength={120} defaultValue={p.title} autoFocus /></label>
                    <label>{t('plan.note')}<input name="description" defaultValue={p.description ?? ''} /></label>
                    <div className="end row"><button className="btn p">{t('edit.save')}</button><button type="button" className="btn" onClick={() => setEditId(null)}>{t('edit.cancel')}</button></div>
                  </form>
                ) : (<>
                <label className="check">
                  <input type="checkbox" checked={p.done} onChange={() => void save(s.planSteps.map((x) => x.id === p.id ? { ...x, done: !x.done } : x))} />
                  <span className={p.done ? 'struck' : ''}>{p.title}{p.description && <small>{p.description}</small>}</span>
                </label>
                <span>
                  <button className="x ed" aria-label={t('edit.named', { name: p.title })} title={t('edit.edit')} onClick={() => setEditId(p.id)}>✎</button>
                  <button className="x" aria-label={t('data.deleteNamed', { name: p.title })} title={t('data.delete')}
                    onClick={() => confirm(t('data.deleteItemConfirm', { name: p.title })) && void save(s.planSteps.filter((x) => x.id !== p.id))}>×</button>
                </span>
                {(p.subSteps?.length ?? 0) > 0 && <small className="muted subcount">{t('plan.subProgress', { done: p.subSteps!.filter((x) => x.done).length, total: p.subSteps!.length })}</small>}
                <ul className="substeps">
                  {p.subSteps?.map((c) => (
                    <li key={c.id}>
                      <label className="check">
                        <input type="checkbox" checked={c.done} onChange={() => void save(patch(p, { subSteps: p.subSteps!.map((x) => x.id === c.id ? { ...x, done: !x.done } : x) }))} />
                        <span className={c.done ? 'struck' : ''}>{c.title}</span>
                      </label>
                      <button className="x" aria-label={t('data.deleteNamed', { name: c.title })} title={t('data.delete')}
                        onClick={() => void save(patch(p, { subSteps: p.subSteps!.filter((x) => x.id !== c.id) }))}>×</button>
                    </li>
                  ))}
                  <li className="subadd">
                    <input aria-label={t('plan.subAdd')} placeholder={t('plan.subAdd')} value={subDraft[p.id] ?? ''}
                      onChange={(e) => setSubDraft({ ...subDraft, [p.id]: e.target.value })}
                      onKeyDown={(e) => {
                        const title = (subDraft[p.id] ?? '').trim()
                        if (e.key !== 'Enter' || !title) return
                        e.preventDefault()
                        setSubDraft({ ...subDraft, [p.id]: '' })
                        void save(patch(p, { subSteps: [...(p.subSteps ?? []), { id: newId('sub'), title, done: false }] }))
                      }} />
                  </li>
                </ul>
                </>)}
              </li>
            ))}
          </ul>
        </>
      )}
      <form className="form" onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const f = new FormData(form)
        const title = String(f.get('title')).trim()
        if (!title) return
        const description = String(f.get('description')).trim()
        form.reset()
        await save([...s.planSteps, { id: newId('step'), title, done: false, ...(description && { description }) }])
      }}>
        <label>{t('plan.step')}<input name="title" required maxLength={120} placeholder={t('plan.stepPh')} /></label>
        <label>{t('plan.note')}<input name="description" /></label>
        <div className="end"><button className="btn p">{t('edit.add')}</button></div>
      </form>
    </section>
  )
}
