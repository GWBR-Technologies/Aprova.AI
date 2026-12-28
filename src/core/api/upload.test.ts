import { localFileSize, postUploadForm } from './upload';

type Outcome = { status?: number; response?: unknown; fail?: 'error' | 'timeout' };

let outcome: Outcome = {};
const sent: { method: string; url: string; body: unknown }[] = [];
const appended: [string, unknown][] = [];

class FakeRequest {
  responseType = '';
  status = 0;
  response: unknown = null;
  timeout = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  private method = '';
  private url = '';

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  send(body?: unknown) {
    sent.push({ method: this.method, url: this.url, body });
    this.status = outcome.status ?? 204;
    this.response = outcome.response ?? null;
    if (outcome.fail === 'error') this.onerror?.();
    else if (outcome.fail === 'timeout') this.ontimeout?.();
    else this.onload?.();
  }
}

class FakeForm {
  append(name: string, value: unknown) {
    appended.push([name, value]);
  }
}

const original = { XMLHttpRequest: global.XMLHttpRequest, FormData: global.FormData };

beforeAll(() => {
  global.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
  global.FormData = FakeForm as unknown as typeof FormData;
});

afterAll(() => {
  Object.assign(global, original);
});

beforeEach(() => {
  outcome = {};
  sent.length = 0;
  appended.length = 0;
});

const ticket = { url: 'https://armazenamento.example/envio', fields: { key: 'k', policy: 'p' }, expiresAt: '' };
const file = { uri: 'file:///cache/a.jpg', name: 'pagina-1.jpg' };

describe('localFileSize', () => {
  it('devolve o tamanho do arquivo', async () => {
    outcome = { response: { size: 1234 } };
    await expect(localFileSize(file.uri)).resolves.toBe(1234);
    expect(sent[0]).toMatchObject({ method: 'GET', url: file.uri });
  });

  it.each<Outcome>([{ fail: 'error' }, { response: { size: 0 } }, {}])('devolve null sem arquivo (%o)', async (result) => {
    outcome = result;
    await expect(localFileSize(file.uri)).resolves.toBeNull();
  });
});

describe('postUploadForm', () => {
  it('manda os campos da autorização e, por último, o arquivo em JPEG', async () => {
    await postUploadForm(ticket, file);

    expect(appended).toEqual([
      ['key', 'k'],
      ['policy', 'p'],
      ['file', { uri: file.uri, name: file.name, type: 'image/jpeg' }],
    ]);
    expect(sent[0]).toMatchObject({ method: 'POST', url: ticket.url });
  });

  it.each<[Outcome, object]>([
    [{ status: 403 }, { status: 503, retryable: true }],
    [{ fail: 'error' }, { kind: 'network' }],
    [{ fail: 'timeout' }, { kind: 'timeout' }],
  ])('falha de forma que o outbox tente de novo (%o)', async (result, expected) => {
    outcome = result;
    await expect(postUploadForm(ticket, file)).rejects.toMatchObject(expected);
  });

  it('não envia para um endereço sem HTTPS', async () => {
    await expect(postUploadForm({ ...ticket, url: 'http://armazenamento.example' }, file)).rejects.toMatchObject({
      status: 503,
    });
    expect(sent).toHaveLength(0);
  });
});
