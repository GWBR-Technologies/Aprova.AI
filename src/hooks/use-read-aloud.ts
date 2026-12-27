import { useCallback, useState } from 'react';

// Motor de leitura em voz alta. A implementação real depende de uma biblioteca de síntese de voz
// (DESIGN.md §16, exige aprovação). Sem motor, o hook apenas controla o estado visual do botão.
export type ReadAloudEngine = {
  speak: (text: string, onDone: () => void) => void;
  stop: () => void;
};

export function useReadAloud(text: string, engine?: ReadAloudEngine) {
  const [speaking, setSpeaking] = useState(false);

  const toggle = useCallback(() => {
    if (speaking) {
      engine?.stop();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    engine?.speak(text, () => setSpeaking(false));
  }, [speaking, engine, text]);

  return { speaking, toggle, hasEngine: engine !== undefined };
}
