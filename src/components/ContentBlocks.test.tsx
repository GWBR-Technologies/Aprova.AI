import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { ContentBlocks, IMAGE_PIXELS_PER_POINT } from './ContentBlocks';

const mockDimensions = jest.fn(() => ({ width: 393, height: 852, scale: 3, fontScale: 1 }));

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDimensions(),
}));

async function loadFraction() {
  await render(
    <ContentBlocks
      blocks={[{ kind: 'image', assetId: 'a1', description: 'um meio' }]}
      images={{ a1: 'file:///a1.png' }}
    />,
  );
  const image = screen.getByLabelText('um meio');
  await fireEvent(image, 'load', { nativeEvent: { source: { width: 27, height: 69 } } });
  return {
    image: StyleSheet.flatten(screen.getByLabelText('um meio').props.style) as ViewStyle,
    frame: StyleSheet.flatten(screen.getByLabelText('um meio').parent?.props.style) as ViewStyle,
  };
}

describe('ContentBlocks', () => {
  it('não amplia uma figura pequena até a largura da tela', async () => {
    const { image, frame } = await loadFraction();

    expect(frame.maxWidth).toBeCloseTo(27 / IMAGE_PIXELS_PER_POINT);
    expect(image.aspectRatio).toBeCloseTo(27 / 69);
  });

  it('com a fonte ampliada, a figura cresce junto', async () => {
    mockDimensions.mockReturnValue({ width: 393, height: 852, scale: 3, fontScale: 2 });

    const { frame } = await loadFraction();

    expect(frame.maxWidth).toBeCloseTo((27 / IMAGE_PIXELS_PER_POINT) * 2);
  });
});
