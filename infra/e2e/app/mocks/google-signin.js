module.exports = {
  GoogleSignin: { configure: () => undefined, signIn: async () => ({ data: { idToken: null } }), signOut: async () => undefined },
  isCancelledResponse: () => false,
};
