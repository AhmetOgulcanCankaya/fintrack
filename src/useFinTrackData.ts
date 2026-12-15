import { useCallback, useEffect, useState } from 'react'
import { getDB, type DB } from './db/db'
import { exportSnapshot, type Snapshot } from './db/repo'

type State = { db: DB | null; data: Snapshot | null; error: string | null }

async function load(): Promise<State> {
  try {
    const db = await getDB()
    return { db, data: await exportSnapshot(db), error: null }
  } catch (e) {
    return { db: null, data: null, error: e instanceof Error ? e.message : String(e) }
  }
}

/** Veritabanındaki her şeyi okuyup bileşenlere verir; `reload` ile yeniden okunur. */
export function useFinTrackData() {
  const [state, setState] = useState<State>({ db: null, data: null, error: null })

  useEffect(() => {
    let alive = true
    void load().then((s) => alive && setState(s))
    return () => { alive = false }
  }, [])

  const reload = useCallback(async () => setState(await load()), [])

  return { ...state, reload }
}
