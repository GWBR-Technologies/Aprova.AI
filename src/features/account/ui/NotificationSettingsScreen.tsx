import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Toggle } from '@/components/Toggle';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useSessionState } from '@/core/api/use-session';
import { useNotificationPermission } from '@/core/reminders/use-notification-permission';
import { useTimerAlertPreference } from '@/core/reminders/use-timer-alert';
import { saveStudyProfile, useStudyProfile } from '@/core/study/profile';

const header = <ScreenHeader title="Lembretes e avisos" />;

export function NotificationSettingsScreen() {
  const session = useSessionState();
  if (session.status !== 'signedIn') return null;
  return <Settings userId={session.userId} />;
}

function Settings({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const profile = useStudyProfile(userId);
  const timer = useTimerAlertPreference(userId);
  const { permission, ask } = useNotificationPermission();
  const [denied, setDenied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const reminders = profile.data?.dailyReminderEnabled === true;

  async function change(enabled: boolean, save: (enabled: boolean) => Promise<unknown>) {
    setSaving(true);
    setFailed(false);
    try {
      if (enabled) {
        const allowed = await ask();
        setDenied(!allowed);
        if (!allowed) return;
      }
      await save(enabled);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  async function saveReminders(enabled: boolean) {
    const delivery = await saveStudyProfile(queryClient, userId, { dailyReminderEnabled: enabled });
    if (delivery === 'failed') setFailed(true);
  }

  // Só fala da permissão quando ela faz falta: um aviso ligado ou um pedido que acabou de ser negado.
  const missing = permission?.granted === false && (reminders || timer.enabled === true || denied);

  return (
    <Screen header={header}>
      <View style={styles.box}>
        <Row
          title="Lembrar dos blocos do cronograma"
          help="Um aviso no horário de cada bloco, nos dias marcados."
          value={reminders}
          disabled={!profile.data || saving}
          onChange={(enabled) => void change(enabled, saveReminders)}
          divider
        />
        <Row
          title="Avisar o fim das fases do cronômetro"
          help="No Pomodoro, no 52/17 e na pausa do Flowtime, mesmo com o app em segundo plano."
          value={timer.enabled === true}
          disabled={timer.enabled === undefined || saving}
          onChange={(enabled) => void change(enabled, timer.save)}
        />
      </View>

      {profile.isError ? (
        <Banner tone="error" message="Não foi possível carregar a escolha dos lembretes. Verifique a conexão.">
          <Button label="Tentar de novo" variant="outline" onPress={() => void profile.refetch()} />
        </Banner>
      ) : null}
      {missing ? (
        <Banner tone="warning" announce message="Este aparelho não está permitindo as notificações do app. Sem a permissão, nenhum aviso aparece.">
          {permission.canAskAgain ? (
            <Button label="Permitir notificações" variant="outline" onPress={() => void ask()} />
          ) : (
            <Button label="Abrir os ajustes do aparelho" variant="outline" onPress={() => void Linking.openSettings()} />
          )}
        </Banner>
      ) : null}
      {failed ? <Banner tone="error" announce message="Não foi possível salvar a escolha. Tente de novo." /> : null}

      <AppText variant="caption" tone="muted">
        Os avisos são criados neste aparelho. Em alguns aparelhos Android eles podem chegar com atraso de alguns minutos.
      </AppText>
    </Screen>
  );
}

function Row({
  title,
  help,
  value,
  disabled,
  onChange,
  divider = false,
}: {
  title: string;
  help: string;
  value: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
  divider?: boolean;
}) {
  // A chave do sistema é pequena: a linha inteira também alterna. Para o leitor de tela, quem responde
  // é a própria chave, que já leva o título como rótulo.
  return (
    <Pressable
      accessible={false}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[styles.row, divider && styles.divider]}
    >
      <View style={styles.flex}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" tone="muted">
          {help}
        </AppText>
      </View>
      <Toggle label={title} value={value} disabled={disabled} onValueChange={onChange} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: Spacing.one },
  box: { borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceRaised },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, padding: Spacing.three },
  divider: { borderBottomWidth: 1, borderBottomColor: Colors.border },
});
