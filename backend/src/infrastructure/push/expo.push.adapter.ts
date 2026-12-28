import { z } from 'zod';

import { PermanentPushError, type PushOutcome, type PushPort, TransientPushError } from '../../application/ports/push.port.ts';

import type { PushNotice } from '@contracts/events/push-notice.event.ts';

type Config = {
  timeoutMs: number;
  /** Só é exigido se a segurança reforçada de push estiver ligada no projeto do Expo. */
  accessToken?: string;
  /** Permite apontar para um servidor falso nos testes. */
  url?: string;
};

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const MAX_MESSAGES_PER_REQUEST = 100;

// Texto fixo do aviso, visível na tela bloqueada: nunca leva nota, trecho da redação ou dado pessoal.
// O canal `essay` é criado pelo app; sem channelId, o Android usa o canal padrão.
const copy: Record<PushNotice['type'], { title: string; body: string; channelId?: string }> = {
  EssayCorrected: { title: 'Redação corrigida', body: 'Abra o app para ver a correção.', channelId: 'essay' },
  EssayCorrectionFailed: { title: 'Não foi possível corrigir sua redação', body: 'Abra o app para tentar de novo.', channelId: 'essay' },
  MockExamProcessed: { title: 'Simulado processado', body: 'Abra o app para ver o resultado.' },
};

const responseSchema = z.object({
  data: z.array(
    z.object({
      status: z.enum(['ok', 'error']),
      details: z.object({ error: z.string().optional() }).nullish(),
    }),
  ),
});

type Ticket = z.infer<typeof responseSchema>['data'][number];

function outcomeOf(ticket: Ticket): PushOutcome {
  if (ticket.status === 'ok') return 'sent';
  if (ticket.details?.error === 'DeviceNotRegistered') return 'invalid-token';
  if (ticket.details?.error === 'MessageRateExceeded') return 'retry';
  return 'rejected';
}

/**
 * Adaptador do serviço de push do Expo, com o fetch nativo. As mensagens de erro carregam só o status:
 * o corpo da resposta do Expo cita o token do aparelho e nunca é repassado.
 */
export function expoPush(config: Config): PushPort {
  async function sendChunk(tokens: string[], notice: PushNotice): Promise<PushOutcome[]> {
    // collapseId e tag fazem um reenvio substituir o aviso anterior, em vez de aparecer duas vezes.
    const messages = tokens.map((to) => ({ to, ...copy[notice.type], data: notice, collapseId: notice.aggregateId, tag: notice.aggregateId }));
    let status: number;
    let body: unknown;
    try {
      const response = await fetch(config.url ?? EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(config.accessToken ? { authorization: `Bearer ${config.accessToken}` } : {}),
        },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
      status = response.status;
      body = await response.json().catch(() => null);
    } catch {
      throw new TransientPushError('Push: tempo limite ou falha de conexão');
    }
    if (status === 408 || status === 429 || status >= 500) throw new TransientPushError(`Push: status ${status}`);
    if (status >= 400) throw new PermanentPushError(`Push: requisição recusada com status ${status}`);

    const parsed = responseSchema.safeParse(body);
    if (!parsed.success || parsed.data.data.length !== tokens.length) throw new TransientPushError('Push: resposta fora do formato esperado');
    return parsed.data.data.map(outcomeOf);
  }

  return {
    async send(tokens, notice) {
      const outcomes: PushOutcome[] = [];
      for (let i = 0; i < tokens.length; i += MAX_MESSAGES_PER_REQUEST) {
        outcomes.push(...(await sendChunk(tokens.slice(i, i + MAX_MESSAGES_PER_REQUEST), notice)));
      }
      return outcomes;
    },
  };
}
