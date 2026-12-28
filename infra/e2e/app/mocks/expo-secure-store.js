const values = new Map();

module.exports = {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  values,
  getItemAsync: async (key) => values.get(key) ?? null,
  setItemAsync: async (key, value) => void values.set(key, value),
  deleteItemAsync: async (key) => void values.delete(key),
};
