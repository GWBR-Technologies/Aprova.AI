import pg from 'pg';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1', '[::1]'];

/** Lista do que é permitido, e não do que é proibido: com NODE_ENV ausente a resposta também é não. */
export const isDevelopmentOrTest = () => process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

export const isLocalHost = (host: string) => LOCAL_HOSTS.includes(host);

/** O NODE_ENV é de quem executa, não do banco. O host vem do próprio pg, que também aceita ?host= na URL. */
export const isLocalDatabase = (url: string) => isLocalHost(new pg.Client({ connectionString: url }).host);
