import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

// A abertura nativa fica na tela até o app ter o que mostrar, sem um quadro em branco no meio.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export function useHideSplashWhen(ready: boolean): void {
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);
}
