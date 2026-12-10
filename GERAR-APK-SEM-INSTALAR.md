# Gerar o APK sem instalar programas

Este projeto já está configurado para criar o APK no GitHub Actions. A logo Kinevoa está em `resources/icon.png` e será aplicada automaticamente ao ícone Android durante a compilação.

1. Crie um repositório novo no GitHub pelo navegador (pode ser privado).
2. Envie o conteúdo desta pasta para o repositório, inclusive a pasta oculta `.github`.
3. Abra a aba **Actions** do repositório e selecione **Gerar APK Android**.
4. Clique em **Run workflow** e aguarde a conclusão.
5. Abra a execução concluída e baixe o artefato `fitcoach-android-apk`. Dentro dele estará `app-debug.apk`.

No Android, transfira o arquivo para o celular e permita a instalação pelo aplicativo usado para abrir o APK, quando o sistema solicitar.
