let audio: AudioContext | null = null

/** À appeler au toucher d'un bouton : le navigateur autorise alors le son. */
export function unlockSound() {
  audio ??= new AudioContext()
  void audio.resume()
}

/** Bip aigu : produit passé. Deux bips graves : erreur. */
export function beep(ok: boolean) {
  if (!audio) return
  for (const delay of ok ? [0] : [0, 0.22]) {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.type = 'square'
    tone.frequency.value = ok ? 1400 : 250
    volume.gain.value = 0.15
    tone.connect(volume).connect(audio.destination)
    tone.start(audio.currentTime + delay)
    tone.stop(audio.currentTime + delay + (ok ? 0.12 : 0.18))
  }
}
