import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { FontAssets } from '@/constants/fonts';
import { DEV_ONLY_ROUTES, SIGNED_IN_ROUTES, SIGNED_OUT_ROUTES } from '@/constants/routes';
import { Colors } from '@/constants/theme';
import { watchAppleAccess } from '@/core/account/apple-access';
import { wipeDeviceData } from '@/core/account/device-data';
import { session } from '@/core/api/http';
import { connectQueryLifecycle, queryClient } from '@/core/api/query-client';
import { useSessionState } from '@/core/api/use-session';
import { connectStore } from '@/core/billing/store';
import { isStoreConfigured } from '@/core/billing/store-config';
import { routeForNotice } from '@/core/events/push-notice';
import { subscribePushNotices } from '@/core/events/push-listeners';
import { registerDevice } from '@/core/events/push-registration';
import { startOutboxTriggers } from '@/core/outbox/triggers';
import { contentQueryKey } from '@/core/content/library';
import { startContentSync } from '@/core/content/sync';
import { cancelLocalNotifications } from '@/core/reminders/notifications';
import { FirstAccess } from '@/features/account/events/FirstAccess';
import { handleEssayNotice } from '@/features/essay/events/essay-events';
import { ReminderSync } from '@/features/routine/events/ReminderSync';
import { FocusSettingsProvider } from '@/hooks/use-focus-settings';
import { useHideSplashWhen } from '@/hooks/use-splash-screen';

export default function RootLayout() {
  const state = useSessionState();
  const userId = state.status === 'signedIn' ? state.userId : null;
  const signedOut = state.status === 'signedOut';
  const router = useRouter();
  const [fontsLoaded, fontError] = useFonts(FontAssets);
  const ready = state.status !== 'loading' && Boolean(fontsLoaded || fontError);
  useHideSplashWhen(ready);

  useEffect(() => {
    session.onAccountDeleted(wipeDeviceData);
    void session.restore();
    return connectQueryLifecycle();
  }, []);

  useEffect(() => {
    if (!userId) {
      // Nada do usuário anterior pode aparecer para o próximo.
      queryClient.clear();
      return;
    }
    const stopOutbox = startOutboxTriggers(userId);
    const stopAppleWatch = watchAppleAccess();
    // Quem já permitiu os avisos renova o token a cada entrada; a falha não atrapalha o app.
    registerDevice(userId, { ask: false }).catch(() => undefined);
    const stopPush = subscribePushNotices({
      onReceived: (notice) => handleEssayNotice(notice, queryClient),
      onOpened: (notice) => {
        handleEssayNotice(notice, queryClient);
        const route = routeForNotice(notice);
        if (route) router.push(route);
      },
    });
    return () => {
      stopOutbox();
      stopAppleWatch();
      stopPush();
    };
  }, [userId, router]);

  // Correções e retiradas do acervo: ao entrar e a cada volta da conexão.
  useEffect(() => {
    if (!userId) return;
    return startContentSync(() => void queryClient.invalidateQueries({ queryKey: contentQueryKey }));
  }, [userId]);

  // Ligada desde a entrada, a loja conclui uma compra que o fechamento do app tenha deixado pelo caminho.
  useEffect(() => {
    if (userId && isStoreConfigured()) connectStore(userId).catch(() => undefined);
  }, [userId]);

  // Só na saída confirmada: enquanto a sessão carrega, os lembretes agendados continuam valendo.
  useEffect(() => {
    if (signedOut) cancelLocalNotifications().catch(() => undefined);
  }, [signedOut]);

  // A sessão é restaurada do SecureStore sem rede e as fontes vêm do próprio app; até lá não há o
  // que mostrar. Se uma fonte falhar, o app abre com a do sistema em vez de travar.
  if (!ready) return null;

  return (
    <QueryClientProvider client={queryClient}>
      {userId ? <ReminderSync userId={userId} /> : null}
      {userId ? <FirstAccess userId={userId} /> : null}
      {/* A chave por usuário descarta os ajustes em memória quando a conta muda. */}
      <FocusSettingsProvider key={userId ?? 'signed-out'}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.surface } }}>
          <Stack.Protected guard={state.status === 'signedOut'}>
            {SIGNED_OUT_ROUTES.map((name) => (
              <Stack.Screen key={name} name={name} />
            ))}
          </Stack.Protected>
          <Stack.Protected guard={state.status === 'signedIn'}>
            {SIGNED_IN_ROUTES.map((name) => (
              <Stack.Screen key={name} name={name} />
            ))}
            <Stack.Protected guard={__DEV__}>
              {DEV_ONLY_ROUTES.map((name) => (
                <Stack.Screen key={name} name={name} />
              ))}
            </Stack.Protected>
          </Stack.Protected>
        </Stack>
      </FocusSettingsProvider>
    </QueryClientProvider>
  );
}
