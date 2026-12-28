import { act, renderHook } from '@testing-library/react-native';

import { formatClock, useCountdown, useStopwatch } from './use-countdown';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

const advance = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

describe('useStopwatch', () => {
  it('conta, pausa mantendo o valor e zera', async () => {
    const { result } = await renderHook(() => useStopwatch());

    await act(async () => result.current.toggle());
    await advance(3000);
    expect(result.current.elapsed).toBe(3);

    await act(async () => result.current.toggle());
    await advance(10_000);
    expect(result.current.elapsed).toBe(3);

    await act(async () => result.current.reset());
    expect(result.current.elapsed).toBe(0);
    expect(result.current.running).toBe(false);
  });

  it('recupera o tempo em que os timers ficaram parados (app em segundo plano)', async () => {
    const { result } = await renderHook(() => useStopwatch());
    await act(async () => result.current.toggle());

    // O relógio anda 10 minutos sem nenhum tick, como acontece em segundo plano.
    jest.setSystemTime(Date.now() + 10 * 60_000);
    await advance(250);

    expect(result.current.elapsed).toBe(600);
  });
});

describe('useCountdown', () => {
  it('chama onFinish uma vez quando chega a zero', async () => {
    const onFinish = jest.fn();
    const { result } = await renderHook(() => useCountdown(2, onFinish));

    await act(async () => result.current.toggle());
    await advance(5000);

    expect(result.current.remaining).toBe(0);
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('restart volta ao total e continua correndo', async () => {
    const { result } = await renderHook(() => useCountdown(60, () => undefined));
    await act(async () => result.current.toggle());
    await advance(5000);

    await act(async () => result.current.restart());
    expect(result.current.remaining).toBe(60);

    await advance(2000);
    expect(result.current.remaining).toBe(58);
  });
});

describe('formatClock', () => {
  it.each([
    [0, '00:00'],
    [65, '01:05'],
    [4 * 3600 + 32 * 60 + 18, '04:32:18'],
  ])('%i segundos', (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });
});
