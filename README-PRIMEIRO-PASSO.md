# FitCoach — versão Cloud / PWA

## O que muda nesta versão

O teste anterior dependia do Expo Go via LAN ou túnel. Esta edição remove essa dependência para o teste mobile: o app é publicado como um site HTTPS instalável (PWA). O iPhone e o Android acessam o mesmo link público; não precisam estar na mesma rede do computador.

A nova identidade visual usa fundo verde-carvão, verde-lima, grafismos geométricos próprios e uma interface responsiva com navegação mobile.

## Teste mais rápido — sem instalar ferramentas no Windows

1. Entre em [Netlify Drop](https://app.netlify.com/drop) usando uma conta pessoal/autorizada.
2. Extraia o ZIP.
3. Arraste **somente a pasta `public`** para a área de publicação do Netlify.
4. Aguarde o endereço HTTPS terminado em `netlify.app`.
5. Abra esse mesmo endereço no iPhone e no Android.

Esse modo publica o PWA estático. Ele já funciona para perfil, sugestão local de treino, aprovação do plano, registro de séries, cronômetro, histórico, exportação de backup, conversa essencial local, voz do sistema e uso offline após o primeiro carregamento. A IA generativa hospedada ainda não estará ativa nesse modo; o treinador sinaliza e usa respostas locais até a função de servidor ser publicada.

## Instalar no iPhone

1. Abra o endereço HTTPS no **Safari**.
2. Toque em Compartilhar.
3. Escolha **Adicionar à Tela de Início**.
4. Confirme em Adicionar.

A Apple documenta esse fluxo em: https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios

## Instalar no Android

1. Abra o endereço HTTPS no **Chrome**.
2. Use o aviso **Instalar aplicativo** quando aparecer ou abra o menu ⋮ e escolha **Instalar app** / **Adicionar à tela inicial**.

O prompt de instalação depende dos critérios do navegador e do dispositivo. Referência: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable

## Ativar IA real e geração de plano por IA

O ZIP já contém a função segura em `netlify/functions/coach.mjs`. A chave da OpenAI nunca deve ser inserida no HTML, JavaScript do navegador ou no celular.

Para ativar a função:

1. Crie um repositório privado no GitHub e envie **todo o conteúdo deste projeto**, incluindo `netlify.toml`, `public/` e `netlify/functions/`.
2. No Netlify, crie um site escolhendo **Import an existing project** e conecte o repositório.
3. Use `public` como diretório publicado; o `netlify.toml` já define também o diretório da função.
4. Em Site configuration → Environment variables, crie `OPENAI_API_KEY` com sua chave da API.
5. Configure também `SUPABASE_URL` e `SUPABASE_ANON_KEY`. A chave anônima é usada junto ao JWT do usuário e respeita as regras RLS.
6. No Supabase, execute `database/schema.sql` no SQL Editor e habilite Authentication → Email. Para testar rapidamente, desative a confirmação de e-mail; em produção configure SMTP e mantenha a confirmação ativa.
7. Opcionalmente crie `OPENAI_MODEL` depois de verificar que o modelo está habilitado na conta. O padrão do pacote é `gpt-4.1-mini`.
8. Faça um novo deploy. Cada aluno criará a própria conta com e-mail e senha; a IA e os dados ficam vinculados a essa sessão.

A IA usa a Responses API. O uso da API tem cobrança separada da assinatura ChatGPT. Consulte https://platform.openai.com/api-keys e https://platform.openai.com/docs.

> O envio da pasta `public/` pelo Netlify Drop é somente estático. Para publicar a função de IA, use a implantação conectada ao repositório Git, pois uma publicação manual somente dos arquivos públicos não inclui as funções serverless.

## O que funciona sem a IA

- Perfil pessoal e preferências salvos localmente.
- Criação de uma proposta de treino a partir de objetivo, experiência e dias disponíveis.
- Revisão e aprovação explícita do plano.
- Sessões por dia, registro de carga e repetições.
- Cronômetro de descanso.
- Histórico, volume estimado e exportação de backup JSON.
- Assistente essencial local, com respostas contextuais básicas.
- Leitura de respostas em voz alta quando suportada pelo navegador.
- Ditado pelo recurso de reconhecimento de voz do navegador quando disponível. No iPhone, se o reconhecimento integrado não aparecer, toque no campo de mensagem e use o microfone do teclado do iOS.
- Cache do app para abrir a interface e consultar registros depois do primeiro acesso, mesmo sem conexão.

## Limites e transparência

- Cada aparelho mantém uma cópia local para uso offline; ao entrar na mesma conta, as alterações são sincronizadas incrementalmente entre aparelhos.
- A geração por IA, quando publicada, exige internet, conta confirmada e chave de API configurada apenas no servidor.
- O reconhecimento de fala varia conforme navegador, idioma e permissões do microfone. O ditado do teclado é a alternativa quando a API de voz não estiver disponível.
- A instalação como PWA exige HTTPS. Abrir o arquivo `index.html` diretamente não é suficiente.
- Uma rede corporativa pode bloquear o domínio de hospedagem ou a API. O aplicativo não altera controles de firewall, proxy ou Netskope. Se o link HTTPS for bloqueado, solicite à equipe de TI a liberação do domínio aprovado ou use uma hospedagem permitida pela organização.
- A sugestão local é uma estrutura inicial de demonstração, não uma prescrição individual. Se houver lesão, dor ou limitação, não use a sugestão genérica sem avaliação profissional.

## Estrutura

- `public/` — aplicativo PWA, arquivos visuais e cache offline.
- `netlify/functions/coach.mjs` — endpoint serverless seguro para conversa e geração de plano com IA.
- `netlify.toml` — configuração de publicação e funções.
