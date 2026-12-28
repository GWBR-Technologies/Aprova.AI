// O teste não confere avisos no aparelho: só não pode falhar quando o app os cancela.
module.exports = {
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
  setNotificationChannelAsync: async () => undefined,
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: false }),
  requestPermissionsAsync: async () => ({ granted: false, canAskAgain: false }),
  scheduleNotificationAsync: async () => 'teste',
  cancelScheduledNotificationAsync: async () => undefined,
  cancelAllScheduledNotificationsAsync: async () => undefined,
};
