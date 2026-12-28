import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';

import { TabBar } from './TabBar';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const routes = [
  ['estudo', 'Estudo'],
  ['simulados', 'Simulados'],
  ['index', 'Início'],
  ['redacao', 'Redação'],
  ['perfil', 'Perfil'],
] as const;

const emit = jest.fn(() => ({ defaultPrevented: false }));
const navigate = jest.fn();

function props(selected: number) {
  return {
    state: { index: selected, routes: routes.map(([name]) => ({ key: name, name })) },
    descriptors: Object.fromEntries(routes.map(([name, title]) => [name, { options: { title } }])),
    navigation: { emit, navigate },
  } as unknown as ComponentProps<typeof TabBar>;
}

describe('TabBar', () => {
  beforeEach(() => jest.clearAllMocks());

  it('mostra os cinco destinos na ordem, com a aba atual marcada', async () => {
    await render(<TabBar {...props(2)} />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.props.accessibilityLabel)).toEqual(routes.map(([, title]) => title));
    expect(screen.getByRole('tab', { name: 'Início' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'Estudo' })).not.toBeSelected();
  });

  it('não deixa os rótulos se sobreporem com a fonte ampliada', async () => {
    await render(<TabBar {...props(0)} />);

    for (const [, title] of routes) {
      expect(screen.getByText(title).props).toMatchObject({ maxFontSizeMultiplier: 1.3, numberOfLines: 1 });
    }
  });

  it('navega para outra aba e não repete a navegação na aba atual', async () => {
    await render(<TabBar {...props(2)} />);

    await fireEvent.press(screen.getByRole('tab', { name: 'Redação' }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Início' }));

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('redacao');
  });
});
