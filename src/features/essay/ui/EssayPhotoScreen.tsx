import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Camera, FileText } from '@/components/icons';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { localFileSize } from '@/core/api/upload';
import { useSessionState } from '@/core/api/use-session';
import { essayConsentKey, grantEssayConsent, useEssayConsent, type EssayConsent } from '@/core/consent/essay-ai';
import { discardCommand, getOutboxRow } from '@/core/outbox/instance';
import { deletePhotos } from '@/core/storage/essay-photos';

import { readEssayDraft, submitEssay } from '../commands/submit-essay.command';
import type { EssayQuotaModel } from '../queries/essay.mapper';
import { useEssayTheme } from '../queries/use-essay-themes.query';
import { AccessGate, exhaustedMessage } from './AccessGate';
import { CONSENT_TEXT_VERSION, EssayConsentScreen } from './EssayConsentScreen';
import { PhotoCapture } from './PhotoCapture';

// Os padrões do servidor, que é quem manda; conferir aqui evita guardar um envio que seria recusado.
const MAX_PAGES = 4;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export type EssayPhotoScreenProps = {
  /** Tema escolhido; ausente quando o envio anterior, que já o traz, vai ser refeito. */
  themeId?: string;
  retryCommandId?: string;
  onSubmitted: (essayId: string) => void;
  onChooseTheme: () => void;
  onClose: () => void;
};

type Draft = { themeId: string | null; pages: string[] };

const header = (onBack: () => void) => <ScreenHeader title="Foto da redação" onBack={onBack} />;

export function EssayPhotoScreen(props: EssayPhotoScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return (
    <AccessGate userId={session.userId} header={header(props.onClose)}>
      {(quota) => <WithConsent userId={session.userId} quota={quota} {...props} />}
    </AccessGate>
  );
}

type InnerProps = EssayPhotoScreenProps & { userId: string; quota: EssayQuotaModel };

/** Nenhuma foto é tirada antes de o aluno saber para onde ela vai e autorizar. */
function WithConsent(props: InnerProps) {
  const { userId, onClose } = props;
  const consent = useEssayConsent(userId);
  const queryClient = useQueryClient();
  const [accepting, setAccepting] = useState(false);
  const [failed, setFailed] = useState(false);

  if (consent.isPending) {
    return (
      <Screen header={header(onClose)}>
        <ActivityIndicator accessibilityLabel="Verificando sua autorização" />
      </Screen>
    );
  }

  if (consent.isError) {
    return (
      <Screen header={header(onClose)}>
        <Banner tone="error" announce message="Não foi possível verificar sua autorização. Verifique a conexão e tente de novo.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void consent.refetch()} />
        </Banner>
      </Screen>
    );
  }

  const { granted, requiredVersion } = consent.data;
  if (granted) return <Photos {...props} />;

  if (requiredVersion !== CONSENT_TEXT_VERSION) {
    return (
      <Screen header={header(onClose)}>
        <Banner tone="warning" message="O termo de uso da inteligência artificial mudou. Atualize o app para continuar." />
      </Screen>
    );
  }

  async function accept() {
    setAccepting(true);
    setFailed(false);
    const delivery = await grantEssayConsent(userId, requiredVersion).catch(() => 'failed' as const);
    setAccepting(false);
    if (delivery === 'failed') setFailed(true);
    else queryClient.setQueryData<EssayConsent>(essayConsentKey(userId), { requiredVersion, granted: true, grantedAt: null });
  }

  return <EssayConsentScreen accepting={accepting} failed={failed} onAccept={() => void accept()} onDecline={onClose} />;
}

/** Com um envio a refazer, o tema e as fotos vêm do que ficou guardado no aparelho. */
function Photos(props: InnerProps) {
  const { retryCommandId, themeId = null } = props;
  const [draft, setDraft] = useState<Draft | null>(retryCommandId ? null : { themeId, pages: [] });

  useEffect(() => {
    if (!retryCommandId) return;
    let active = true;
    const restore = (saved: { themeId: string; photos: string[] } | null) => {
      if (active) setDraft(saved ? { themeId: saved.themeId, pages: saved.photos } : { themeId, pages: [] });
    };
    getOutboxRow(retryCommandId)
      .then((row) => restore(readEssayDraft(row?.body ?? null)))
      .catch(() => restore(null));
    return () => {
      active = false;
    };
  }, [retryCommandId, themeId]);

  if (!draft) {
    return (
      <Screen header={header(props.onClose)}>
        <ActivityIndicator accessibilityLabel="Recuperando as fotos" />
      </Screen>
    );
  }

  if (!draft.themeId) {
    return (
      <Screen header={header(props.onClose)}>
        <Banner tone="warning" message="Escolha o tema antes de fotografar a redação.">
          <Button label="Escolher o tema" onPress={props.onChooseTheme} />
        </Banner>
      </Screen>
    );
  }

  return <Review {...props} themeId={draft.themeId} initialPages={draft.pages} />;
}

