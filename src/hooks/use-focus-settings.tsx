import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

// Configurações do Pomodoro em memória; quem as lê e salva no perfil é a rotina.
export type FocusSettings = {
  focoMin: number;
  pausaCurtaMin: number;
  pausaLongaMin: number;
  sessoes: number;
  som: boolean;
};

type Value = {
  settings: FocusSettings;
  update: (patch: Partial<FocusSettings>) => void;
  /** Aplica o que veio do perfil, uma vez, se o aluno ainda não mexeu nos tempos. */
  hydrate: (stored: FocusSettings) => void;
};

const defaults: FocusSettings = { focoMin: 25, pausaCurtaMin: 5, pausaLongaMin: 15, sessoes: 4, som: true };

const FocusSettingsContext = createContext<Value | null>(null);

export function FocusSettingsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ settings: defaults, settled: false });
  const update = useCallback(
    (patch: Partial<FocusSettings>) => setState((current) => ({ settings: { ...current.settings, ...patch }, settled: true })),
    [],
  );
  const hydrate = useCallback(
    (stored: FocusSettings) => setState((current) => (current.settled ? current : { settings: stored, settled: true })),
    [],
  );
  const value = useMemo<Value>(() => ({ settings: state.settings, update, hydrate }), [state.settings, update, hydrate]);
  return <FocusSettingsContext.Provider value={value}>{children}</FocusSettingsContext.Provider>;
}

export function useFocusSettings() {
  const value = useContext(FocusSettingsContext);
  if (!value) throw new Error('useFocusSettings deve ser usado dentro de FocusSettingsProvider');
  return value;
}
