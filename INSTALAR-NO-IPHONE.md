# Kinevoa no iPhone

O iPhone **não instala APK**. Há dois caminhos.

## Opção 1 (recomendada, grátis, 5 minutos): instalar como app pelo Safari

Funciona com tudo: login, sincronização e treinador IA (se as funções do Netlify estiverem publicadas).

1. Publique o projeto no Netlify (veja `README-PRIMEIRO-PASSO.md`). Você receberá um endereço `https://...netlify.app`.
2. No iPhone, abra esse endereço no **Safari** (precisa ser o Safari).
3. Toque em **Compartilhar** (quadrado com seta) → **Adicionar à Tela de Início** → **Adicionar**.
4. Abra pelo ícone Kinevoa na tela inicial. Ele abre em tela cheia, como um app.

Dica: depois de publicar a versão nova, feche o app e abra de novo para carregar o layout atualizado.

## Opção 2: arquivo .ipa (precisa de ferramentas extras)

O workflow `.github/workflows/ios-ipa.yml` monta um Mac virtual no GitHub e gera um **IPA sem assinatura**.

1. Suba o projeto para o GitHub (incluindo a pasta oculta `.github`).
2. Vá em **Actions → Gerar IPA iPhone (sem assinatura) → Run workflow**.
3. No campo `site_url`, informe o endereço do Netlify (sem isso, login e IA não funcionam no app nativo).
4. Baixe o artefato `Kinevoa-IPA-sem-assinatura`.
5. O iPhone **não abre IPA sem assinatura**. Assine e instale com **AltStore** ou **Sideloadly** (Apple ID gratuito; o app expira em 7 dias e precisa ser reinstalado) ou com conta **Apple Developer** (US$ 99/ano) para TestFlight/App Store.

Observação: este workflow não foi testado aqui (não há Mac disponível). Se falhar, o log do Actions mostra o erro.
