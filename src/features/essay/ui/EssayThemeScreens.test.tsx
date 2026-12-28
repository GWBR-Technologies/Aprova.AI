import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Linking } from 'react-native';

import { EssayThemeListScreen } from './EssayThemeListScreen';
import { EssayThemeScreen } from './EssayThemeScreen';

const mockApiGet = jest.fn();

jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }));
let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
// Sem o arquivo da imagem, a tela mostra a descrição publicada.
jest.mock('@/core/content/assets', () => ({ useContentAssets: () => ({ abc: null }) }));

const theme = {
  themeId: 't1',
  exam: 'enem',
  year: 2022,
  application: 'regular',
  position: 1,
  title: 'Título do tema de teste',
  genre: 'dissertativo-argumentativo',
};
const proposal = {
  ...theme,
  instructions: [{ kind: 'text', text: 'Instrução de teste.' }],
  supportTexts: [{ kind: 'image', assetId: 'abc', description: 'gráfico de teste' }],
  supportTextsOmitted: true,
  sourceUrl: 'https://provas.example/2022.pdf',
  credit: 'Crédito de teste',
  version: 1,
  asOf: '',
};
const premium = { plan: 'PREMIUM', essayQuota: { limit: 5, used: 1, resetsAt: '2026-11-01T03:00:00Z' }, subscription: null, asOf: '' };

let themes: unknown[] = [theme];
let entitlements: unknown = premium;

beforeEach(() => {
  mockOnline = true;
  themes = [theme];
  entitlements = premium;
  mockApiGet.mockReset();
  mockApiGet.mockImplementation(async (path: string) => {
    if (path === '/v1/me/entitlements') return entitlements;
    if (path === '/v1/essay-themes?exam=enem') return { items: themes, asOf: '' };
    if (path === '/v1/essay-themes/t1') return proposal;
    throw new Error(`caminho inesperado ${path}`);
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function open(element: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  // O TanStack Query avisa as mudanças por temporizador; a cota e depois os temas.
  for (let i = 0; i < 2; i++) await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

describe('EssayThemeListScreen', () => {
  it('mostra a cota e os temas do Enem e abre o escolhido', async () => {
    const onSelect = jest.fn();
    await open(<EssayThemeListScreen onSelect={onSelect} />);

    expect(screen.getByText('Restam 4 de 5 correções neste mês. Renova em 01/11.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Título do tema de teste. Enem 2022 · regular' }));
    expect(onSelect).toHaveBeenCalledWith('t1');
  });

  it('diz quando não há tema publicado', async () => {
    themes = [];
    await open(<EssayThemeListScreen onSelect={jest.fn()} />);
    expect(screen.getByText('Nenhum tema publicado')).toBeOnTheScreen();
  });

  it('sem Premium não lista temas para envio', async () => {
    entitlements = { plan: 'FREE', essayQuota: null, subscription: null, asOf: '' };
    await open(<EssayThemeListScreen onSelect={jest.fn()} />);

    expect(screen.getByText(/recurso Premium/)).toBeOnTheScreen();
    expect(mockApiGet).not.toHaveBeenCalledWith('/v1/essay-themes?exam=enem');
  });
});

describe('sem conexão', () => {
  it('não lista temas nem consulta o plano', async () => {
    mockOnline = false;
    await open(<EssayThemeListScreen onSelect={jest.fn()} />);

    expect(screen.getByText('Os temas e o envio de uma redação nova precisam de internet.')).toBeOnTheScreen();
    expect(screen.queryByText(/correções neste mês/)).not.toBeOnTheScreen();
    expect(mockApiGet).not.toHaveBeenCalled();
  });

  it('não mostra a proposta nem o botão de fotografar', async () => {
    mockOnline = false;
    await open(<EssayThemeScreen themeId="t1" onPhotograph={jest.fn()} />);

    expect(screen.getByText('A proposta de redação precisa de internet.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Fotografar a redação' })).not.toBeOnTheScreen();
  });
});

describe('EssayThemeScreen', () => {
  it('mostra a proposta, a descrição das imagens, o crédito e o caminho para a prova oficial', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const onPhotograph = jest.fn();
    await open(<EssayThemeScreen themeId="t1" onPhotograph={onPhotograph} />);

    expect(screen.getByText('Instrução de teste.')).toBeOnTheScreen();
    expect(screen.getByText('Imagem indisponível. Descrição: gráfico de teste')).toBeOnTheScreen();
    expect(screen.getByText('Crédito de teste')).toBeOnTheScreen();
    expect(screen.getByText(/não podem ser exibidos aqui/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Abrir a prova oficial' }));
    expect(openURL).toHaveBeenCalledWith('https://provas.example/2022.pdf');
    await fireEvent.press(screen.getByRole('button', { name: 'Licença CC BY-ND 3.0' }));
    expect(openURL).toHaveBeenLastCalledWith(expect.stringContaining('creativecommons.org/licenses/by-nd/3.0'));

    await fireEvent.press(screen.getByRole('button', { name: 'Fotografar a redação' }));
    expect(onPhotograph).toHaveBeenCalledTimes(1);
  });
});
