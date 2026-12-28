import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Spacing } from '@/constants/theme';
import { canOfferPush, registerDevice } from '@/core/events/push-registration';

/** Oferece o aviso de correção depois do envio; o pedido do sistema só abre se o aluno tocar. */
export function PushPrompt({ userId }: { userId: string }) {
  const [offer, setOffer] = useState(false);

  useEffect(() => {
    let active = true;
    canOfferPush()
      .then((can) => {
        if (active) setOffer(can);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!offer) return null;

  return (
    <Card tone="accent" style={styles.card}>
      <AppText variant="bodyStrong">Quer ser avisado quando a correção terminar?</AppText>
      <Button
        size="sm"
        variant="accent"
        label="Avisar-me"
        onPress={() => {
          setOffer(false);
          // Sem a permissão o app segue com a consulta periódica.
          registerDevice(userId, { ask: true }).catch(() => undefined);
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: Spacing.two } });
