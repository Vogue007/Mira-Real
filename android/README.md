# NEEWHONOR Android — protótipo 0.1.0

App Android Java (WebView acelerado por hardware), com o ícone oficial, orientação horizontal, tela cheia, acesso à câmera/microfone somente mediante autorização do Android e origem confiável, e vibração leve via canal WebKit com verificação de origem. Reutiliza a mesma interface e motor 3D do jogo, sem alterar a versão web nem iOS. O giroscópio depende do suporte WebView/dispositivo.

## Build de teste
- JDK 17, Android SDK 36, Gradle 8.13.
- Abra a pasta android no Android Studio ou execute `gradle :app:assembleDebug` nela.
- APK: `app/build/outputs/apk/debug/app-debug.apk` (assinatura debug, package `com.neewhonor.game.preview`).
- O debug aponta exclusivamente para a prévia GitHub Pages offline, sem carteira, apostas ou partidas online. Não é APK comercial e não usa contas de produção.
- O fluxo de CI só compila o APK debug e guarda o artefato; não publica nem modifica o repositório.

## Distribuição
O release possui package `com.neewhonor.game` e aponta para o domínio oficial. Não é assinado nem publicado automaticamente. Antes de distribuir, validar permissões, rotação, 3D, vibração, áudio, autenticação, recuperação de sessão, rede, navegação externa, retorno de pagamentos e regras de distribuição aplicáveis. Manter a chave de assinatura de produção sob controle do proprietário fora do GitHub. Não implantar funcionalidades monetárias antes da análise de elegibilidade e conformidade aplicável a cada mercado. A assinatura de teste gerada no CI pode variar entre execuções; para testes de atualização, usar a mesma chave privada de teste em todas as versões.

## Atualização de conteúdo
Cada abertura completa/retry usa URL HTTPS com identificador de carregamento e revalidação. Cookies e armazenamento DOM não são apagados, e voltar do segundo plano não força recarga durante uma partida. Alterações no site normalmente não exigem recompilação; alterações nativas exigem atualização do APK. Testar cache e WebView real antes de distribuir.
