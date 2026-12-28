import { act, renderHook } from '@testing-library/react-native';
import * as Speech from 'expo-speech';

import { useReadAloud, type ReadAloudEngine } from './use-read-aloud';

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(async () => undefined) }));

function fakeEngine() {
  const ends: (() => void)[] = [];
  const engine: ReadAloudEngine = {
    speak: jest.fn((_text: string, onDone: () => void) => {
      ends.push(onDone);
    }),
    stop: jest.fn(),
  };
  return { engine, ends };
}

describe('useReadAloud', () => {
  beforeEach(() => jest.clearAllMocks());

  it('lê o texto em português com a voz do aparelho', async () => {
    const { result } = await renderHook(() => useReadAloud('Enunciado'));

    await act(() => result.current.toggle());

    expect(Speech.speak).toHaveBeenCalledWith('Enunciado', expect.objectContaining({ language: 'pt-BR' }));
    expect(result.current.speaking).toBe(true);
  });

  it('volta ao estado parado quando a leitura termina', async () => {
    const { engine, ends } = fakeEngine();
    const { result } = await renderHook(() => useReadAloud('Texto', engine));

    await act(() => result.current.toggle());
    await act(() => ends[0]());

    expect(result.current.speaking).toBe(false);
  });

  it('ignora o fim de uma leitura antiga depois de parar e começar outra', async () => {
    const { engine, ends } = fakeEngine();
    const { result } = await renderHook(() => useReadAloud('Texto', engine));

    await act(() => result.current.toggle());
    await act(() => result.current.toggle());
    await act(() => result.current.toggle());
    await act(() => ends[0]());

    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(result.current.speaking).toBe(true);
  });

  it('para a leitura ao sair da tela e não interrompe nada se não estava lendo', async () => {
    const { engine } = fakeEngine();
    const idle = await renderHook(() => useReadAloud('Texto', engine));
    await idle.unmount();
    expect(engine.stop).not.toHaveBeenCalled();

    const busy = await renderHook(() => useReadAloud('Texto', engine));
    await act(() => busy.result.current.toggle());
    await busy.unmount();
    expect(engine.stop).toHaveBeenCalledTimes(1);
  });
});
