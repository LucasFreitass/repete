let contexto: AudioContext | null = null

/** O iPhone só libera som depois de um toque, então prepare em um clique. */
export function prepararSom(): void {
  try {
    // Toca junto com a música, sem pausar. O custo é obedecer ao modo silencioso.
    const { audioSession } = navigator as Navigator & { audioSession?: { type: string } }
    if (audioSession) audioSession.type = 'ambient'
    if (!contexto) {
      contexto = new AudioContext()
      document.addEventListener('visibilitychange', retomar)
    }
    retomar()
  } catch {
    contexto = null
  }
}

/** O iPhone interrompe o som quando o app sai da frente, e não o devolve sozinho. */
function retomar(): void {
  if (document.visibilityState !== 'visible' || contexto?.state === 'running') return
  contexto?.resume().catch(() => {})
}

export function avisarFimDoDescanso(): void {
  navigator.vibrate?.([200, 100, 200])
  if (contexto?.state !== 'running') return
  const inicio = contexto.currentTime
  for (const atraso of [0, 0.22]) {
    const tom = contexto.createOscillator()
    const volume = contexto.createGain()
    tom.frequency.value = 880
    volume.gain.setValueAtTime(0.0001, inicio + atraso)
    volume.gain.exponentialRampToValueAtTime(0.4, inicio + atraso + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, inicio + atraso + 0.18)
    tom.connect(volume).connect(contexto.destination)
    tom.start(inicio + atraso)
    tom.stop(inicio + atraso + 0.2)
  }
}
