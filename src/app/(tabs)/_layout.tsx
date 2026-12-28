import { Tabs } from 'expo-router';

import { TabBar } from '@/components/TabBar';

// A ordem das telas define a ordem da barra: o Início (`index`) fica no centro.
export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }} initialRouteName="index">
      <Tabs.Screen name="estudo" options={{ title: 'Estudo' }} />
      <Tabs.Screen name="simulados" options={{ title: 'Simulados' }} />
      <Tabs.Screen name="index" options={{ title: 'Início' }} />
      <Tabs.Screen name="redacao" options={{ title: 'Redação' }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
