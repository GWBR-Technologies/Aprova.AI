// Liga a página às regras de fluxo.js. A configuração vem do proxy (config.json), a partir de caddy.env.
import { enderecoDeLogin, excluirConta, lerRetorno, PROVEDORES } from './fluxo.js';

const CHAVE = 'aprova-exclusao';
const elemento = (id) => document.getElementById(id);

const MENSAGENS = {
  pedida: 'Sua conta está sendo excluída. Você não precisa fazer mais nada.',
  'sem-conta': 'Não há conta do Aprova.AI com este login. Se você usa o app, entre com a outra opção ou com outra conta.',
  'em-andamento': 'A exclusão desta conta já está em andamento. Você não precisa fazer mais nada.',
  expirado: 'O login expirou. Entre de novo.',
  'muitas-tentativas': 'Muitas tentativas. Aguarde um minuto e entre de novo.',
  indisponivel: 'Não foi possível concluir agora. Entre de novo em alguns minutos.',
  invalido: 'Não foi possível confirmar o login. Entre de novo.',
  cancelado: 'Login cancelado.',
  fechada: 'A exclusão pela web ainda não está disponível. No app, use Configurações e depois "Excluir minha conta".',
};

function avisar(chave) {
  const aviso = elemento('aviso');
  aviso.textContent = MENSAGENS[chave];
  aviso.hidden = false;
  aviso.focus();
}

function mostrarEntrada(mostrar) {
  elemento('entrar').hidden = !mostrar;
  elemento('confirmar').hidden = true;
}

// Sai do endereço antes de qualquer outra coisa, para o token não ficar no histórico.
const fragmento = location.hash;
if (fragmento) history.replaceState(null, '', location.pathname);
const salvo = JSON.parse(sessionStorage.getItem(CHAVE) ?? 'null');
let retorno = lerRetorno(fragmento, salvo);
if (retorno) sessionStorage.removeItem(CHAVE);

let config = {};
try {
  const resposta = await fetch('config.json', { cache: 'no-store' });
  if (resposta.ok) config = await resposta.json();
} catch {
  // Sem configuração, a página só informa e não oferece o login.
}

if (config.publisherName) {
  elemento('publicador').textContent = `Oferecido por ${config.publisherName}.`;
  elemento('publicador').hidden = false;
}
if (config.supportEmail) {
  const email = elemento('email');
  email.textContent = config.supportEmail;
  email.href = `mailto:${config.supportEmail}`;
  elemento('duvidas').hidden = false;
}

const clientes = { google: config.googleClientId, apple: config.appleClientId };
for (const provedor of Object.keys(PROVEDORES)) {
  const botao = elemento(provedor);
  botao.hidden = !clientes[provedor];
  botao.addEventListener('click', () => {
    const volta = { provedor, estado: crypto.randomUUID(), nonce: crypto.randomUUID() };
    sessionStorage.setItem(CHAVE, JSON.stringify(volta));
    location.assign(enderecoDeLogin(provedor, { clientId: clientes[provedor], retorno: location.origin + location.pathname, ...volta }));
  });
}

const aberta = Object.values(clientes).some(Boolean);
if (!aberta) avisar('fechada');
else if (retorno?.erro) {
  avisar(retorno.erro);
  mostrarEntrada(true);
} else if (retorno) {
  elemento('identificado').textContent = `Você entrou com ${PROVEDORES[retorno.provedor].nome}. Para excluir a conta, confirme abaixo.`;
  elemento('confirmar').hidden = false;
} else mostrarEntrada(true);

elemento('entendi').addEventListener('change', (evento) => {
  elemento('excluir').disabled = !evento.target.checked;
});

elemento('cancelar').addEventListener('click', () => {
  retorno = null;
  elemento('entendi').checked = false;
  elemento('excluir').disabled = true;
  mostrarEntrada(true);
});

elemento('excluir').addEventListener('click', async () => {
  if (!retorno) return;
  elemento('excluir').disabled = true;
  elemento('cancelar').disabled = true;
  const resultado = await excluirConta({
    api: '',
    provedor: retorno.provedor,
    idToken: retorno.idToken,
    buscar: fetch.bind(globalThis),
    novoId: () => crypto.randomUUID(),
    agora: () => new Date(),
  });
  retorno = null;
  elemento('confirmar').hidden = true;
  elemento('cancelar').disabled = false;
  elemento('entendi').checked = false;
  if (!['pedida', 'em-andamento'].includes(resultado)) mostrarEntrada(true);
  avisar(resultado);
});
