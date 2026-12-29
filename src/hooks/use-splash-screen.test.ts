import { renderHook } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';

import { useHideSplashWhen } from './use-splash-screen';

jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(async () => true), hide: jest.fn() }));

describe('tela de abertura', () => {
  it('fica até o app ter o que mostrar e some uma vez', async () => {
    const { rerender } = await renderHook(({ ready }: { ready: boolean }) => useHideSplashWhen(ready), {
      initialProps: { ready: false },
    });
    expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalledTimes(1);
    expect(SplashScreen.hide).not.toHaveBeenCalled();

    await rerender({ ready: true });
    await rerender({ ready: true });

    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  });
});
