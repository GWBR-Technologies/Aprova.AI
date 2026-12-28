#!/usr/bin/env bash
# App completo nesta máquina, sem conta externa. Ver infra/dev/README.md.
#
#   ./infra/dev/app.sh            sobe o servidor e abre o app no simulador
#   ./infra/dev/app.sh ajuda      mostra os outros comandos
#
# Aqui só se acha o Node 24; o resto está em app.mjs. Compatível com o bash 3.2 do macOS.
set -eu

pasta="$(cd "$(dirname "$0")" && pwd)"
versao() { "$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

for node in "$(command -v node || true)" /opt/homebrew/opt/node@24/bin/node /usr/local/opt/node@24/bin/node "$HOME"/.nvm/versions/node/v24*/bin/node; do
  [ -n "$node" ] && [ -x "$node" ] || continue
  if [ "$(versao "$node")" -ge 24 ]; then
    # Quem é chamado daqui (npm, npx, o build do Xcode) precisa achar o mesmo Node.
    PATH="$(dirname "$node"):$PATH"
    export PATH
    exec "$node" "$pasta/app.mjs" "$@"
  fi
done

echo "Falta o Node 24. Para instalar:"
if command -v brew >/dev/null 2>&1; then
  echo "  brew install node@24"
else
  echo "  1. Instale o Homebrew, seguindo https://brew.sh"
  echo "  2. brew install node@24"
fi
echo "Depois, rode este comando de novo."
exit 1
