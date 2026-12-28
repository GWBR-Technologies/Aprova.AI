import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { AppText } from './AppText';
import { Card } from './Card';
import { IconChip } from './IconChip';
import { Spacing } from '@/constants/theme';

export type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  message: string;
  /** Próximo passo possível, quando existe. */
  children?: ReactNode;
};

export function EmptyState({ icon, title, message, children }: EmptyStateProps) {
  return (
    <Card padding={Spacing.four} style={styles.card}>
      <IconChip icon={icon} size={56} />
      <AppText variant="subsection" align="center">
        {title}
      </AppText>
      <AppText variant="caption" tone="muted" align="center">
        {message}
      </AppText>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { alignItems: 'center', gap: Spacing.two } });
