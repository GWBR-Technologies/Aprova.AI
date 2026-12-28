import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { Button } from '@/components/Button';
import { OfflineNotice } from '@/components/OfflineNotice';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useSessionState } from '@/core/api/use-session';
import { discardCommand } from '@/core/outbox/instance';
import { useOutboxOfResource } from '@/core/outbox/use-resource-row';
import { useIsOnline } from '@/hooks/use-is-online';

import { readEssayDraft } from '../commands/submit-essay.command';

import { useEssayScreenState } from '../queries/use-essay.query';
import { entitlementsQueryKey } from '../queries/query-keys';
import { useEssayAccess } from '../queries/use-essay-quota.query';
import { useEssayTheme } from '../queries/use-essay-themes.query';
import { EssayResultView } from './EssayResultView';
import { EssayStatusCard } from './EssayStatusCard';
import { PushPrompt } from './PushPrompt';

export type EssayStatusScreenProps = {
  essayId: string;
  onReview: (commandId: string) => void;
  /** `null` quando o tema do envio não é conhecido. */
  onRetake: (themeId: string | null) => void;
  onNewEssay: () => void;
  onClose: () => void;
};

export function EssayStatusScreen(props: EssayStatusScreenProps) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Status userId={session.userId} {...props} />;
}

function Status({ userId, essayId, onReview, onRetake, onNewEssay, onClose }: EssayStatusScreenProps & { userId: string }) {
  const state = useEssayScreenState(userId, essayId);
  const outbox = useOutboxOfResource(userId, essayId);
  const access = useEssayAccess(userId);
  const queryClient = useQueryClient();
  const online = useIsOnline();
  const theme = useEssayTheme(state.kind === 'completed' ? state.themeId : null);

  const quotaOrPlanRejection =
    state.kind === 'failed' && (state.reason === 'ESSAY_QUOTA_EXCEEDED' || state.reason === 'PREMIUM_REQUIRED');

  // Depois de uma rejeição de plano ou cota, a contagem local seria enganosa: revalida no servidor.
  useEffect(() => {
    if (quotaOrPlanRejection) void queryClient.invalidateQueries({ queryKey: entitlementsQueryKey });
  }, [quotaOrPlanRejection, queryClient]);

  const quota = access.data?.kind === 'premium' ? access.data.quota : null;

  // Sem conexão, só aparece o envio que ainda está no aparelho: andamento e resultado são do servidor.
  if (!online && (!outbox || outbox.state === 'received')) {
    return (
      <Screen header={<ScreenHeader title="Sua redação" onBack={onClose} />}>
        <OfflineNotice message="O andamento e o resultado desta redação aparecem com internet." />
      </Screen>
    );
  }

  if (state.kind === 'completed' && state.result) {
    return (
      <Screen
        gap={0}
        header={<ScreenHeader title="Resultado" onBack={onClose} />}
        footer={<Button label="Nova redação" variant="accent" onPress={onNewEssay} />}
      >
        <EssayResultView result={state.result} transcript={state.transcript} themeTitle={theme.data?.title ?? null} />
      </Screen>
    );
  }

  return (
    <Screen header={<ScreenHeader title="Sua redação" onBack={onClose} />}>
      <EssayStatusCard
        state={state}
        quota={quota}
        onReview={() => outbox && onReview(outbox.commandId)}
        onRetake={() => {
          const themeId = (state.kind === 'failed' ? state.themeId : null) ?? readEssayDraft(outbox?.body ?? null)?.themeId;
          onRetake(themeId ?? null);
        }}
        onDiscard={() => {
          const discarding = outbox ? discardCommand(outbox.commandId) : Promise.resolve();
          void discarding.then(onClose);
        }}
      />
      {state.kind === 'received' || state.kind === 'processing' ? <PushPrompt userId={userId} /> : null}
    </Screen>
  );
}
