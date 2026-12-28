import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from './AppText';
import { Book, Clock, FileText, House, User, type LucideIcon } from './icons';
import { Colors, Elevation, FocusOutline, Fonts, MinTouchTarget, Spacing } from '@/constants/theme';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const icons: Record<string, LucideIcon> = { estudo: Book, simulados: Clock, index: House, redacao: FileText, perfil: User };
const CENTER = 'index';

// Cinco destinos, com o Início no centro e elevado. A ordem vem de `(tabs)/_layout.tsx`.
export function TabBar({ state, descriptors, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();

  return (
    <View accessibilityRole="tablist" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, Spacing.two) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key].options.title ?? route.name;
        const Icon = icons[route.name] ?? Book;
        const center = route.name === CENTER;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            style={({ focused: keyboard }: { pressed: boolean; focused?: boolean }) => [
              styles.item,
              center && styles.centerItem,
              keyboard && styles.focused,
            ]}
          >
            {center ? (
              <View style={[styles.centerButton, Elevation.floating]}>
                <Icon size={24} color={Colors.onPrimary} strokeWidth={2} />
              </View>
            ) : (
              <Icon size={21} color={focused ? Colors.primary : Colors.inkMuted} strokeWidth={focused ? 2.2 : 1.7} />
            )}
            {/* Cinco rótulos lado a lado: além disso eles se sobrepõem. O leitor de tela lê o nome da aba. */}
            <AppText
              variant="tiny"
              color={focused ? Colors.primary : Colors.inkMuted}
              style={focused ? styles.selected : undefined}
              maxFontSizeMultiplier={1.3}
              numberOfLines={1}
            >
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingTop: Spacing.two,
    paddingHorizontal: Spacing.two,
    backgroundColor: Colors.surfaceRaised,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  item: { flex: 1, alignItems: 'center', gap: Spacing.one, minHeight: MinTouchTarget, justifyContent: 'flex-end' },
  centerItem: { marginTop: -30 },
  centerButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: Colors.surfaceRaised,
  },
  selected: { fontFamily: Fonts.bold },
  focused: FocusOutline,
});
