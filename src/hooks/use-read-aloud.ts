import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';

export type ReadAloudEngine = {
  speak: (text: string, onDone: () => void) => void;
  stop: () => void;
};

// Voz do próprio aparelho. Uma leitura por vez: a nova interrompe a anterior, que avisa o seu botão.
const deviceVoice: ReadAloudEngine = {
  speak: (text, onDone) => {
    void Speech.stop();
    Speech.speak(text, { language: 'pt-BR', onDone, onStopped: onDone, onError: onDone });
  },
  stop: () => void Speech.stop(),
};

export function useReadAloud(text: string, engine: ReadAloudEngine = deviceVoice) {
  const [speaking, setSpeaking] = useState(false);
  // Número da leitura em curso: o aviso de fim de uma leitura antiga não pode desligar a nova.
  const reading = useRef(0);
  const active = useRef(false);

  const stop = useCallback(() => {
    if (!active.current) return;
    reading.current += 1;
    active.current = false;
    engine.stop();
    setSpeaking(false);
  }, [engine]);

  const toggle = useCallback(() => {
    if (active.current) {
      stop();
      return;
    }
    reading.current += 1;
    const id = reading.current;
    active.current = true;
    setSpeaking(true);
    engine.speak(text, () => {
      if (reading.current !== id) return;
      active.current = false;
      setSpeaking(false);
    });
  }, [engine, text, stop]);

  // Sair da tela ou trocar de texto interrompe a leitura.
  useEffect(() => stop, [stop, text]);

  return { speaking, toggle, stop };
}
