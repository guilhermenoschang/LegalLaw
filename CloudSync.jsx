import { useEffect, useState } from 'react'
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuth } from '@/lib/auth'
import { getAppStateSnapshot, hydrateAppState, subscribeToAppState } from '@/store'

export default function CloudSync() {
  const { user, localMode } = useAuth()
  const [status, setStatus] = useState('Aguardando sincronização')

  useEffect(() => {
    if (!db || !user || localMode) return undefined

    let cancelled = false
    let saveTimer = null
    let unsubscribe = () => {}
    let queue = Promise.resolve()
    const stateRef = doc(db, 'users', user.uid, 'appState', 'main')

    async function start() {
      const owner = localStorage.getItem('lf-cloud-owner')
      if (owner && owner !== user.uid) throw new Error('Outra conta neste navegador. Use um perfil separado para não misturar dados.')
      setStatus('Carregando dados da conta...')
      const initial = JSON.stringify(getAppStateSnapshot())
      const snap = await getDoc(stateRef)
      if (cancelled) return
      if (JSON.stringify(getAppStateSnapshot()) !== initial) throw new Error('Alterações durante o carregamento. Exporte o backup antes de recarregar.')
      if (snap.exists()) {
        localStorage.setItem('lf-before-cloud', JSON.stringify({ app: 'Legal Flow OS', ...JSON.parse(initial), exportedAt: new Date().toISOString() }))
        hydrateAppState(snap.data())
      }
      localStorage.setItem('lf-cloud-owner', user.uid)
      unsubscribe = subscribeToAppState(schedule)
      if (snap.exists()) setStatus('Dados carregados da conta')
      else schedule()
    }

    start().catch(error => {
      if (!cancelled) setStatus(error.message || 'Sincronização pendente; dados locais preservados.')
    })

    function schedule() {
      if (cancelled) return
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => {
        const snapshot = JSON.parse(JSON.stringify(getAppStateSnapshot()))
        queue = queue.then(async () => {
        if (cancelled) return
        try {
          if (new TextEncoder().encode(JSON.stringify(snapshot)).length > 800000) throw new Error('Backup grande: sincronização pausada. Exporte em Configurações.')
          setStatus('Sincronizando...')
          await setDoc(stateRef, {
            ...snapshot,
            updatedAt: serverTimestamp(),
          })
          if (!cancelled) setStatus('Dados sincronizados')
        } catch (error) {
          if (!cancelled) setStatus(error.message || 'Sincronização pendente; dados locais preservados.')
        }
        })
      }, 800)
    }

    return () => {
      cancelled = true
      window.clearTimeout(saveTimer)
      unsubscribe()
    }
  }, [user?.uid, localMode])

  if (!user || localMode) return null

  return (
    <div role="status" className="fixed bottom-3 left-3 z-40 max-w-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-white/90 dark:bg-gray-900/90 px-3 py-1 text-[11px] text-gray-500 shadow-sm">
      {status}
    </div>
  )
}
