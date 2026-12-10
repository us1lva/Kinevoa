# Aplicativos Android e iPhone

O projeto está preparado para Capacitor 7. Na raiz do projeto, com Node.js LTS e Android Studio instalados:

```powershell
npm install
npx cap add android
npx cap sync android
npx cap open android
```

No Android Studio, use **Build > Build APK(s)** para um APK de teste ou **Build > Generate Signed Bundle / APK** para distribuição. Para Google Play, gere um AAB assinado.

Para iPhone é necessário um Mac com Xcode, uma conta Apple Developer e certificado de assinatura:

```bash
npm install
npx cap add ios
npx cap sync ios
npx cap open ios
```

No Xcode, configure `Signing & Capabilities` e faça Archive para exportar o IPA/TestFlight. Um APK não funciona no iPhone.

Após alterar arquivos em `public/`, execute `npx cap sync` novamente antes de compilar.

## Alternativa sem instalar nada no computador: GitHub Actions

Este pacote inclui `.github/workflows/android-apk.yml`. Crie um repositório gratuito no GitHub, envie o conteúdo do pacote, abra **Actions > Gerar APK Android > Run workflow** e, ao terminar, baixe `fitcoach-android-apk` em **Artifacts**. O arquivo gerado é um APK de teste; para Play Store, use uma chave de assinatura própria e gere um AAB assinado.
