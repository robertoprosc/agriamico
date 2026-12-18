import { useEffect, useState } from 'react'
import { Button } from './ui'

/** Legge ad alta voce un testo con la sintesi vocale del telefono (gratuita). */
export function ReadAloudButton({
  text,
  variant = 'outline',
  className
}: {
  text: string
  variant?: 'outline' | 'ghost' | 'cream'
  className?: string
}) {
  const [speaking, setSpeaking] = useState(false)
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window

  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel()
    }
  }, [supported])

  if (!supported) return null

  const toggle = () => {
    const synth = window.speechSynthesis
    if (speaking) {
      synth.cancel()
      setSpeaking(false)
      return
    }
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'it-IT'
    utterance.rate = 0.95
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    synth.speak(utterance)
    setSpeaking(true)
  }

  return (
    <Button
      size="sm"
      variant={variant}
      icon={speaking ? 'pause' : 'speaker'}
      className={className}
      onClick={toggle}
      aria-label={speaking ? 'Ferma lettura' : 'Leggimi ad alta voce'}
    >
      {speaking ? 'Ferma' : 'Leggimi'}
    </Button>
  )
}