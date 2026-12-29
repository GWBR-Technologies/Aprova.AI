// O que o aparelho mostra antes de o app abrir: o nome sob o ícone e a tela de abertura.
import { Colors } from '@/constants/theme';

import { expo } from '../../../app.json';

describe('abertura do app', () => {
  it('mostra a marca sobre o azul da identidade', () => {
    expect(expo.plugins).toContainEqual([
      'expo-splash-screen',
      expect.objectContaining({ image: './assets/splash-icon.png', backgroundColor: Colors.primary }),
    ]);
  });
});
