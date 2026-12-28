const { expo } = jest.requireActual<{ expo: { plugins: unknown[] } }>('../../../app.json');

describe('ciclo de vida por cenas no iOS', () => {
  it('o app.json declara o suporte', () => {
    expect(expo.plugins).toContainEqual(['expo-build-properties', { ios: { enableSceneSupport: true } }]);
  });
});
