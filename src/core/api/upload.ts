// Leitura e envio do arquivo da foto. Fica isolado porque o formato de `url` e `fields` segue a
// especificação de redação por foto, que ainda pode mudar, e porque o `fetch` do Expo não envia
// arquivo local em formulário: os dois passos usam o `XMLHttpRequest` do React Native.
import type { EssayUploadTicket } from '@contracts/uploads/essay-upload';

import { ApiRequestError } from './errors';
import { isSecureUrl } from './secure-url';

const UPLOAD_TIMEOUT_MS = 120_000;

/** Recusa do armazenamento (autorização vencida, por exemplo): a próxima tentativa pede outra. */
const unavailable = () => new ApiRequestError({ kind: 'http', status: 503 });

/** Tamanho em bytes de um arquivo do aparelho; `null` quando o sistema já o apagou. */
export function localFileSize(uri: string): Promise<number | null> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.responseType = 'blob';
    request.onload = () => {
      const blob = request.response as Blob | null;
      resolve(blob && blob.size > 0 ? blob.size : null);
    };
    request.onerror = () => resolve(null);
    request.open('GET', uri);
    request.send();
  });
}

/** Formulário do POST assinado: os campos da autorização e, por último, o arquivo. */
export function postUploadForm(ticket: EssayUploadTicket, file: { uri: string; name: string }): Promise<void> {
  if (!isSecureUrl(ticket.url)) return Promise.reject(unavailable());

  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
  // Forma do React Native para um arquivo local: o aparelho o lê do disco.
  form.append('file', { uri: file.uri, name: file.name, type: 'image/jpeg' } as unknown as Blob);

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : reject(unavailable()));
    request.onerror = () => reject(new ApiRequestError({ kind: 'network' }));
    request.ontimeout = () => reject(new ApiRequestError({ kind: 'timeout' }));
    request.open('POST', ticket.url);
    request.timeout = UPLOAD_TIMEOUT_MS;
    request.send(form);
  });
}
