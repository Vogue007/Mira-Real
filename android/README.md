# NEEWHONOR para Android

Aplicativo oficial (`com.neewhonor.game`) que abre o https://neewhonor.com em tela cheia, sem barra do navegador. Usa o motor do Chrome do próprio celular (Trusted Web Activity): conta, sessão, câmera, som e pagamentos são os mesmos do site, e o jogo se atualiza sozinho quando o site é publicado. Só mudanças nesta pasta pedem um APK novo.

## Links
Tocar em um endereço `https://neewhonor.com/...` (email, convite) abre o aplicativo. Para isso o Android confere `/.well-known/assetlinks.json` na raiz do site, que traz a impressão digital da chave de assinatura. Se esse arquivo sair do ar ou a chave mudar, os links voltam a abrir no navegador e a barra de endereço aparece no aplicativo.

## Chave de assinatura
A chave **não fica neste repositório**, que é público. Está com o dono do projeto. Sem ela não é possível publicar atualização: os jogadores teriam de desinstalar e instalar de novo.

## Gerar
JDK 17 ou 21, Android SDK 36, Gradle 8.14.

    export NH_SIGNING_PROPERTIES=/caminho/fora/do/repositorio/signing.properties
    gradle :app:assembleRelease :app:lintRelease

`signing.properties`: `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. Sem a variável, o APK sai sem assinatura. A cada versão, aumentar `versionCode` e `versionName`.

O beta antigo (`com.neewhonor.game.preview`) é outro aplicativo e fica instalado ao lado deste.
