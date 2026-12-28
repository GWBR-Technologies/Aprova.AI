import { useRouter } from 'expo-router';

import { Banner } from '@/components/Banner';
import { Button } from '@/components/Button';
import { isStoreConfigured } from '@/core/billing/store-config';

export function PremiumGate() {
  const router = useRouter();
  const message = 'A correção de redação é um recurso Premium.';

  return (
    <Banner tone="info" message={isStoreConfigured() ? message : `${message} A assinatura ainda não está disponível neste app.`}>
      <Button label="Ver planos" variant="outline" onPress={() => router.push('/paywall')} />
    </Banner>
  );
}
