// Regras da exclusão pela web, sem DOM, para serem testadas fora do navegador.
// Login por redirecionamento (OpenID Connect): nenhum script de terceiro entra na página. Só o id_token volta,
// no fragmento do endereço, que o navegador não envia a servidor nenhum.

export const PROVEDORES = {
  google: {
    nome: 'Google',
    autorizar: 'https://accounts.google.com/o/oauth2/v2/auth',
    // O Google exige openid acompanhado de email ou profile. Vai o mínimo: o e-mail, sem o nome.
    extras: { scope: 'openid email', prompt: 'select_account' },
  },
  apple: {
    nome: 'Apple',
    autorizar: 'https://appleid.apple.com/auth/authorize',
    // A Apple não aceita pedir só o id_token; o code que volta junto é ignorado.
    // Sem escopo, ela devolve no fragmento (com escopo, exigiria um POST no servidor).
    extras: { response_type: 'code id_token' },
  },
};

export function enderecoDeLogin(provedor, { clientId, retorno, estado, nonce }) {
  const url = new URL(PROVEDORES[provedor].autorizar);
  const parametros = {
    client_id: clientId,
    redirect_uri: retorno,
    response_type: 'id_token',
    response_mode: 'fragment',
    state: estado,
    nonce,
    ...PROVEDORES[provedor].extras,
  };
  for (const [chave, valor] of Object.entries(parametros)) url.searchParams.set(chave, valor);
  // Espaço como %20, a forma que os dois documentam. Um + literal já sai como %2B.
  return url.href.replace(/\+/g, '%20');
}

/** Só para conferir o nonce. A assinatura do token é conferida pela API, nunca aqui. */
function conteudoDoToken(token) {
  try {
    const parte = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(parte.padEnd(Math.ceil(parte.length / 4) * 4, '=')));
  } catch {
    return null;
  }
}

/**
 * Lê a volta do provedor. `salvo` é o que a página guardou antes de sair.
 * Devolve null quando não há volta nenhuma no endereço.
 */
export function lerRetorno(fragmento, salvo) {
  const campos = new URLSearchParams(fragmento.replace(/^#/, ''));
  const idToken = campos.get('id_token');
  const recusa = campos.get('error');
  if (!idToken && !recusa) return null;
  if (!salvo || campos.get('state') !== salvo.estado) return { erro: 'invalido' };
  if (recusa) return { erro: ['access_denied', 'user_cancelled_authorize'].includes(recusa) ? 'cancelado' : 'invalido' };
  if (conteudoDoToken(idToken)?.nonce !== salvo.nonce) return { erro: 'invalido' };
  return { provedor: salvo.provedor, idToken };
}

/**
 * Entra e pede a exclusão. Os tokens ficam só nesta função.
 * Resultados: pedida, sem-conta, em-andamento, expirado, muitas-tentativas ou indisponivel.
 */
export async function excluirConta({ api, provedor, idToken, buscar, novoId, agora }) {
  const enviar = (caminho, corpo, cabecalhos = {}) =>
    buscar(`${api}${caminho}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...cabecalhos },
      body: JSON.stringify(corpo),
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
  const falha = (status) => ({ 401: 'expirado', 409: 'em-andamento', 429: 'muitas-tentativas' })[status] ?? 'indisponivel';

  try {
    // createIfMissing: quem entra com uma conta que nunca usou o app não deve ganhar uma agora.
    const entrada = await enviar('/v1/auth/login', { provider: provedor, idToken, createIfMissing: false });
    if (entrada.status === 404) return 'sem-conta';
    if (!entrada.ok) return falha(entrada.status);
    const { accessToken } = await entrada.json();
    const pedido = await enviar(
      '/v1/commands/request-account-deletion',
      { commandId: novoId(), issuedAt: agora().toISOString(), payload: {} },
      { authorization: `Bearer ${accessToken}` },
    );
    return pedido.status === 202 ? 'pedida' : falha(pedido.status);
  } catch {
    return 'indisponivel';
  }
}
