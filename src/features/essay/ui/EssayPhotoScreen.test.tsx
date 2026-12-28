import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { EssayPhotoScreen, type EssayPhotoScreenProps } from './EssayPhotoScreen';

type Permission = { granted: boolean; canAskAgain: boolean } | null;

let mockPermission: Permission = { granted: true, canAskAgain: true };
const mockRequestPermission = jest.fn(async () => undefined);
const mockTakePicture = jest.fn();
const mockApiGet = jest.fn();
const mockSubmit = jest.fn();
const mockGrant = jest.fn();
const mockFileSize = jest.fn();
const mockGetRow = jest.fn();
const mockDiscard = jest.fn();
const mockDeletePhotos = jest.fn();

jest.mock('expo-camera', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const CameraView = React.forwardRef(
    (props: { onCameraReady?: () => void; accessibilityLabel?: string }, ref: React.Ref<unknown>) => {
      const { onCameraReady } = props;
      React.useImperativeHandle(ref, () => ({ takePictureAsync: (options: unknown) => mockTakePicture(options) }));
      React.useEffect(() => {
        onCameraReady?.();
      }, [onCameraReady]);
      return <View accessibilityLabel={props.accessibilityLabel} />;
    },
  );
  CameraView.displayName = 'CameraView';
  return { CameraView, useCameraPermissions: () => [mockPermission, mockRequestPermission] };
});
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => true }));
jest.mock('@/core/api/use-session', () => ({ useSessionState: () => ({ status: 'signedIn', userId: 'u1' }) }));
jest.mock('@/core/api/http', () => ({ apiGet: (path: string) => mockApiGet(path) }));
jest.mock('@/core/api/upload', () => ({ localFileSize: (uri: string) => mockFileSize(uri) }));
jest.mock('@/core/outbox/commands', () => ({
  pendingPayloads: async () => [],
  deliverCommand: (...args: unknown[]) => mockGrant(...args),
}));
jest.mock('@/core/outbox/instance', () => ({
  getOutboxRow: (id: string) => mockGetRow(id),
  discardCommand: async (id: string) => mockDiscard(id),
}));
jest.mock('../commands/submit-essay.command', () => ({
  ...jest.requireActual('../commands/submit-essay.command'),
  submitEssay: (...args: unknown[]) => mockSubmit(...args),
}));
jest.mock('@/core/outbox/essay-submission', () => ({}));
jest.mock('@/core/storage/essay-photos', () => ({ deletePhotos: (uris: string[]) => mockDeletePhotos([...uris]) }));

let pictureCount = 0;
let used = 0;
let consent = { granted: true, requiredVersion: 'provisorio-1' };

