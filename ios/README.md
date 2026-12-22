# NEEWHONOR — iOS (protótipo de desenvolvimento)

App SwiftUI + WKWebView, separado do site. Abre o jogo online oficial via HTTPS, reutiliza o conteúdo e servidor já existentes e mantém o código web intocado. Não é uma reimplementação nativa do motor 3D e requer internet. Sessão e armazenamento do WebView não são compartilhados automaticamente com Safari/PWA. A configuração pede orientação horizontal, usa ícone oficial e solicita permissões iOS apenas quando o recurso é solicitado pelo domínio oficial. Links externos abrem no navegador; autenticação, retorno de pagamentos, notificações e convites precisam de validação específica no iPhone. Não se presume compatibilidade de push/PWA no WebView.

## Instalar no iPhone usando Windows + WSL

1. No WSL, instale Swift, dependências e xtool seguindo https://xtool.sh/documentation/xtool/installation-linux/ (inclui o SDK obtido de Xcode.xip da Apple e USB/IP via usbipd, quando necessário).
2. No Windows, conecte o iPhone por USB, desbloqueie, aceite confiar no computador e configure USB passthrough conforme a documentação. Habilite o Modo Desenvolvedor do iPhone quando solicitado pelo iOS. https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device
3. Execute `xtool setup` no terminal WSL, localmente. Não compartilhe senhas, códigos 2FA, chaves ou certificados no chat. Para conta paga, prefira a autenticação pela API oficial; o modo por senha do xtool usa APIs privadas da Apple. Uma conta gratuita é destinada a testes e exige nova assinatura normalmente a cada 7 dias.
4. Na raiz deste projeto (`ios`), execute `xtool dev`. Após compilar, ele tenta assinar e instalar no aparelho autorizado.
5. Se o iOS apresentar desenvolvedor não confiável, siga as instruções oficiais no próprio dispositivo.

## Checklist de testes no aparelho

- Abrir pelo ícone e confirmar orientação horizontal, vinheta e barra de progresso.
- Abrir Jogar Agora e confirmar os vídeos em loop; testar Arena e treinamento.
- Testar permissões de câmera, microfone e sensores: permitir, negar, alterar nas configurações.
- Alternar app, bloquear/desbloquear tela, retornar e checar conexão e recursos da partida.
- Testar sala, convites, login, links externos e rede instável. Não fazer pagamentos reais durante a validação.
- Confirmar que não aparece o aviso de instalação PWA dentro do app.

Status: código inicial preparado, não compilado ou assinado nesta sessão. Não há IPA pronto. Instalação requer acesso ao iPhone e ambiente local; não publique este protótipo como versão final sem testar. O projeto web permanece separado.

## Atualização do app instalado (0.1.1)

Nesta versão, o aplicativo remove uma única vez os caches de arquivos e os registros antigos do service worker. Cookies, localStorage e IndexedDB não são removidos. Nas próximas aberturas completas e tentativas manuais de novo carregamento, o app pede o HTML atualizado ao domínio oficial. O retorno do segundo plano não interrompe partidas com uma recarga automática. A primeira abertura após a atualização pode demorar enquanto os arquivos voltam a ser baixados.

Para atualizar sem desinstalar: no checkout existente da branch `feature/ios-xtool-preview`, execute `git pull --ff-only origin feature/ios-xtool-preview` e, na pasta `ios`, `xtool dev`. Utilize o mesmo Apple ID e bundle ID para substituir o aplicativo instalado.
