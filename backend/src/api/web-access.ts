import type { FastifyInstance } from 'fastify';

// A página de exclusão de conta entra com o login e faz o pedido. O navegador não alcança outra rota.
const WEB_ROUTES = ['/v1/auth/login', '/v1/commands/request-account-deletion'];

/**
 * Libera as rotas da página de exclusão para o navegador, só a partir da origem dela. Sem cookies: a
 * credencial vai no cabeçalho, como no app. Registrar antes das rotas.
 */
export function registerWebAccess(app: FastifyInstance, origin: string) {
  app.addHook('onRequest', async (request, reply) => {
    if (!WEB_ROUTES.includes(request.routeOptions.url ?? '')) return;
    reply.header('vary', 'Origin');
    if (request.headers.origin === origin) reply.header('access-control-allow-origin', origin);
  });

  for (const route of WEB_ROUTES) {
    app.options(route, (request, reply) => {
      if (request.headers.origin === origin) {
        reply.headers({
          'access-control-allow-methods': 'POST',
          'access-control-allow-headers': 'authorization, content-type',
          'access-control-max-age': '600',
        });
      }
      return reply.status(204).send();
    });
  }
}
