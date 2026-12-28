import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { ContentCredit } from './ContentCredit';

let mockOnline = true;
jest.mock('@/hooks/use-is-online', () => ({ useIsOnline: () => mockOnline }));

const LICENSE = 'Licença CC BY-ND 3.0';
const SOURCE = 'https://provas.example/caderno.pdf';

describe('ContentCredit', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);

  beforeEach(() => {
    mockOnline = true;
    open.mockClear();
  });

  it('credita, liga à prova oficial e à licença do Enem', async () => {
    await render(<ContentCredit exam="enem" credit="Crédito de teste" sourceUrl={SOURCE} />);

    expect(screen.getByText('Crédito de teste')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir a prova oficial' }));
    expect(open).toHaveBeenLastCalledWith(SOURCE);
    await fireEvent.press(screen.getByRole('button', { name: LICENSE }));
    expect(open).toHaveBeenLastCalledWith('https://creativecommons.org/licenses/by-nd/3.0/deed.pt-br');
  });

  it.each([
    ['sem conexão', false, true],
    ['durante o simulado', true, false],
  ])('%s, mostra o nome da licença sem links', async (_case, online, links) => {
    mockOnline = online;
    await render(<ContentCredit exam="enem" credit="Crédito de teste" sourceUrl={SOURCE} links={links} />);

    expect(screen.getByText(`Crédito de teste · ${LICENSE}`)).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });

  it('não atribui licença a outra banca nem abre endereço que não é HTTPS', async () => {
    await render(<ContentCredit exam="fuvest" credit="Crédito de teste" sourceUrl="http://provas.example" />);

    expect(screen.getByText('Crédito de teste')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).not.toBeOnTheScreen();
  });
});
