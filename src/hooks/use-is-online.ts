import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

// Última situação informada: uma tela aberta sem conexão já nasce sem o que precisa dela.
let lastKnown = true;

/** `true` até que o aparelho informe explicitamente que está sem conexão. */
export function useIsOnline(): boolean {
  const [online, setOnline] = useState(lastKnown);

  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        lastKnown = state.isConnected !== false && state.isInternetReachable !== false;
        setOnline(lastKnown);
      }),
    [],
  );

  return online;
}
