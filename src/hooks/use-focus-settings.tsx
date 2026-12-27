import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

// Configurações do Pomodoro em memória: salvá-las depende do contrato de perfil (backend).
export type FocusSettings = {
  focoMin: number;
  pausaCurtaMin: number;
  pausaLongaMin: number;
  sessoes: number;
  som: boolean;
};

type Value = { settings: FocusSettings; update: (patch: Partial<FocusSettings>) => void };

const defaults: FocusSettings = { focoMin: 25, pausaCurtaMin: 5, pausaLongaMin: 15, sessoes: 4, som: true };

const FocusSettingsContext = createContext<Value | null>(null);

export function FocusSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(defaults);
  const value = useMemo<Value>(
    () => ({ settings, update: (patch) => setSettings((current) => ({ ...current, ...patch })) }),
    [settings],
  );
  return <FocusSettingsContext.Provider value={value}>{children}</FocusSettingsContext.Provider>;
}

export function useFocusSettings() {
  const value = useContext(FocusSettingsContext);
  if (!value) throw new Error('useFocusSettings deve ser usado dentro de FocusSettingsProvider');
  return value;
}
