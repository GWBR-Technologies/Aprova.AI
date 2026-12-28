import { onlineManager } from '@tanstack/react-query';

import type { ContentChangesView } from '@contracts/queries/get-content-changes.query';

import { packQuestion, testLibrary } from './library.testing';
import { startContentSync, SYNC_INTERVAL_MS, syncContent } from './sync';

const mockApiGet = jest.fn<Promise<ContentChangesView>, [string]>();

jest.mock('../api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('./instance', () => ({}));

const page = (fields: Partial<ContentChangesView> = {}): ContentChangesView => ({
  schemaVersion: 1,
  reset: false,
  revision: 3,
  papers: [],
  questions: [],
  topics: [],
  removedPaperIds: [],
  removedQuestionIds: [],
  nextAfter: null,
  asOf: '',
  ...fields,
});

const settle = () => jest.advanceTimersByTimeAsync(10);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2030-11-01T12:00:00Z') });
  jest.clearAllMocks();
  mockApiGet.mockResolvedValue(page());
  onlineManager.setOnline(true);
});

afterEach(() => jest.useRealTimers());

describe('syncContent', () => {
  it('pede o que mudou desde a revisão local, página por página', async () => {
    const library = testLibrary();
    mockApiGet
      .mockResolvedValueOnce(page({ questions: [packQuestion('a', 1)], nextAfter: 'c=1' }))
      .mockResolvedValueOnce(page({ questions: [packQuestion('b', 2)] }));

    await expect(syncContent(library, mockApiGet)).resolves.toBe(true);

    expect(mockApiGet.mock.calls).toEqual([
      ['/v1/content/changes?since=1&schema=1'],
      ['/v1/content/changes?since=1&schema=1&after=c%3D1'],
    ]);
    await expect(library.revision()).resolves.toBe(3);
  });

  it('sem novidade, não avisa as telas', async () => {
    mockApiGet.mockResolvedValue(page({ revision: 1 }));

    await expect(syncContent(testLibrary(), mockApiGet)).resolves.toBe(false);
  });

  it('ignora um formato que o app não conhece', async () => {
    const library = testLibrary();
    mockApiGet.mockResolvedValue({ ...page(), schemaVersion: 2 as 1 });

    await expect(syncContent(library, mockApiGet)).resolves.toBe(false);
    await expect(library.revision()).resolves.toBe(1);
  });
});

describe('startContentSync', () => {
  it('baixa ao abrir e, na volta da conexão, só depois de uma hora', async () => {
    const onChange = jest.fn();
    const stop = startContentSync(onChange, testLibrary());
    await settle();
    expect(mockApiGet).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);

    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
    await settle();
    expect(mockApiGet).toHaveBeenCalledTimes(1);

    jest.setSystemTime(Date.now() + SYNC_INTERVAL_MS);
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
    await settle();
    expect(mockApiGet).toHaveBeenCalledTimes(2);

    stop();
  });

  it('sem conexão não pede nada, e uma falha é tentada na próxima volta', async () => {
    onlineManager.setOnline(false);
    const stop = startContentSync(jest.fn(), testLibrary());
    await settle();
    expect(mockApiGet).not.toHaveBeenCalled();

    mockApiGet.mockRejectedValueOnce(new Error('servidor'));
    onlineManager.setOnline(true);
    await settle();
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
    await settle();

    expect(mockApiGet).toHaveBeenCalledTimes(2);
    stop();
  });
});
