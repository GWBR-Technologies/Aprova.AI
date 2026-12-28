import { isDevLoginAvailable } from '@/core/api/dev-login';
import { HomeScreen } from '@/features/home/ui/HomeScreen';

// Com o ambiente de teste configurado, o Início mostra os dados dele, e não o desenho de exemplo.
export default function HomeRoute() {
  return <HomeScreen preview={__DEV__ && !isDevLoginAvailable()} />;
}
