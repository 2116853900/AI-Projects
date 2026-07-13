import { useState, useEffect } from 'react'

interface PowerState {
  onBattery: boolean
  isCharging: boolean
}

export function usePowerMonitor(): PowerState {
  const [state, setState] = useState<PowerState>({ onBattery: false, isCharging: true })

  useEffect(() => {
    window.electronAPI?.getPowerState().then(setState)

    const unsub = window.electronAPI?.on('power:state-changed', (data: any) => {
      setState(data as PowerState)
    })
    return () => { unsub?.() }
  }, [])

  return state
}