beforeEach(() => {
  mockPermission = { granted: true, canAskAgain: true };
  pictureCount = 0;
  used = 0;
  consent = { granted: true, requiredVersion: 'provisorio-1' };
  jest.clearAllMocks();
  mockTakePicture.mockImplementation(async () => ({
    uri: `file:///cache/foto-${++pictureCount}.jpg`,
    width: 3000,
    height: 4000,
  }));
  mockSubmit.mockResolvedValue({ commandId: 'c1', essayId: 'e1' });
  mockGrant.mockResolvedValue('received');
  mockFileSize.mockResolvedValue(500_000);
  mockApiGet.mockImplementation(async (path: string) => {
    if (path === '/v1/me/entitlements') {
      return { plan: 'PREMIUM', essayQuota: { limit: 5, used, resetsAt: '2026-11-01T03:00:00Z' }, subscription: null, asOf: '' };
    }
    if (path === '/v1/me/consents') return { consents: [{ purpose: 'essay_ai', recorded: null, ...consent }], asOf: '' };
    return { themeId: 't1', title: 'Tema da prova', instructions: [], supportTexts: [] };
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function open(props: Partial<EssayPhotoScreenProps> = {}) {
  const callbacks = { onSubmitted: jest.fn(), onChooseTheme: jest.fn(), onClose: jest.fn() };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <EssayPhotoScreen themeId="t1" {...callbacks} {...props} />
    </QueryClientProvider>,
  );
  // Plano, aceite e o que depende deles chegam em sequência.
  for (let i = 0; i < 3; i++) await settle();
  return callbacks;
}

// O TanStack Query avisa as mudanças por temporizador.
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

async function takePhoto(openLabel: string) {
  await fireEvent.press(screen.getByRole('button', { name: openLabel }));
  const shutter = await screen.findByRole('button', { name: 'Capturar foto' });
  await waitFor(() => expect(shutter).toBeEnabled());
  await fireEvent.press(shutter);
}

const send = () => screen.getByRole('button', { name: 'Enviar para correção' });

describe('EssayPhotoScreen', () => {
  it('começa vazio, com o tema, a orientação e o envio desabilitado com o motivo', async () => {
    await open();

    expect(await screen.findByText('Tema da prova')).toBeOnTheScreen();
    expect(screen.getByText('Nenhuma foto ainda')).toBeOnTheScreen();
    expect(screen.getByText(/Não escreva na folha o seu nome nem outro dado pessoal/)).toBeOnTheScreen();
    expect(send()).toBeDisabled();
    expect(screen.getByText('Fotografe a folha para poder enviar.')).toBeOnTheScreen();
  });

  it('envia as páginas na ordem com o tema e abre a situação da redação', async () => {
    const { onSubmitted } = await open();
    await takePhoto('Tirar foto da redação');
    await takePhoto('Adicionar página');

    await fireEvent.press(send());
    await settle();

    expect(mockSubmit).toHaveBeenCalledWith('u1', {
      themeId: 't1',
      photos: ['file:///cache/foto-1.jpg', 'file:///cache/foto-2.jpg'],
    });
    expect(onSubmitted).toHaveBeenCalledWith('e1');
  });

  it.each([
    [null, 'A foto da página 1 não está mais no aparelho. Tire outra.'],
    [9 * 1024 * 1024, 'A foto da página 1 ficou grande demais para o envio. Tire outra.'],
  ])('não guarda um envio com foto que não pode subir (%s)', async (size, message) => {
    mockFileSize.mockResolvedValue(size);
    await open();
    await takePhoto('Tirar foto da redação');

    await fireEvent.press(send());
    await settle();

    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('avisa quando não consegue guardar o envio no aparelho', async () => {
    mockSubmit.mockRejectedValue(new Error('disco cheio'));
    const { onSubmitted } = await open();
    await takePhoto('Tirar foto da redação');

    await fireEvent.press(send());
    await settle();

    expect(screen.getByText('Não foi possível guardar a redação neste aparelho. Tente de novo.')).toBeOnTheScreen();
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it('com a cota esgotada não envia e diz quando renova', async () => {
    used = 5;
    await open();

    expect(send()).toBeDisabled();
    expect(screen.getByText('Você usou as 5 correções deste mês. Renova em 01/11.')).toBeOnTheScreen();
  });

  it('para até quatro páginas', async () => {
    await open();
    await takePhoto('Tirar foto da redação');
    await takePhoto('Adicionar página');
    await takePhoto('Adicionar página');
    await takePhoto('Adicionar página');

    expect(screen.queryByRole('button', { name: 'Adicionar página' })).not.toBeOnTheScreen();
    expect(screen.getByText('Cada redação aceita até 4 páginas.')).toBeOnTheScreen();
  });

  it('antes da primeira foto, explica o uso de IA e só libera a câmera com o aceite', async () => {
    consent = { granted: false, requiredVersion: 'provisorio-1' };
    await open();

    expect(await screen.findByText('Correção com inteligência artificial')).toBeOnTheScreen();
    expect(screen.getByText(/Texto provisório/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Tirar foto da redação' })).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Autorizar e continuar' }));
    await settle();

    expect(mockGrant).toHaveBeenCalledWith('u1', 'record-consent', {
      purpose: 'essay_ai',
      version: 'provisorio-1',
      granted: true,
    });
    expect(await screen.findByRole('button', { name: 'Tirar foto da redação' })).toBeOnTheScreen();
  });

  it('quem não autoriza volta sem tirar foto nem gravar aceite', async () => {
    consent = { granted: false, requiredVersion: 'provisorio-1' };
    const { onClose } = await open();

    await fireEvent.press(await screen.findByRole('button', { name: 'Agora não' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockGrant).not.toHaveBeenCalled();
    expect(mockTakePicture).not.toHaveBeenCalled();
  });

  it('não aceita em nome do aluno uma versão do texto que o app não mostra', async () => {
    consent = { granted: false, requiredVersion: '2' };
    await open();

    expect(await screen.findByText(/Atualize o app para continuar/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Autorizar e continuar' })).not.toBeOnTheScreen();
  });

  it('recusa no registro do aceite mantém a tela com o aviso', async () => {
    consent = { granted: false, requiredVersion: 'provisorio-1' };
    mockGrant.mockResolvedValue('failed');
    await open();

    await fireEvent.press(await screen.findByRole('button', { name: 'Autorizar e continuar' }));
    await settle();

    expect(screen.getByText('Não foi possível registrar sua autorização. Tente de novo.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Tirar foto da redação' })).not.toBeOnTheScreen();
  });

  it('refaz um envio com o tema e as fotos guardados e descarta o antigo', async () => {
    mockGetRow.mockResolvedValue({
      body: JSON.stringify({ payload: { themeId: 't9', photos: ['file:///cache/antiga.jpg'] } }),
    });
    await open({ themeId: undefined, retryCommandId: 'velho' });
    expect(await screen.findByText('Página 1 de 1')).toBeOnTheScreen();

    await fireEvent.press(send());
    await settle();

    expect(mockSubmit).toHaveBeenCalledWith('u1', { themeId: 't9', photos: ['file:///cache/antiga.jpg'] });
    expect(mockDiscard).toHaveBeenCalledWith('velho');
  });

  it('ao sair, apaga as fotos tiradas na visita, também as substituídas e removidas', async () => {
    await open();
    await takePhoto('Tirar foto da redação');
    await takePhoto('Tirar outra da página 1');
    await takePhoto('Adicionar página');
    await fireEvent.press(screen.getByRole('button', { name: 'Remover a página 2' }));
    expect(mockDeletePhotos).not.toHaveBeenCalled();

    await screen.unmount();

    expect(mockDeletePhotos).toHaveBeenCalledWith(['file:///cache/foto-1.jpg', 'file:///cache/foto-2.jpg', 'file:///cache/foto-3.jpg']);
  });

  it('ao sair de um envio refeito, não apaga as fotos que ele já guardava', async () => {
    mockGetRow.mockResolvedValue({
      body: JSON.stringify({ payload: { themeId: 't9', photos: ['file:///documentos/antiga.jpg'] } }),
    });
    await open({ themeId: undefined, retryCommandId: 'velho' });
    expect(await screen.findByText('Página 1 de 1')).toBeOnTheScreen();

    await screen.unmount();

    expect(mockDeletePhotos).toHaveBeenCalledWith([]);
  });

  it('sem tema, manda escolher um antes de fotografar', async () => {
    const { onChooseTheme } = await open({ themeId: undefined });

    await fireEvent.press(await screen.findByRole('button', { name: 'Escolher o tema' }));
    expect(onChooseTheme).toHaveBeenCalledTimes(1);
  });

  it('pede a permissão da câmera quando o sistema ainda pergunta', async () => {
    mockPermission = { granted: false, canAskAgain: true };
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Tirar foto da redação' }));

    await fireEvent.press(await screen.findByRole('button', { name: 'Permitir câmera' }));
    expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  });

  it('leva aos ajustes quando a permissão foi negada de vez', async () => {
    mockPermission = { granted: false, canAskAgain: false };
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Tirar foto da redação' }));

    expect(await screen.findByText(/desativado/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir ajustes' }));
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  it('adiciona, substitui e remove páginas', async () => {
    await open();
    await takePhoto('Tirar foto da redação');
    await takePhoto('Adicionar página');
    expect(await screen.findByText('Página 2 de 2')).toBeOnTheScreen();

    await takePhoto('Tirar outra da página 1');
    expect(await screen.findByText('Página 2 de 2')).toBeOnTheScreen();
    expect(mockTakePicture).toHaveBeenCalledTimes(3);
    expect(mockTakePicture).toHaveBeenCalledWith({ quality: 0.9 });

    await fireEvent.press(screen.getByRole('button', { name: 'Remover a página 1' }));
    expect(await screen.findByText('Página 1 de 1')).toBeOnTheScreen();
    expect(screen.queryByText('Página 2 de 2')).not.toBeOnTheScreen();
  });

  it('cancelar a captura volta à revisão sem criar página', async () => {
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Tirar foto da redação' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Cancelar' }));

    expect(await screen.findByText('Nenhuma foto ainda')).toBeOnTheScreen();
  });

  it('mostra erro com nova tentativa quando a captura falha', async () => {
    mockTakePicture.mockRejectedValueOnce(new Error('falha nativa'));
    await open();
    await takePhoto('Tirar foto da redação');

    expect(await screen.findByText('Não foi possível tirar a foto. Tente de novo.')).toBeOnTheScreen();
    expect(screen.queryByText(/falha nativa/)).not.toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Capturar foto' }));
    expect(await screen.findByText('Página 1 de 1')).toBeOnTheScreen();
  });

  it('o botão Voltar fecha a tela', async () => {
    const { onClose } = await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
