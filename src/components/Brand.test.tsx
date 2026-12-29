import { render, screen } from '@testing-library/react-native';

import { Wordmark } from './Brand';

describe('marca nas telas', () => {
  it('escreve Aprova.AI e diz o nome ao leitor de tela', async () => {
    await render(<Wordmark />);

    expect(screen.getByRole('header', { name: 'Aprova ponto A I' })).toHaveTextContent(/Aprova\.AI/);
  });
});
