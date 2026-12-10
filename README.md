# FitCoach Cloud

Aplicativo PWA para iPhone, Android e desktop. Leia `README-PRIMEIRO-PASSO.md` para publicar e instalar.

**Teste estático mais rápido:** publique a pasta `public/` no Netlify Drop. **IA real:** importe o projeto completo via Git no Netlify e configure `OPENAI_API_KEY` como variável de ambiente.

## Banco de dados e contas (Supabase)

1. Crie um projeto no Supabase e execute [`database/schema.sql`](database/schema.sql) no SQL Editor.
2. Em **Authentication → Providers → Email**, habilite o provedor, configure SMTP e mantenha a confirmação de e-mail habilitada. Ative proteção contra tentativas abusivas no Supabase.
3. No Netlify, configure `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `OPENAI_API_KEY`. Nunca use `SUPABASE_SERVICE_ROLE_KEY` nas funções normais do app.
4. Faça deploy pelo Git. O Netlify Drop não publica as funções de autenticação, sincronização e IA.

Cada pessoa cria a própria conta. Registros, plano e perfil são isolados pelo ID do usuário no banco, com RLS ativado. A versão anterior usava um código compartilhado e não é compatível com este esquema; faça exportação de backup antes de publicar a atualização.

## Antes de produção

- Defina limites mensais de projeto e alertas de custo na plataforma OpenAI; a cota do app limita cada conta a 20 chats ou 5 planos por dia.
- Confirme que o modelo configurado em `OPENAI_MODEL` está disponível na conta. O padrão é `gpt-4.1-mini`; as funções encerram a chamada em 8 segundos.
- Configure um canal real de suporte na Política de Privacidade para atender pedidos LGPD, inclusive exclusão de conta, e uma rotina de backup/restauração do Supabase.
- Acompanhe os logs do Netlify (`coach_request_failed`) e métricas de uso/custo da OpenAI. Execute testes end-to-end com um projeto Supabase de homologação antes de publicar.