// Índice da página que será substituída, ou `'new'` para acrescentar uma página.
type Capturing = number | 'new' | null;

function Review({
  userId,
  quota,
  themeId,
  initialPages,
  retryCommandId,
  onSubmitted,
  onClose,
}: InnerProps & { themeId: string; initialPages: string[] }) {
  const theme = useEssayTheme(themeId);
  const [pages, setPages] = useState(initialPages);
  const [capturing, setCapturing] = useState<Capturing>(null);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Fotos tiradas nesta visita. O envio guarda cópias, então ao sair da tela todas podem ser apagadas.
  const captured = useRef<string[]>([]);

  useEffect(() => {
    const taken = captured.current;
    return () => deletePhotos(taken);
  }, []);

  if (capturing !== null) {
    return (
      <PhotoCapture
        onCancel={() => setCapturing(null)}
        onCaptured={({ uri }) => {
          captured.current.push(uri);
          setProblem(null);
          setPages((current) =>
            capturing === 'new' ? [...current, uri] : current.map((page, i) => (i === capturing ? uri : page)),
          );
          setCapturing(null);
        }}
      />
    );
  }

  const exhausted = quota.remaining === 0;
  const blockedReason = exhausted
    ? exhaustedMessage(quota)
    : pages.length === 0
      ? 'Fotografe a folha para poder enviar.'
      : undefined;

  async function problemWithPages() {
    const sizes = await Promise.all(pages.map(localFileSize));
    for (const [index, size] of sizes.entries()) {
      if (size === null) return `A foto da página ${index + 1} não está mais no aparelho. Tire outra.`;
      if (size > MAX_PHOTO_BYTES) return `A foto da página ${index + 1} ficou grande demais para o envio. Tire outra.`;
    }
    return null;
  }

  async function handleSubmit() {
    setSubmitting(true);
    setProblem(null);
    try {
      const found = await problemWithPages();
      if (found) {
        setProblem(found);
        return;
      }
      const { essayId } = await submitEssay(userId, { themeId, photos: pages });
      if (retryCommandId) await discardCommand(retryCommandId);
      onSubmitted(essayId);
    } catch {
      setProblem('Não foi possível guardar a redação neste aparelho. Tente de novo.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen
      header={header(onClose)}
      footer={
        <Button
          label="Enviar para correção"
          variant="accent"
          loading={submitting}
          disabled={exhausted || pages.length === 0}
          disabledReason={blockedReason}
          onPress={() => void handleSubmit()}
        />
      }
    >
      {theme.data ? (
        <View style={styles.theme}>
          <AppText variant="caption" tone="muted">
            Tema
          </AppText>
          <AppText variant="bodyStrong">{theme.data.title}</AppText>
        </View>
      ) : null}
      <AppText tone="muted">
        Não escreva na folha o seu nome nem outro dado pessoal: a foto vai para um provedor de inteligência artificial.
      </AppText>
      {problem ? <Banner tone="error" announce message={problem} /> : null}

      {pages.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Nenhuma foto ainda"
          message="Fotografe a folha inteira, em pé, com boa luz e sem sombras, para a correção funcionar bem."
        >
          <Button label="Tirar foto da redação" icon={Camera} onPress={() => setCapturing('new')} />
        </EmptyState>
      ) : (
        <>
          {pages.map((uri, index) => (
            <View key={uri} style={styles.page}>
              <Image
                source={{ uri }}
                accessible
                accessibilityLabel={`Foto da página ${index + 1} de ${pages.length}`}
                style={styles.image}
                resizeMode="contain"
              />
              <AppText variant="caption" tone="muted">
                Página {index + 1} de {pages.length}
              </AppText>
              <View style={styles.row}>
                <View style={styles.cell}>
                  <Button
                    label="Tirar outra"
                    accessibilityLabel={`Tirar outra da página ${index + 1}`}
                    variant="outline"
                    onPress={() => setCapturing(index)}
                  />
                </View>
                <View style={styles.cell}>
                  <Button
                    label="Remover"
                    accessibilityLabel={`Remover a página ${index + 1}`}
                    variant="outline"
                    onPress={() => setPages((current) => current.filter((_, i) => i !== index))}
                  />
                </View>
              </View>
            </View>
          ))}
          {pages.length < MAX_PAGES ? (
            <Button label="Adicionar página" variant="outline" onPress={() => setCapturing('new')} />
          ) : (
            <AppText variant="caption" tone="muted">
              Cada redação aceita até {MAX_PAGES} páginas.
            </AppText>
          )}
        </>
      )}

      <AppText variant="caption" tone="muted">
        A correção é feita por IA e traz uma nota estimada. Não substitui a nota oficial da prova.
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  theme: { gap: Spacing.one },
  page: { gap: Spacing.two },
  image: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  row: { flexDirection: 'row', gap: Spacing.two },
  cell: { flex: 1 },
});
