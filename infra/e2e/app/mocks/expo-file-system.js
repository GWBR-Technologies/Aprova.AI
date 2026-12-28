// Só o que o app usa de Directory, File e Paths, sobre uma pasta temporária.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aparelho-'));
const toPath = (part) => (typeof part === 'string' ? (part.startsWith('file://') ? fileURLToPath(part) : part) : part.path);

class Entry {
  constructor(...parts) {
    this.path = path.join(...parts.map(toPath));
  }
  get uri() {
    return pathToFileURL(this.path).href;
  }
  get exists() {
    return fs.existsSync(this.path);
  }
  delete() {
    fs.rmSync(this.path, { recursive: true });
  }
}

class Directory extends Entry {
  create({ intermediates = false, idempotent = false } = {}) {
    if (this.exists && !idempotent) throw new Error('a pasta já existe');
    fs.mkdirSync(this.path, { recursive: intermediates || idempotent });
  }
}

class File extends Entry {
  create({ overwrite = false } = {}) {
    fs.writeFileSync(this.path, '', { flag: overwrite ? 'w' : 'wx' });
  }
  write(content) {
    fs.writeFileSync(this.path, content);
  }
  async copy(destination) {
    fs.copyFileSync(this.path, destination.path);
  }
  async text() {
    return fs.readFileSync(this.path, 'utf8');
  }
}

module.exports = { Directory, File, Paths: { document: new Directory(root, 'document'), cache: new Directory(root, 'cache') } };
