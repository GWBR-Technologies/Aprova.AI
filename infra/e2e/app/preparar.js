// O XMLHttpRequest do React Native lê e envia arquivos locais; o do teste faz o mesmo com o Node.
const fs = require('node:fs');
const { fileURLToPath } = require('node:url');

const NativeFormData = globalThis.FormData;

class ReactNativeFormData {
  parts = [];
  append(name, value) {
    this.parts.push([name, value]);
  }
}

class ReactNativeRequest {
  open(method, url) {
    this.method = method;
    this.url = url;
  }

  send(form) {
    this.#run(form).then(
      () => this.onload?.(),
      () => this.onerror?.(),
    );
  }

  async #run(form) {
    if (this.url.startsWith('file://')) {
      this.status = 200;
      this.response = { size: fs.statSync(fileURLToPath(this.url)).size };
      return;
    }
    const body = new NativeFormData();
    for (const [name, value] of form.parts) {
      if (typeof value === 'string') body.append(name, value);
      else body.append(name, new Blob([fs.readFileSync(fileURLToPath(value.uri))], { type: value.type }), value.name);
    }
    const response = await fetch(this.url, { method: this.method, body });
    this.status = response.status;
    // Sem isso, uma recusa do armazenamento chegaria ao teste só como 503, sem o motivo.
    if (!response.ok) console.warn(`envio recusado pelo armazenamento: ${response.status} ${await response.text()}`);
  }
}

// Object.assign, e não atribuição direta: a checagem de tipos do app lê os .js e tomaria a atribuição por uma
// nova declaração de FormData.
Object.assign(globalThis, { FormData: ReactNativeFormData, XMLHttpRequest: ReactNativeRequest });
