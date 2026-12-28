// O que o app declara ao sistema tem de ser o que ele usa: a loja recusa permissão sem uso.
import { expo } from '../../../app.json';

describe('permissões declaradas', () => {
  it('não declara Face ID, que o app não usa', () => {
    expect(expo.plugins).toContainEqual(['expo-secure-store', { faceIDPermission: false }]);
  });

  it('pede só a câmera, sem microfone, com o motivo em português', () => {
    expect(expo.plugins).toContainEqual([
      'expo-camera',
      expect.objectContaining({ cameraPermission: expect.stringContaining('redação'), microphonePermission: false }),
    ]);
  });
});
