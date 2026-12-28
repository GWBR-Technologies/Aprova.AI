import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Stepper } from '@/components/Stepper';
import { Toggle } from '@/components/Toggle';
import { Settings } from '@/components/icons';
import { Colors, Radius } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { saveStudyProfile } from '@/core/study/profile';
import { useFocusSettings, type FocusSettings } from '@/hooks/use-focus-settings';
import { useLargeText } from '@/hooks/use-large-text';

import { useStoredPomodoro } from './use-stored-pomodoro';

type Campo = { chave: keyof Pick<FocusSettings, 'focoMin' | 'pausaCurtaMin' | 'pausaLongaMin' | 'sessoes'>; titulo: string; ajuda: string; min: number; max: number; sufixo: string };

const campos: readonly Campo[] = [
  { chave: 'focoMin', titulo: 'Foco', ajuda: 'Tempo de estudo concentrado', min: 5, max: 60, sufixo: ' min' },
  { chave: 'pausaCurtaMin', titulo: 'Pausa curta', ajuda: 'Entre uma sessão de foco e outra', min: 1, max: 30, sufixo: ' min' },
  { chave: 'pausaLongaMin', titulo: 'Pausa longa', ajuda: 'Depois de completar o ciclo', min: 5, max: 45, sufixo: ' min' },
  { chave: 'sessoes', titulo: 'Sessões até pausa longa', ajuda: 'Quantos blocos de foco antes de descansar mais', min: 2, max: 8, sufixo: '' },
];

export function PomodoroConfigScreen({ preview = false }: { preview?: boolean }) {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Config userId={session.userId} preview={preview} />;
}

function Config({ userId, preview }: { userId: string; preview: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { settings, update } = useFocusSettings();
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const large = useLargeText();
  useStoredPomodoro(userId);

  const salvar = async () => {
    setSalvando(true);
    setFalhou(false);
    try {
      const delivery = await saveStudyProfile(queryClient, userId, {
        pomodoro: {
          focusMinutes: settings.focoMin,
          shortBreakMinutes: settings.pausaCurtaMin,
          longBreakMinutes: settings.pausaLongaMin,
          sessionsUntilLongBreak: settings.sessoes,
          soundEnabled: settings.som,
        },
      });
      if (delivery !== 'failed') return router.back();
    } catch {
      // Sem conseguir gravar no aparelho, o aluno tenta de novo.
    }
    setSalvando(false);
    setFalhou(true);
  };

  return (
    <Screen
      gap={0}
      header={<ScreenHeader title="Configurar Pomodoro" icon={Settings} />}
      footer={<Button label="Salvar" variant="accent" loading={salvando} onPress={() => void salvar()} />}>
      <AppText tone="muted" style={styles.lead}>
        Ajuste as durações de cada fase e quantas sessões de foco acontecem antes da pausa longa.
      </AppText>

      <View style={styles.box}>
        {campos.map((campo) => (
          <View
            key={campo.chave}
            style={[styles.row, large && styles.stacked, (preview || campo.chave !== 'sessoes') && styles.divider]}>
            <View style={large ? undefined : styles.flex}>
              <AppText variant="bodyStrong">{campo.titulo}</AppText>
              <AppText variant="tiny" tone="muted">
                {campo.ajuda}
              </AppText>
            </View>
            <Stepper
              label={campo.titulo}
              value={`${settings[campo.chave]}${campo.sufixo}`}
              onDecrement={() => update({ [campo.chave]: Math.max(campo.min, settings[campo.chave] - 1) })}
              onIncrement={() => update({ [campo.chave]: Math.min(campo.max, settings[campo.chave] + 1) })}
            />
          </View>
        ))}
        {/* O som ainda não existe: o ajuste só aparece na prévia. */}
        {preview ? (
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="bodyStrong">Som ao trocar de fase</AppText>
            <AppText variant="tiny" tone="muted">
              Toca um sinal curto quando o foco ou a pausa terminam
            </AppText>
          </View>
          <Toggle label="Som ao trocar de fase" value={settings.som} onValueChange={(som) => update({ som })} />
          </View>
        ) : null}
      </View>
      {falhou ? (
        <View style={styles.note}>
          <Banner tone="error" announce message="Não foi possível salvar os tempos. Tente de novo." />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  lead: { marginBottom: 18 },
  note: { marginTop: 12 },
  box: { borderRadius: Radius.lg - 2, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceRaised, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.border },
});
