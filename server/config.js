// Усі налаштування приходять зі змінних середовища (див. .env.example).
const bool = (v, d) => v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v);
export const config = env => ({
  host: env.HOST || '0.0.0.0',
  port: Number(env.PORT || 3000),
  dataDir: env.DATA_DIR || './data',
  // повна адреса сайту, напр. https://voltyk.example.com; за нею перевіряються запити й вмикається Secure для cookie
  origin: (env.PUBLIC_ORIGIN || '').replace(/\/+$/, ''),
  // довіряти X-Real-IP можна лише за власним nginx
  trustProxy: bool(env.TRUST_PROXY, false),
  registration: bool(env.ALLOW_REGISTRATION, true)
});
