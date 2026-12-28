module.exports = {
  Platform: { OS: 'android', select: (options) => options.android ?? options.native ?? options.default },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  StyleSheet: { create: (styles) => styles, hairlineWidth: 1, absoluteFillObject: {} },
};
