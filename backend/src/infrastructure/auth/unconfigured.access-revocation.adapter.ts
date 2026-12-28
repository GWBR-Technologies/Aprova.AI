import { type AccessRevocationPort, AccessRevocationRejected } from '../../application/ports/access-revocation.port.ts';

/**
 * Ocupa o lugar da Apple enquanto não há a chave privada que assina as chamadas a ela. A conta é
 * excluída do mesmo jeito, o código recebido é descartado e usamos o caminho manual da TN3194: o aluno
 * revoga o acesso nos ajustes da conta Apple.
 */
export function unconfiguredAccessRevocation(): AccessRevocationPort {
  const reject = async (): Promise<never> => {
    throw new AccessRevocationRejected('Revogação no provedor de login não configurada');
  };
  return { exchange: reject, revoke: reject };
}
