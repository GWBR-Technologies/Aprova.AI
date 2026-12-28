import { formatDuration } from './format-duration';

describe('formatDuration', () => {
  it.each([
    [0, '0min'],
    [59, '0min'],
    [2460, '41min'],
    [4500, '1h15'],
    [3600, '1h00'],
  ])('%i segundos é %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
});
