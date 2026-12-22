// Idiomas do Neewhonor: português (original), inglês e espanhol.
// O jogo continua escrevendo em português; este módulo troca os textos na tela pelo idioma escolhido.
// Cada linha: [português, inglês, espanhol]. Começando com '=' só troca quando é o texto inteiro do elemento.
(function () {
const D = [
["Som ambiente dos mapas","Map ambience","Sonido ambiente de mapas"],
["Atmosfera sonora da Arena 3D.","Ambient sound for the 3D Arena.","Ambiente sonoro de la Arena 3D."],

["Testar disparo","Test shot sound","Probar sonido de disparo"],
["Testar recarga","Test reload sound","Probar sonido de recarga"],
["Teste de disparo reproduzido.","Shot sound test played.","Prueba de disparo reproducida."],
["Teste de recarga reproduzido.","Reload sound test played.","Prueba de recarga reproducida."],

["Sensibilidade da mira","Aim sensitivity","Sensibilidad de mira"],
["Sensibilidade da câmera","Camera sensitivity","Sensibilidad de cámara"],
["Sensibilidade da mira curta","Low-zoom aim sensitivity","Sensibilidad de mira corta"],
["Sensibilidade da mira média","Medium-zoom aim sensitivity","Sensibilidad de mira media"],
["Sensibilidade da mira longa","High-zoom aim sensitivity","Sensibilidad de mira larga"],
["Ampliação da mira curta","Low-scope magnification","Ampliación de mira corta"],
["Ampliação da mira média","Medium-scope magnification","Ampliación de mira media"],
["Ampliação da mira longa","High-scope magnification","Ampliación de mira larga"],
["100% mantém a velocidade original. Ajuste cada nível de mira separadamente.","100% keeps the original speed. Adjust each scope level separately.","100% mantiene la velocidad original. Ajusta cada nivel de mira por separado."],
["Na realidade aumentada, a direção depende do movimento físico do celular. Ajuste apenas a ampliação da imagem para manter a mira alinhada.","In augmented reality, direction follows the phone's physical movement. Adjust image magnification only to keep the reticle aligned.","En realidad aumentada, la dirección depende del movimiento físico del móvil. Ajusta solo la ampliación para mantener la mira alineada."],
["Mira curta: 1,5–1,6× · média: 1,9× · longa: 3,5×","Low scope: 1.5–1.6× · medium: 1.9× · high: 3.5×","Mira corta: 1,5–1,6× · media: 1,9× · larga: 3,5×"],
["Salvar ajustes","Save settings","Guardar ajustes"],
["Salvar e testar no treino","Save and test in training","Guardar y probar en entrenamiento"],
["Ajustes salvos neste aparelho.","Settings saved on this device.","Ajustes guardados en este dispositivo."],
["Ajustes aplicados apenas nesta sessão.","Settings applied for this session only.","Ajustes aplicados solo en esta sesión."],
["=Personalizar controles","Customize controls","Personalizar controles"],
["=Modo de jogo","Game mode","Modo de juego"],
["=Câmera AR","AR camera","Cámara AR"],
["=Orientação","Orientation","Orientación"],
["=Horizontal","Landscape","Horizontal"],
["=Vertical","Portrait","Vertical"],
["=Arraste os botões na prévia para mudar a posição.","Drag the buttons in the preview to change their position.","Arrastra los botones en la vista previa para cambiar su posición."],
["=Prévia dos controles","Controls preview","Vista previa de controles"],
["=Controle selecionado","Selected control","Control seleccionado"],
["=Tamanho","Size","Tamaño"],
["=Opacidade","Opacity","Opacidad"],
["=Restaurar botão","Reset button","Restaurar botón"],
["=Restaurar layout","Reset layout","Restaurar diseño"],
["=Salvar controles","Save controls","Guardar controles"],
["=Alguns botões estão sobrepostos. Afaste-os para facilitar o toque.","Some buttons overlap. Move them apart for easier tapping.","Algunos botones se superponen. Sepáralos para facilitar el toque."],
["=Controles salvos neste aparelho.","Controls saved on this device.","Controles guardados en este dispositivo."],
["=Controles aplicados apenas nesta sessão.","Controls applied for this session only.","Controles aplicados solo durante esta sesión."],
["=Atirar","Fire","Disparar"],
["=ELIMINAÇÃO","ELIMINATION","ELIMINACIÓN"],
["=ACERTO CRÍTICO","CRITICAL HIT","IMPACTO CRÍTICO"],
["=Seu desempenho","Your performance","Tu rendimiento"],
["=Seu desempenho na rodada","Your round performance","Tu rendimiento en la ronda"],
["=Disparos","Shots","Disparos"],
["=Acertos","Hits","Aciertos"],
["=Vida final","Final health","Vida final"],
["=Placar da partida","Match scoreboard","Marcador de partida"],
["=Jogar novamente","Play again","Volver a jugar"],
["=Áudio e vibração", "Audio and vibration", "Audio y vibración"],
["=Volume dos efeitos", "Effects volume", "Volumen de efectos"],
["=Disparos, recargas e outros sons do jogo.", "Shots, reloads and other game sounds.", "Disparos, recargas y otros sonidos del juego."],
["=Testar áudio", "Test audio", "Probar audio"],
["=Sons dos botões", "Button sounds", "Sonidos de botones"],
["=Feedback sonoro ao tocar nos menus.", "Sound feedback when tapping menus.", "Respuesta sonora al tocar los menús."],
["=Vibração do jogo", "Game vibration", "Vibración del juego"],
["=Feedback tátil nos eventos da partida.", "Haptic feedback during match events.", "Respuesta háptica durante los eventos de la partida."],
["=Testar vibração", "Test vibration", "Probar vibración"],
["=Este navegador pode não oferecer vibração. Teste também no aplicativo instalado.", "This browser may not support vibration. Also test in the installed app.", "Este navegador puede no admitir vibración. Prueba también en la aplicación instalada."],
["=Restaurar padrão", "Restore defaults", "Restaurar valores"],
["=Concluído", "Done", "Listo"],
["=Preferências salvas neste aparelho.", "Settings saved on this device.", "Preferencias guardadas en este dispositivo."],
["=Preferências aplicadas apenas nesta sessão.", "Settings applied for this session only.", "Preferencias aplicadas solo durante esta sesión."],
["=Teste de áudio reproduzido.", "Audio test played.", "Prueba de audio reproducida."],
["=Áudio indisponível neste dispositivo.", "Audio unavailable on this device.", "Audio no disponible en este dispositivo."],
["=Pedido de vibração enviado.", "Vibration request sent.", "Solicitud de vibración enviada."],
["=Vibração indisponível neste dispositivo.", "Vibration unavailable on this device.", "Vibración no disponible en este dispositivo."],
["Carregando arsenal 3D…", "Loading 3D arsenal…", "Cargando arsenal 3D…"],
["Não consegui carregar o arsenal 3D.", "Unable to load the 3D arsenal.", "No se pudo cargar el arsenal 3D."],
["Volte ao menu e tente novamente. Se necessário, recarregue a página.", "Return to the menu and try again. Reload the page if needed.", "Vuelve al menú e inténtalo de nuevo. Recarga la página si es necesario."],
["Cor do perfil", "Profile color", "Color del perfil"],
["Escolha uma cor para seu perfil. A identificação na câmera será configurada na sala.", "Choose a profile color. Camera identification is configured in the lobby.", "Elige un color para tu perfil. La identificación por cámara se configura en la sala."],
["Tom de pele dos braços", "Arm skin tone", "Tono de piel de los brazos"],
["Apelido, cidade e cor do perfil", "Nickname, city and profile color", "Apodo, ciudad y color del perfil"],
["Identificação na câmera", "Camera identification", "Identificación por cámara"],
["Escolha a cor da camiseta dos outros jogadores. Use cores diferentes e boa iluminação. O tom de pele é opcional e apenas visual.", "Choose the other players' shirt colors. Use different colors and good lighting. Skin tone is optional and visual only.", "Elige el color de camiseta de los demás jugadores. Usa colores distintos y buena iluminación. El tono de piel es opcional y solo visual."],
["Escolher cor da camiseta", "Select shirt color", "Elegir color de camiseta"],
["Cor da camiseta do jogador", "Player shirt color", "Color de camiseta del jugador"],
["Tom de pele opcional", "Optional skin tone", "Tono de piel opcional"],
["Confirmar cores", "Confirm colors", "Confirmar colores"],
["Alterar cores", "Change colors", "Cambiar colores"],
["Cores confirmadas", "Colors confirmed", "Colores confirmados"],
["Aguardando confirmação das cores", "Waiting for color confirmation", "Esperando confirmación de colores"],
["=Aliado", "Teammate", "Aliado"],
["=Adversário", "Opponent", "Rival"],
["Escolha uma cor de camiseta diferente para cada jogador.", "Choose a different shirt color for each player.", "Elige un color de camiseta diferente para cada jugador."],
["Atualize o jogo e tente novamente.", "Update the game and try again.", "Actualiza el juego e inténtalo de nuevo."],
["Peça ao dono da sala para atualizar o jogo.", "Ask the room host to update the game.", "Pide al anfitrión que actualice el juego."],
["Na sala, escolha a cor da camiseta dos outros jogadores. Todos devem confirmar antes de jogar. Use camisetas de cores diferentes e boa iluminação.", "In the lobby, choose the other players' shirt colors. Everyone must confirm before playing. Use different shirt colors and good lighting.", "En la sala, elige el color de camiseta de los demás jugadores. Todos deben confirmar antes de jugar. Usa camisetas de colores distintos y buena iluminación."],
["=Rosa", "Pink", "Rosa"],
["=Ciano", "Cyan", "Cian"],
["=Marrom", "Brown", "Marrón"],
["=Cinza", "Gray", "Gris"],
["=Tom 1", "Tone 1", "Tono 1"],
["=Tom 2", "Tone 2", "Tono 2"],
["=Tom 3", "Tone 3", "Tono 3"],
["=Tom 4", "Tone 4", "Tono 4"],
["Escolha como jogar","Choose how to play","Elige cómo jugar"],
["Combate virtual contra robôs","Virtual combat against bots","Combate virtual contra robots"],
["Câmera do celular","Phone camera","Cámara del celular"],
["Realidade aumentada no mundo real","Augmented reality in the real world","Realidad aumentada en el mundo real"],
["=Jogar","Play","Jugar"],
["Escolha seu modo · sem criar conta","Choose your mode · no account needed","Elige tu modo · sin crear cuenta"],
["Escolha seu modo de jogo","Choose your game mode","Elige tu modo de juego"],
["e escolha como jogar. O apelido você cria depois.","and choose how to play. Pick a nickname later.","y elige cómo jugar. El apodo lo creas después."],

// ---- telas: perfil, início, sala
['Toque para começar','Tap to start','Toca para empezar'],['Criar perfil','Create profile','Crear perfil'],['Editar perfil','Edit profile','Editar perfil'],['=Criar','Create','Crear'],['=Editar','Edit','Editar'],['=perfil','profile','perfil'],['=Cartei','Wal','Carte'],['=ra','let','ra'],
['Salvar alterações','Save changes','Guardar cambios'],['Perfil salvo neste celular','Profile saved on this phone','Perfil guardado en este celular'],
['Apelido','Nickname','Apodo'],['Ex.: Lobo','e.g. Wolf','Ej.: Lobo'],['Cor da camiseta','Shirt color','Color de la camiseta'],
['Escolha a cor que você está vestindo. A câmera usa essa cor para identificar quem foi atingido.','Pick the color you are wearing. The camera uses it to tell who was hit.','Elige el color que llevas puesto. La cámara usa ese color para saber a quién le dieron.'],
['Braços do personagem','Character arms','Brazos del personaje'],['Masculino','Male','Masculino'],['Feminino','Female','Femenino'],['Tom de pele','Skin tone','Tono de piel'],
['Vermelho','Red','Rojo'],['Azul','Blue','Azul'],['Verde','Green','Verde'],['Amarelo','Yellow','Amarillo'],['Laranja','Orange','Naranja'],['Roxo','Purple','Morado'],['Branco','White','Blanco'],['Preto','Black','Negro'],['=Cor','Color','Color'],
['O apelido precisa ter pelo menos 2 letras.','Your nickname needs at least 2 letters.','El apodo necesita al menos 2 letras.'],['Digite seu apelido.','Type your nickname.','Escribe tu apodo.'],
['Realidade aumentada','Augmented reality','Realidad aumentada'],['2 a 10 jogadores','2 to 10 players','2 a 10 jugadores'],['2 a 4 jogadores','2 to 4 players','2 a 4 jugadores'],
['Partidas','Matches','Partidas'],['Vitórias','Wins','Victorias'],['Abates','Kills','Bajas'],['Precisão','Accuracy','Precisión'],
['Criar sala','Create room','Crear sala'],['ou entre com código','or join with a code','o entra con un código'],['=Código','Code','Código'],['Código da sala','Room code','Código de la sala'],
['Entrar com o código','Join with the code','Entrar con el código'],['=Entrar','Join','Entrar'],['Treino solo','Solo training','Entrenamiento solo'],['Sem internet','No internet','Sin internet'],
['Instalar o app no celular','Install the app on your phone','Instalar la app en el celular'],['Instalar o app','Install the app','Instalar la app'],['Instalar no iPhone','Install on iPhone','Instalar en iPhone'],
['Como jogar','How to play','Cómo jugar'],
// ---- tela do jogador logado, instalar o app e tela deitada
['Seu perfil','Your profile','Tu perfil'],['Foto do perfil','Profile photo','Foto de perfil'],['Editar perfil e foto','Edit profile and photo','Editar perfil y foto'],['Escolher foto do perfil','Choose profile photo','Elegir foto de perfil'],['Aparece no seu perfil. Fica salva só neste celular.','Shows on your profile. Saved only on this phone.','Aparece en tu perfil. Se guarda solo en este celular.'],['Escolher foto','Choose photo','Elegir foto'],['Trocar foto','Change photo','Cambiar foto'],['=Remover','Remove','Quitar'],['Não foi possível abrir essa imagem. Tente outra foto.','Could not open this image. Try another photo.','No se pudo abrir esta imagen. Prueba otra foto.'],

['De volta ao combate','Back in action','De vuelta al combate'],
['Nível','Level','Nivel'],
['=Recruta','Recruit','Recluta'],
['=Soldado','Soldier','Soldado'],
['=Cabo','Corporal','Cabo'],
['=Sargento','Sergeant','Sargento'],
['=Subtenente','Warrant Officer','Suboficial'],
['=Tenente','Lieutenant','Teniente'],
['=Capitão','Captain','Capitán'],
['=Major','Major','Mayor'],
['=Coronel','Colonel','Coronel'],
['=General','General','General'],
['Conta conectada','Account connected','Cuenta conectada'],
['Partida rápida contra robôs','Quick match vs. bots','Partida rápida contra robots'],
['Modos de jogo','Game modes','Modos de juego'],
['Neewhonor no seu celular','Neewhonor on your phone','Neewhonor en tu celular'],
['Instale o app','Install the app','Instala la app'],
['Melhor experiência com o app instalado.','Best experience with the app installed.','Mejor experiencia con la app instalada.'],
['Tela cheia, sem barra do navegador','Full screen, no browser bar','Pantalla completa, sin barra del navegador'],
['Abre direto da tela inicial','Opens straight from your home screen','Se abre directo desde la pantalla de inicio'],
['Tela deitada na hora de jogar','Landscape screen when you play','Pantalla horizontal al jugar'],
['Aviso quando alguém entra na sala','Alert when someone joins your room','Aviso cuando alguien entra a tu sala'],
['Instalar agora','Install now','Instalar ahora'],
['Já instalei','I already installed it','Ya la instalé'],
['Abra no navegador do celular','Open it in your phone browser','Ábrelo en el navegador del celular'],
['Computador','Computer','Computadora'],
['Toque em ⋯ (ou ⋮) no canto da tela.','Tap ⋯ (or ⋮) in the corner of the screen.','Toca ⋯ (o ⋮) en la esquina de la pantalla.'],
['Escolha "Abrir no navegador" (Safari ou Chrome).','Choose "Open in browser" (Safari or Chrome).','Elige "Abrir en el navegador" (Safari o Chrome).'],
['No navegador, toque de novo em Instalar o app.','In the browser, tap Install the app again.','En el navegador, toca de nuevo Instalar la app.'],
['Toque no botão Compartilhar','Tap the Share button','Toca el botón Compartir'],
['ao lado da barra de endereço, no alto.','next to the address bar, at the top.','junto a la barra de direcciones, arriba.'],
['na barra do Safari (se não aparecer, toque em ⋯ antes).',"in the Safari bar (if you don't see it, tap ⋯ first).",'en la barra de Safari (si no aparece, toca ⋯ antes).'],
['Role a lista e toque em','Scroll the list and tap','Desliza la lista y toca'],
['"Adicionar à Tela de Início".','"Add to Home Screen".','"Agregar a inicio".'],
['Toque em "Adicionar" e abra o Neewhonor pelo ícone na tela inicial.','Tap "Add" and open Neewhonor from the icon on your home screen.','Toca "Agregar" y abre Neewhonor desde el ícono en la pantalla de inicio.'],
['Toque no menu ⋮ no canto de cima do navegador.','Tap the ⋮ menu at the top corner of the browser.','Toca el menú ⋮ en la esquina superior del navegador.'],
['Toque em "Instalar app" ou "Adicionar à tela inicial".','Tap "Install app" or "Add to Home screen".','Toca "Instalar app" o "Agregar a la pantalla principal".'],
['Confirme em "Instalar" e abra o Neewhonor pelo ícone.','Confirm with "Install" and open Neewhonor from its icon.','Confirma con "Instalar" y abre Neewhonor desde el ícono.'],
['Clique no ícone de instalar na barra de endereço do navegador.','Click the install icon in the browser address bar.','Haz clic en el ícono de instalar en la barra de direcciones.'],
['Confirme em "Instalar".','Confirm with "Install".','Confirma con "Instalar".'],
['Pronto! Abra o Neewhonor pelo ícone na tela inicial.','Done! Open Neewhonor from the icon on your home screen.','¡Listo! Abre Neewhonor desde el ícono en la pantalla de inicio.'],
['Vire o celular de lado','Turn your phone sideways','Gira el celular de lado'],
['O jogo fica melhor com a tela deitada. Se a tela não girar, desligue o bloqueio de rotação na Central de Controle.',"The game plays better in landscape. If the screen won't rotate, turn off Rotation Lock in Control Center.",'El juego se ve mejor en horizontal. Si la pantalla no gira, desactiva el bloqueo de rotación en el Centro de control.'],
['O jogo fica melhor com a tela deitada.','The game plays better in landscape.','El juego se ve mejor en horizontal.'],
['Virar a tela','Rotate the screen','Girar la pantalla'],
['Para continuar, coloque o celular na horizontal.','To continue, turn your phone sideways.','Para continuar, gira el móvil en horizontal.'],
['Para continuar, vire o celular. Se necessário, desative o bloqueio de rotação na Central de Controle.','To continue, turn your phone sideways. If needed, turn off Rotation Lock in Control Center.','Para continuar, gira el móvil. Si es necesario, desactiva el bloqueo de rotación en el Centro de control.'],
['Gire o celular de lado.','Turn your phone sideways.','Gira el celular de lado.'],
// ---- tutoriais em vídeo (narração em português, legendas em português)
['Tutoriais em vídeo','Video tutorials','Tutoriales en video'],['=6 vídeos','6 videos (PT)','6 videos (PT)'],['Partida com aposta','Wager match','Partida con apuesta'],['X1 valendo NeewCoins, do pote ao prêmio','1v1 for NeewCoins, from pot to prize','1 contra 1 por NeewCoins, del bote al premio'],['Como jogar (resumo)','How to play (summary)','Cómo jugar (resumen)'],['Próximo tutorial','Next tutorial','Siguiente tutorial'],
['Primeira partida em 1 minuto, sem conta','First match in 1 minute, no account','Primera partida en 1 minuto, sin cuenta'],['Crie seu perfil','Create your profile','Crea tu perfil'],['Jogue agora','Play now','Juega ahora'],['Apelido, cidade e cor da camiseta','Nickname, city and shirt color','Apodo, ciudad y color de camiseta'],
['Crie uma sala','Create a room','Crea una sala'],['Código, WhatsApp e regras da partida','Code, WhatsApp and match rules','Código, WhatsApp y reglas de la partida'],['Modo câmera','Camera mode','Modo cámara'],['Realidade aumentada: mire em pessoas','Augmented reality: aim at people','Realidad aumentada: apunta a personas'],
['Controles, posturas e pulo','Controls, stances and jump','Controles, posturas y salto'],['Entendi','Got it','Entendido'],['Cancelar','Cancel','Cancelar'],['=Voltar','Back','Volver'],['Carregando…','Loading…','Cargando…'],
['Aponte a câmera para o adversário e atire. Cada pessoa deve selecionar a cor da camiseta que está vestindo: é assim que o jogo sabe quem foi atingido.','Point the camera at your opponent and shoot. Everyone must select the shirt color they are wearing: that is how the game knows who was hit.','Apunta la cámara al rival y dispara. Cada persona debe elegir el color de la camiseta que lleva: así el juego sabe a quién le dieron.'],
['Crie uma sala e mande o código, ou entre com o código de um amigo. De 2 a 10 jogadores.','Create a room and send the code, or join with a friend\'s code. 2 to 10 players.','Crea una sala y envía el código, o entra con el código de un amigo. De 2 a 10 jugadores.'],
['Crie uma sala e mande o código, ou entre com o código de um amigo. De 2 a 4 jogadores.','Create a room and send the code, or join with a friend\'s code. 2 to 4 players.','Crea una sala y envía el código, o entra con el código de un amigo. De 2 a 4 jugadores.'],
['Copiar convite','Copy invite','Copiar invitación'],['Copiar código','Copy code','Copiar código'],['Convite copiado','Invite copied','Invitación copiada'],
['Chamar no WhatsApp','Invite on WhatsApp','Invitar por WhatsApp'],
['JOGAR AGORA','PLAY NOW','JUGAR AHORA'],
['Ranking, missões e passe','Ranking, missions and pass','Ranking, misiones y pase'],['=Ranking','Ranking','Ranking'],['=Missões','Missions','Misiones'],['=Passe','Pass','Pase'],['=Skins','Skins','Skins'],['=Temporada','Season','Temporada'],
['Cidade','City','Ciudad'],['(para o ranking da sua cidade)','(for your city ranking)','(para el ranking de tu ciudad)'],['Ex.: Recife','e.g. Recife','Ej.: Recife'],
['Entre para participar','Sign in to take part','Entra para participar'],['Entrar ou criar conta','Sign in or create account','Entrar o crear cuenta'],
['O ranking, as missões, o passe e as skins ficam na sua conta NEEWHONOR. Entre com seu e-mail para começar a somar pontos nas partidas online.','Ranking, missions, pass and skins live in your NEEWHONOR account. Sign in with your e-mail to start scoring points in online matches.','El ranking, las misiones, el pase y los skins están en tu cuenta NEEWHONOR. Entra con tu correo para empezar a sumar puntos en partidas en línea.'],
['Ranking da semana','Weekly ranking','Ranking de la semana'],['Minha cidade','My city','Mi ciudad'],['=Brasil','Brazil','Brasil'],
['Zera toda segunda-feira. Partida online: 5 pontos, vitória +30, cada abate +10.','Resets every Monday. Online match: 5 points, win +30, each kill +10.','Se reinicia cada lunes. Partida en línea: 5 puntos, victoria +30, cada derribo +10.'],
['Coloque sua cidade no perfil (Editar) para ver o ranking dela.','Add your city to your profile (Edit) to see its ranking.','Agrega tu ciudad al perfil (Editar) para ver su ranking.'],
['Ninguém pontuou ainda esta semana. Jogue uma partida online e seja o primeiro.','Nobody has scored this week yet. Play an online match and be the first.','Nadie ha puntuado esta semana. Juega una partida en línea y sé el primero.'],
['Missões de hoje','Today\'s missions','Misiones de hoy'],
['Vença 2 partidas','Win 2 matches','Gana 2 partidas'],['Jogue 3 partidas online','Play 3 online matches','Juega 3 partidas en línea'],['Derrube 8 adversários','Take down 8 opponents','Derriba 8 rivales'],['Derrube 2 com o rifle','Take down 2 with the rifle','Derriba 2 con el rifle'],['Compartilhe um clipe','Share a clip','Comparte un clip'],['Vença 1 partida','Win 1 match','Gana 1 partida'],
['=Recebido','Claimed','Recibido'],['Prêmio recebido','Reward claimed','Premio recibido'],
['Torneio de fim de semana','Weekend tournament','Torneo de fin de semana'],['Torneios com prêmio fixo pago pela NEEWHONOR chegam na próxima atualização.','Tournaments with a fixed prize paid by NEEWHONOR arrive in the next update.','Los torneos con premio fijo pagado por NEEWHONOR llegan en la próxima actualización.'],
['termina em','ends on','termina el'],['Cada partida online dá XP (os mesmos pontos do ranking).','Each online match gives XP (same points as the ranking).','Cada partida en línea da XP (los mismos puntos del ranking).'],
['Passe premium ativo','Premium pass active','Pase premium activo'],['Passe premium','Premium pass','Pase premium'],['O premium libera as skins Camuflada (nível 10), Neon (20) e Ouro (30) e mais moedas a cada nível.','Premium unlocks the Camo (level 10), Neon (20) and Gold (30) skins plus more coins every level.','El premium libera los skins Camuflado (nivel 10), Neón (20) y Oro (30) y más monedas en cada nivel.'],
['=Grátis','Free','Gratis'],['=Premium','Premium','Premium'],['Comprar o passe premium','Buy the premium pass','Comprar el pase premium'],['=Comprar','Buy','Comprar'],['Não deu certo','It did not work','No funcionó'],
['Skins de arma','Weapon skins','Skins de arma'],
['=Original','Original','Original'],['=Usar','Use','Usar'],['=Em uso','In use','En uso'],['5 amigos convidados','5 invited friends','5 amigos invitados'],['Comprar skin','Buy skin','Comprar skin'],['Skin comprada','Skin bought','Skin comprado'],
['=Camuflada','Camo','Camuflado'],['=Ouro','Gold','Oro'],['=Recrutador','Recruiter','Reclutador'],['pontos no ranking','ranking points','puntos en el ranking'],['Desafio contra robôs · sem criar conta','Challenge vs. bots · no account needed','Desafío contra robots · sin crear cuenta'],
['Primeira vez aqui? Toque em','First time here? Tap','¿Primera vez aquí? Toca'],['e derrube 5 robôs. O apelido você cria depois.','and take down 5 bots. You can pick a nickname later.','y derriba 5 robots. El apodo lo creas después.'],
['Crie seu apelido para jogar com amigos.','Create a nickname to play with friends.','Crea tu apodo para jugar con amigos.'],
['Desafiar um amigo de verdade','Challenge a real friend','Desafiar a un amigo de verdad'],['Desafio: derrube','Challenge: take down','Desafío: derriba'],['DESAFIO COMPLETO!','CHALLENGE COMPLETE!','¡DESAFÍO COMPLETADO!'],
['Você derrubou','You took down','Derribaste'],['robôs. Agora chame um amigo para um duelo de verdade.','bots. Now call a friend for a real duel.','robots. Ahora llama a un amigo para un duelo de verdad.'],['Desafio contra robôs','Challenge vs. bots','Desafío contra robots'],
['=Fácil','Easy','Fácil'],['=Normal','Normal','Normal'],['=Difícil','Hard','Difícil'],
['Convide e ganhe','Invite and earn','Invita y gana'],
['Você e seu amigo ganham NX quando ele terminar a primeira partida online.','You and your friend earn NX when they finish their first online match.','Tú y tu amigo ganan NX cuando él termine su primera partida en línea.'],
['NX quando ele terminar a primeira partida online. NX servem para munição e skins e não podem ser sacados nem apostados.','NX when they finish their first online match. NX are for ammo and skins and cannot be withdrawn or bet.','NX cuando él termine su primera partida en línea. Los NX sirven para munición y skins y no se pueden retirar ni apostar.'],
['Você e seu amigo ganham','You and your friend earn','Tú y tu amigo ganan'],
['Entre na sua conta para ganhar NX por cada amigo que entrar.','Sign in to earn NX for each friend who joins.','Entra a tu cuenta para ganar NX por cada amigo que entre.'],
['Renovam à meia-noite. O prêmio é em NX, para munição e skins.','They reset at midnight. Rewards are NX for ammo and skins.','Se renuevan a medianoche. El premio es en NX, para munición y skins.'],
['Mudam a pintura de todas as suas armas. Compre com NX (usados primeiro) ou NeewCoin.','They repaint all your weapons. Buy with NX (used first) or NeewCoin.','Cambian la pintura de todas tus armas. Compra con NX (se usan primero) o NeewCoin.'],
['Seus NX são usados primeiro; o resto sai da carteira NeewCoin.','Your NX are used first; the rest comes from your NeewCoin wallet.','Tus NX se usan primero; el resto sale de la cartera NeewCoin.'],
['Carteira NX','NX wallet','Cartera NX'],['=Torneios','Tournaments','Torneos'],['Nenhum torneio marcado agora. Quando abrir, ele aparece aqui com o prêmio e a data.','No tournament scheduled right now. When one opens, it shows up here with the prize and date.','No hay torneos ahora. Cuando abra uno, aparece aquí con el premio y la fecha.'],
['prêmio','prize','premio'],['NC para o campeão','NC for the champion','NC para el campeón'],['inscritos','signed up','inscritos'],['Em andamento','In progress','En curso'],['Encerrado','Finished','Terminado'],['campeão','champion','campeón'],
['Sua partida está liberada. Crie uma sala, chame seu adversário pelo WhatsApp e grave o clipe do resultado.','Your match is ready. Create a room, call your opponent on WhatsApp and record the result clip.','Tu partida está lista. Crea una sala, llama a tu rival por WhatsApp y graba el clip del resultado.'],
['Cancelar inscrição','Cancel sign-up','Cancelar inscripción'],['=Lotado','Full','Lleno'],['Inscrever-se grátis','Sign up for free','Inscribirse gratis'],['Inscrição feita','Signed up','Inscripción hecha'],
['Inscrição grátis. Para receber o prêmio é preciso ter a verificação 18+ da carteira aprovada.','Free sign-up. To receive the prize you need the wallet 18+ verification approved.','Inscripción gratis. Para recibir el premio necesitas la verificación 18+ de la cartera aprobada.'],
['=Final','Final','Final'],['=Semifinal','Semifinal','Semifinal'],['=Quartas','Quarterfinals','Cuartos'],['Ganhos em convites, missões e no passe. Servem para munição e skins. Não podem ser sacados nem apostados.','Earned from invites, missions and the pass. For ammo and skins. Cannot be withdrawn or bet.','Ganados en invitaciones, misiones y el pase. Sirven para munición y skins. No se pueden retirar ni apostar.'],
['Tiros impossíveis (precisão perfeita, abates demais) não contam no ranking. Contas com trapaça são bloqueadas e perdem o saldo de prêmios.','Impossible shots (perfect accuracy, too many kills) do not count for the ranking. Cheating accounts are blocked and lose their prize balance.','Disparos imposibles (precisión perfecta, demasiadas bajas) no cuentan en el ranking. Las cuentas con trampa se bloquean y pierden el saldo de premios.'],['Apostas só para maiores de 18 anos com a conta verificada.','Bets only for verified accounts aged 18+.','Apuestas solo para mayores de 18 años con la cuenta verificada.'],
['=Jogo responsável','Responsible gaming','Juego responsable'],['Defina quanto pode depositar por dia ou pause sua conta.','Set how much you can deposit per day or pause your account.','Define cuánto puedes depositar por día o pausa tu cuenta.'],['Limite por dia (NC)','Daily limit (NC)','Límite por día (NC)'],['Pausar 7 dias','Pause 7 days','Pausar 7 días'],['=30 dias','30 days','30 días'],['=90 dias','90 days','90 días'],['Limite por dia: ','Daily limit: ','Límite por día: '],['NC (usado hoje: ','NC (used today: ','NC (usado hoy: '],['Sem limite de depósito por dia.','No daily deposit limit.','Sin límite de depósito por día.'],['Conta em pausa até ','Account paused until ','Cuenta en pausa hasta '],[': sem depósitos nem apostas.',': no deposits or bets.',': sin depósitos ni apuestas.'],['Baixar o limite vale na hora. Para subir ou tirar, espere 24 h. A pausa não pode ser desfeita antes do fim.','Lowering the limit applies right away. To raise or remove it, wait 24 h. A pause cannot be undone before it ends.','Bajar el límite vale al instante. Para subirlo o quitarlo, espera 24 h. La pausa no se puede deshacer antes del final.'],['=Limite salvo','Limit saved','Límite guardado'],['=Conta em pausa','Account paused','Cuenta en pausa'],['Pausar a conta por ','Pause the account for ','¿Pausar la cuenta por '],['Durante a pausa você não consegue depositar nem apostar. Saques continuam liberados. A pausa não pode ser cancelada antes do fim.','While paused you cannot deposit or bet. Withdrawals stay available. The pause cannot be cancelled before it ends.','Durante la pausa no puedes depositar ni apostar. Los retiros siguen disponibles. La pausa no se puede cancelar antes del final.'],['=Pausar','Pause','Pausar'],['Sua conta está em pausa até ','Your account is paused until ','Tu cuenta está en pausa hasta '],['Seu limite por dia é ','Your daily limit is ','Tu límite por día es '],['NC e você já usou ','NC and you already used ','NC y ya usaste '],['pagos aos jogadores nos últimos 7 dias','paid to players in the last 7 days','pagados a los jugadores en los últimos 7 días'],['saque em média em ','average withdrawal in ','retiro promedio en '],['Jogo limpo: como conferimos as partidas','Fair play: how we check matches','Juego limpio: cómo revisamos las partidas'],['=Jogo limpo','Fair play','Juego limpio'],['Toda partida com aposta é conferida: os dois lados informam o resultado e o dinheiro só sai quando eles batem. Se discordarem, o pote fica guardado e a equipe analisa.','Every wagered match is checked: both sides report the result and money only moves when they match. If they disagree, the pot is held and the team reviews it.','Cada partida con apuesta se revisa: ambos lados informan el resultado y el dinero solo sale cuando coinciden. Si no coinciden, el pozo queda guardado y el equipo lo analiza.'],['Você tem 15 minutos depois da partida para contestar o resultado e mandar o clipe. Enquanto isso, o prêmio contestado não pode ser sacado.','You have 15 minutes after the match to contest the result and send the clip. Meanwhile, the contested prize cannot be withdrawn.','Tienes 15 minutos después de la partida para impugnar el resultado y enviar el clip. Mientras tanto, el premio impugnado no se puede retirar.'],['Partida verificada: os dois lados confirmaram o resultado','Verified match: both sides confirmed the result','Partida verificada: ambos lados confirmaron el resultado'],['Contestar resultado (15 min)','Contest result (15 min)','Impugnar resultado (15 min)'],['O que aconteceu? Ex.: ele saiu da área de jogo','What happened? E.g. they left the play area','¿Qué pasó? Ej.: salió del área de juego'],['Enviar meu clipe junto','Send my clip too','Enviar mi clip también'],['Enviar contestação','Send contest','Enviar impugnación'],['Contestação enviada. O prêmio fica preso até a equipe decidir.','Contest sent. The prize stays held until the team decides.','Impugnación enviada. El premio queda retenido hasta que el equipo decida.'],['=Pedido recebido','Request received','Solicitud recibida'],['=Verificação 18+','18+ verification','Verificación 18+'],['=Pix enviado','Pix sent','Pix enviado'],['=aguardando','waiting','esperando'],['meta: até 24 h','goal: within 24 h','meta: hasta 24 h'],['Os jogadores informaram resultados diferentes. O pote ficou guardado para análise.','The players reported different results. The pot is held for review.','Los jugadores informaron resultados distintos. El pozo quedó guardado para revisión.'],['=Abrir carteira','Open wallet','Abrir cartera'],
['Convite: você ganhou','Invite: you earned','Invitación: ganaste'],['Enviar convite no WhatsApp','Send invite on WhatsApp','Enviar invitación por WhatsApp'],['Link copiado','Link copied','Enlace copiado'],['Seu link','Your link','Tu enlace'],


['Chame seus amigos para jogar com você.','Call your friends to play with you.','Llama a tus amigos para jugar contigo.'],
['Bora jogar NEEWHONOR comigo? Tiro de verdade pela câmera do celular:','Want to play NEEWHONOR with me? Real shooting through your phone camera:','¿Jugamos NEEWHONOR? Disparos de verdad con la cámara del celular:'],
['amigos entraram','friends joined','amigos entraron'],['já jogaram','already played','ya jugaron'],['de 5 para a skin Recrutador','of 5 for the Recruiter skin','de 5 para el skin Reclutador'],['Te desafiei no NEEWHONOR! Toque no link para entrar na minha sala','I challenged you on NEEWHONOR! Tap the link to join my room','¡Te desafié en NEEWHONOR! Toca el enlace para entrar a mi sala'],
['Você foi chamado para a sala','You were invited to room','Te invitaron a la sala'],['Escolha um apelido para entrar.','Pick a nickname to join.','Elige un apodo para entrar.'],
['Compartilhar vitória','Share victory','Compartir victoria'],['Compartilhar e pedir revanche','Share and ask for a rematch','Compartir y pedir revancha'],['Compartilhar clipe','Share clip','Compartir clip'],['Salvar vídeo','Save video','Guardar video'],['Vídeo salvo','Video saved','Video guardado'],
['▶ seu clipe','▶ your clip','▶ tu clip'],['Gravar clipe: ligado','Record clip: on','Grabar clip: activado'],['Gravar clipe: desligado','Record clip: off','Grabar clip: desactivado'],
['Joguei NEEWHONOR, tiro de verdade pela câmera. Vem me enfrentar:','I played NEEWHONOR, real shooting through the camera. Come face me:','Jugué NEEWHONOR, disparos de verdad con la cámara. Ven a enfrentarme:'],['Código copiado','Code copied','Código copiado'],['Copie manualmente','Copy it manually','Cópialo manualmente'],
['Depois de enviar o convite, volte ao jogo e mantenha esta tela aberta para a sala continuar ativa.','After sending the invite, come back to the game and keep this screen open so the room stays active.','Después de enviar la invitación, vuelve al juego y deja esta pantalla abierta para que la sala siga activa.'],
['Aguardando o dono da sala iniciar a partida.','Waiting for the room owner to start the match.','Esperando a que el dueño de la sala inicie la partida.'],
['Jogadores','Players','Jugadores'],['Dono (você)','Owner (you)','Dueño (tú)'],['=Dono','Owner','Dueño'],['=Você','You','Tú'],
['Arma inicial','Starting weapon','Arma inicial'],['Sobre a troca de armas','About switching weapons','Sobre el cambio de armas'],
['Escolha a arma com que você quer começar. Você pode trocar de arma durante a partida.','Choose the weapon you want to start with. You can switch weapons during the match.','Elige el arma con la que quieres empezar. Puedes cambiar de arma durante la partida.'],
['Pistola','Pistol','Pistola'],['PISTOLA','PISTOL','PISTOLA'],['Fuzil','Assault rifle','Fusil'],['FUZIL','ASSAULT RIFLE','FUSIL'],
['Equilibrada','Balanced','Equilibrada'],
['Pistola Auto','Machine pistol','Pistola automática'],['PISTOLA AUTO','MACHINE PISTOL','PISTOLA AUTOMÁTICA'],['Submetralhadora','Submachine gun','Subfusil'],['SUBMETRALHADORA','SUBMACHINE GUN','SUBFUSIL'],['Carabina','Carbine','Carabina'],['CARABINA','CARBINE','CARABINA'],
['Automática, rajada muito rápida','Automatic, very fast bursts','Automática, ráfaga muy rápida'],['Submetralhadora, tiro muito rápido','Submachine gun, very fast fire','Subfusil, disparo muy rápido'],['Mira holográfica, tiro rápido','Holographic sight, fast fire','Mira holográfica, disparo rápido'],
['tiros/min','rounds/min','disparos/min'],['=NOVA','NEW','NUEVA'],['Arma anterior','Previous weapon','Arma anterior'],['Próxima arma','Next weapon','Siguiente arma'],['Automático','Automatic','Automático'],['Mira óptica, longo alcance','Optical scope, long range','Mira óptica, largo alcance'],['Dano','Damage','Daño'],['Pente','Magazine','Cargador'],
['=Modo','Mode','Modo'],['Todos contra todos','Free for all','Todos contra todos'],['Equipes 2×2','Teams 2×2','Equipos 2×2'],['Equipes 2x2','Teams 2x2','Equipos 2x2'],['Equipes','Teams','Equipos'],['Tamanho das equipes','Team size','Tamaño de los equipos'],
['Modalidade','Format','Modalidad'],['Por tempo','Timed','Por tiempo'],['Melhor de 3','Best of 3','Mejor de 3'],['melhor de 3','best of 3','mejor de 3'],['3 partidas: quem vencer 2 leva a rodada.','3 matches: whoever wins 2 takes the round.','3 partidas: quien gane 2 se lleva la ronda.'],
['Tempo de cada partida','Time per match','Tiempo de cada partida'],['Duração','Duration','Duración'],
['Aguardando jogadores','Waiting for players','Esperando jugadores'],['Aguardando o dono iniciar','Waiting for the owner to start','Esperando a que el dueño inicie'],['Aguardando 4 jogadores','Waiting for 4 players','Esperando 4 jugadores'],['Aguardando 2 jogadores','Waiting for 2 players','Esperando 2 jugadores'],['=Aguardando','Waiting','Esperando'],
['Equipes precisam de 4, 6, 8 ou 10 jogadores','Teams need 4, 6, 8 or 10 players','Los equipos necesitan 4, 6, 8 o 10 jugadores'],['Iniciar partida','Start match','Iniciar partida'],['Jogador entrou','Player joined','Jugador entró'],['Agora não','Not now','Ahora no'],['Um jogador','A player','Un jugador'],
['Sair da sala?','Leave the room?','¿Salir de la sala?'],['Sair da sala','Leave room','Salir de la sala'],['Ao sair, você encerra a sala.','If you leave, the room closes.','Si sales, la sala se cierra.'],['Você vai voltar ao início.','You will go back to the start.','Volverás al inicio.'],
['Criando sala…','Creating room…','Creando sala…'],['Procurando a sala','Looking for room','Buscando la sala'],['Digite o código de 4 letras.','Type the 4-letter code.','Escribe el código de 4 letras.'],
['não encontrada. Confira o código e peça para quem criou a sala deixar o jogo aberto na tela.','not found. Check the code and ask whoever created the room to keep the game open on screen.','no encontrada. Revisa el código y pide a quien creó la sala que deje el juego abierto en pantalla.'],
['Não foi possível carregar a rede. Verifique a internet.','Could not load the network. Check your internet.','No se pudo cargar la red. Revisa tu internet.'],['A conexão com o dono da sala caiu.','The connection to the room owner dropped.','Se perdió la conexión con el dueño de la sala.'],
['A partida já começou.','The match has already started.','La partida ya empezó.'],['Sala cheia (máx. 10).','Room full (max. 10).','Sala llena (máx. 10).'],['Sala cheia (máx. 4).','Room full (max. 4).','Sala llena (máx. 4).'],['Reconectando…','Reconnecting…','Reconectando…'],
['Bora jogar Neewhonor! Entre na sala','Let\'s play Neewhonor! Join room','¡Vamos a jugar Neewhonor! Entra en la sala'],
// ---- partida
['Abrindo a câmera…','Opening the camera…','Abriendo la cámara…'],['Carregando detector de pessoas…','Loading person detector…','Cargando detector de personas…'],['Na primeira vez pode levar alguns segundos.','The first time it may take a few seconds.','La primera vez puede tardar unos segundos.'],
['Sem acesso à câmera.','No camera access.','Sin acceso a la cámara.'],['Permita a câmera e abra o jogo por um link https.','Allow the camera and open the game from an https link.','Permite la cámara y abre el juego con un enlace https.'],['Falha ao carregar o detector.','Failed to load the detector.','No se pudo cargar el detector.'],
['Treino: aponte para uma pessoa e atire','Training: aim at a person and shoot','Entrenamiento: apunta a una persona y dispara'],['=Treino','Training','Entrenamiento'],
['FOGO','FIRE','FUEGO'],['=Mapa','Map','Mapa'],['Escolha o mapa','Choose the map','Elige el mapa'],['=Voltar','Back','Volver'],['PULAR','JUMP','SALTAR'],['ABAIXAR','CROUCH','AGACHAR'],['DEITAR','PRONE','TUMBARSE'],['LEVANTAR','STAND UP','LEVANTARSE'],['=Pular','Jump','Saltar'],['=Abaixar, deitar ou levantar','Crouch, go prone or stand up','Agacharse, tumbarse o levantarse'],['MIRA','AIM','APUNTAR'],['GRANADA','GRENADE','GRANADA'],['FALAR','TALK','HABLAR'],['LOJA','SHOP','TIENDA'],['=Loja','Shop','Tienda'],['Segure para falar','Hold to talk','Mantén para hablar'],
['=Mira','Aim','Apuntar'],['=Granada','Grenade','Granada'],['=Recarregar','Reload','Recargar'],['=Pausar','Pause','Pausar'],['=Pausado','Paused','En pausa'],['=Menu','Menu','Menú'],
['Sair da partida','Leave match','Salir de la partida'],['A partida continua para os outros.','The match goes on for the others.','La partida sigue para los demás.'],
['Sem munição — recarregue','Out of ammo — reload','Sin munición — recarga'],['Recarregando…','Reloading…','Recargando…'],['Sem granadas','No grenades','Sin granadas'],['Granada lançada!','Grenade thrown!','¡Granada lanzada!'],
['VOCÊ CAIU','YOU\'RE DOWN','CAÍSTE'],['Você está fora desta rodada','You are out of this round','Estás fuera de esta ronda'],['derrubou','took down','derribó'],['explodiu','blew up','hizo explotar a'],['=saiu','left','salió'],['saiu','left','salió'],
['carregadores','magazines','cargadores'],['carregador','magazine','cargador'],['granadas','grenades','granadas'],['=granada','grenade','granada'],['+1 granada','+1 grenade','+1 granada'],
['Caixa de munição','Ammo box','Caja de munición'],['no chão — atire nela!','on the ground — shoot it!','en el suelo — ¡dispárale!'],['Atire na caixa para pegar munição','Shoot the box to grab ammo','Dispara a la caja para tomar munición'],['pegou a caixa','grabbed the box','tomó la caja'],['Caixa de munição de','Ammo box from','Caja de munición de'],
['O rádio funciona nas partidas online','Radio works in online matches','La radio funciona en las partidas en línea'],['Permita o microfone para falar','Allow the microphone to talk','Permite el micrófono para hablar'],['falando','talking','hablando'],
['VITÓRIA','VICTORY','VICTORIA'],['DERROTA','DEFEAT','DERROTA'],['EMPATE','DRAW','EMPATE'],['PARTIDA','MATCH','PARTIDA'],['Partida','Match','Partida'],['começou!','started!','¡empezó!'],
['Voltar à sala','Back to room','Volver a la sala'],['Placar final','Final score','Marcador final'],['Placar','Score','Marcador'],['próxima partida em','next match in','próxima partida en'],
['jogadores','players','jugadores'],['=caiu','down','caído'],['abates','kills','bajas'],
['A partida começou!','The match started!','¡La partida empezó!'],['entrou na sala','joined room','entró en la sala'],['Volte ao jogo para iniciar a partida.','Come back to the game to start the match.','Vuelve al juego para iniciar la partida.'],['Volte ao jogo: o dono da sala iniciou.','Come back to the game: the room owner started.','Vuelve al juego: el dueño de la sala inició.'],['=Alguém','Someone','Alguien'],
['App instalado!','App installed!','¡App instalada!'],
['1. Toque no botão Compartilhar (o quadrado com a seta para cima) na barra do Safari.','1. Tap the Share button (the square with the up arrow) in the Safari bar.','1. Toca el botón Compartir (el cuadrado con la flecha hacia arriba) en la barra de Safari.'],
['2. Escolha "Adicionar à Tela de Início".','2. Choose "Add to Home Screen".','2. Elige "Agregar a inicio".'],['3. Abra o Neewhonor pelo ícone. Assim ele também pode mandar notificações.','3. Open Neewhonor from the icon. That way it can also send notifications.','3. Abre Neewhonor desde el ícono. Así también puede enviar notificaciones.'],
['Abra o menu do navegador (⋮) e toque em "Instalar app" ou "Adicionar à tela inicial".','Open the browser menu (⋮) and tap "Install app" or "Add to Home screen".','Abre el menú del navegador (⋮) y toca "Instalar app" o "Agregar a la pantalla principal".'],
// ---- Arena 3D (sem câmera)
['Calma sob pressão. Enxerga longe e não perde a linha de tiro.','Calm under pressure. Sees far and never loses the line of fire.','Calma bajo presión. Ve lejos y no pierde la línea de tiro.'],['Some no escuro e aparece onde ninguém espera.','Vanishes in the dark and shows up where nobody expects.','Desaparece en la oscuridad y aparece donde nadie lo espera.'],['Muralha da equipe. Segura a posição até o fim.','The team\'s wall. Holds the position to the end.','La muralla del equipo. Mantiene la posición hasta el final.'],['Entra primeiro, rápida e sem medo.','Goes in first, fast and fearless.','Entra primero, rápida y sin miedo.'],['Reflexo de sobra e mira que não treme.','Lightning reflexes and an aim that never shakes.','Reflejos de sobra y una puntería que no tiembla.'],['=Sentinela Lunar','Lunar Sentinel','Centinela Lunar'],['=Vanguarda Sombria','Shadow Vanguard','Vanguardia Sombría'],['=Vanguarda Obsidiana','Obsidian Vanguard','Vanguardia Obsidiana'],['=Vanguarda Brasa','Ember Vanguard','Vanguardia Brasa'],['=Vanguarda Neon','Neon Vanguard','Vanguardia Neón'],
['Treino na Arena 3D','Arena 3D training','Entrenamiento en la Arena 3D'],['Sem câmera','No camera','Sin cámara'],['Cenário','Setting','Escenario'],['Personagem','Character','Personaje'],['=Câmera','Camera','Cámara'],['Arena 3D','3D Arena','Arena 3D'],
['Mapa 3D, sem câmera: ande com o dedo esquerdo e mire com o direito. Apostas na Arena chegam em breve.','3D map, no camera: move with your left thumb and aim with your right. Wagers in the Arena are coming soon.','Mapa 3D, sin cámara: muévete con el pulgar izquierdo y apunta con el derecho. Las apuestas en la Arena llegan pronto.'],
['Partidas com aposta usam a câmera.','Wagered matches use the camera.','Las partidas con apuesta usan la cámara.'],
['Carregando a arena…','Loading the arena…','Cargando la arena…'],['Não consegui abrir a arena 3D.','Could not open the 3D arena.','No pude abrir la arena 3D.'],['Verifique a internet e tente de novo.','Check your internet and try again.','Revisa tu internet e inténtalo de nuevo.'],
['Cuidado: os alvos atiram de volta. Esconda-se atrás das coberturas!','Careful: the targets shoot back. Hide behind cover!','Cuidado: los objetivos disparan. ¡Escóndete detrás de las coberturas!'],['te acertou. Use as coberturas!','got you. Use cover!','te alcanzó. ¡Usa las coberturas!'],
['Treino na Arena: ande com o dedo esquerdo, mire com o direito','Arena training: move with your left thumb, aim with your right','Entrenamiento en la Arena: muévete con el pulgar izquierdo, apunta con el derecho'],
['Dica: deite o celular para ver mais','Tip: turn your phone sideways to see more','Consejo: gira el celular de lado para ver más'],['Alvo derrubado!','Target down!','¡Objetivo derribado!'],
['no chão — vá até ela!','on the ground — walk over to it!','en el suelo — ¡ve hasta ella!'],['ANDAR','MOVE','MOVER'],
['Arena 3D: jogue sem câmera, num mapa virtual. Dedo esquerdo anda, dedo direito mira (arrastar o FOGO também mira). No computador: WASD, mouse e clique.','3D Arena: play without the camera, on a virtual map. Left thumb moves, right thumb aims (dragging FIRE aims too). On a computer: WASD, mouse and click.','Arena 3D: juega sin cámara, en un mapa virtual. El pulgar izquierdo mueve, el derecho apunta (arrastrar FUEGO también apunta). En la computadora: WASD, mouse y clic.'],
// ---- carteira, loja e apostas
['Carteira NeewCoin','NeewCoin wallet','Cartera NeewCoin'],["USDT enviado","USDT sent","USDT enviado"],["Carteira USDT (TRC20)","USDT wallet (TRC20)","Billetera USDT (TRC20)"],["Carteira USDT TRC20","USDT TRC20 wallet","Billetera USDT TRC20"],["Endereço TRC20 (começa com T)","TRC20 address (starts with T)","Dirección TRC20 (empieza con T)"],["Saque em USDT: ","USDT withdrawal: ","Retiro en USDT: "],["Sacar em USDT","Withdraw in USDT","Retirar en USDT"],[" USDT, menos a taxa da rede"," USDT, minus the network fee"," USDT, menos la tarifa de la red"],["Saque pedido. O USDT chega em até 1 dia útil.","Withdrawal requested. USDT arrives within 1 business day.","Retiro solicitado. El USDT llega en hasta 1 día hábil."],["Copiar valor","Copy amount","Copiar monto"],["Valor copiado","Amount copied","Monto copiado"],["QR Code do endereço USDT","USDT address QR code","Código QR de la dirección USDT"],["O saldo entra sozinho depois da confirmação na rede, em alguns minutos.","Your balance updates by itself after network confirmation, in a few minutes.","El saldo entra solo tras la confirmación en la red, en unos minutos."],["Você recebe cerca de ","You receive about ","Recibes cerca de "],['=Sacar','Withdraw','Retirar'],['Para sacar, verifique sua conta uma vez. O Pix só é pago para o titular desta conta.','To withdraw, verify your account once. Pix is only paid to the holder of this account.','Para retirar, verifica tu cuenta una vez. El Pix solo se paga al titular de esta cuenta.'],['Nome completo (como no documento)','Full name (as on your ID)','Nombre completo (como en el documento)'],['Celular com DDD','Mobile with area code','Celular con código de área'],['Data de nascimento','Date of birth','Fecha de nacimiento'],['Tenho 18 anos ou mais e os dados são meus.','I am 18 or older and this data is mine.','Tengo 18 años o más y los datos son míos.'],['Verificar conta','Verify account','Verificar cuenta'],['Confirme que tem 18 anos ou mais.','Confirm you are 18 or older.','Confirma que tienes 18 años o más.'],['Conta verificada','Account verified','Cuenta verificada'],['Verificação recusada: ','Verification rejected: ','Verificación rechazada: '],['Titular: ','Holder: ','Titular: '],['Para trocar a chave, confirme com o código que enviamos ao seu e-mail.','To change the key, confirm with the code we email you.','Para cambiar la clave, confirma con el código que enviamos a tu correo.'],['Cadastre a chave Pix que vai receber os saques. Ela precisa estar no seu nome.','Add the Pix key that will receive withdrawals. It must be in your name.','Registra la clave Pix que recibirá los retiros. Debe estar a tu nombre.'],['Tipo de chave','Key type','Tipo de clave'],['Chave aleatória','Random key','Clave aleatoria'],['Código do e-mail','Email code','Código del correo'],['Salvar chave Pix','Save Pix key','Guardar clave Pix'],['Confirmar troca','Confirm change','Confirmar cambio'],['Enviar código para o e-mail','Send code to email','Enviar código al correo'],['Digite a chave Pix.','Enter the Pix key.','Escribe la clave Pix.'],['Código enviado para ','Code sent to ','Código enviado a '],['Chave Pix salva','Pix key saved','Clave Pix guardada'],['Trocar chave','Change key','Cambiar clave'],['Chave Pix (','Pix key (','Clave Pix ('],['Saques ficam disponíveis quando o dinheiro real estiver ligado.','Withdrawals are available once real money is on.','Los retiros estarán disponibles cuando el dinero real esté activado.'],['Disponível para saque: ','Available to withdraw: ','Disponible para retirar: '],['Bônus e moedas de teste não saem.','Bonus and test coins cannot be withdrawn.','Los bonos y monedas de prueba no se retiran.'],['Por segurança, os saques voltam ','For security, withdrawals resume ','Por seguridad, los retiros vuelven '],[', 24 h depois da troca da chave.',', 24 h after the key change.',', 24 h después del cambio de clave.'],['Você recebe cerca de R$ ','You receive about R$ ','Recibes cerca de R$ '],['Sacar por Pix','Withdraw via Pix','Retirar por Pix'],['Quantas NeewCoins sacar','How many NeewCoins to withdraw','Cuántas NeewCoins retirar'],['Digite quantas NeewCoins quer sacar.','Enter how many NeewCoins to withdraw.','Escribe cuántas NeewCoins quieres retirar.'],['Saque pedido. O Pix cai em até 1 dia útil.','Withdrawal requested. Pix arrives within 1 business day.','Retiro solicitado. El Pix llega en hasta 1 día hábil.'],['Saque cancelado','Withdrawal cancelled','Retiro cancelado'],['Saque devolvido','Withdrawal returned','Retiro devuelto'],['=Saque','Withdrawal','Retiro'],['=Em análise','Under review','En revisión'],['=Pago','Paid','Pagado'],['=Recusado','Rejected','Rechazado'],['=Cancelado','Cancelled','Cancelado'],['Mínimo ','Minimum ','Mínimo '],['Criar conta / Entrar','Sign up / Sign in','Crear cuenta / Entrar'],['=Sem conta','No account','Sin cuenta'],['Criar conta ou entrar','Sign up or sign in','Crear cuenta o entrar'],['Primeira vez? Digite seu e-mail: a conta é criada na hora, sem senha.','First time? Enter your email: your account is created right away, no password.','¿Primera vez? Escribe tu correo: la cuenta se crea al instante, sin contraseña.'],['1 NeewCoin = 1 dólar','1 NeewCoin = 1 dollar','1 NeewCoin = 1 dólar'],['Saldo em dólares (1 NC = US$ 1)','Balance in dollars (1 NC = US$ 1)','Saldo en dólares (1 NC = US$ 1)'],
['A carteira ainda está sendo ligada no servidor. Enquanto isso, o jogo continua funcionando sem apostas.','The wallet is still being set up on the server. Meanwhile the game keeps working without bets.','La cartera aún se está activando en el servidor. Mientras tanto, el juego sigue funcionando sin apuestas.'],
['Sua conta guarda a carteira e funciona em qualquer celular.','Your account keeps the wallet and works on any phone.','Tu cuenta guarda la cartera y funciona en cualquier celular.'],
['E-mail','Email','Correo'],['voce@email.com','you@email.com','tu@email.com'],['Receber link de acesso','Get sign-in link','Recibir enlace de acceso'],
['Enviamos um link de acesso para o seu e-mail. Abra o e-mail neste celular e toque no link para entrar.','We sent a sign-in link to your email. Open the email on this phone and tap the link to sign in.','Enviamos un enlace de acceso a tu correo. Abre el correo en este celular y toca el enlace para entrar.'],
['Se o e-mail trouxer um código, digite aqui','If the email has a code, type it here','Si el correo trae un código, escríbelo aquí'],['Digite o código que chegou no e-mail.','Type the code from the email.','Escribe el código que llegó al correo.'],['Digite um e-mail válido.','Type a valid email.','Escribe un correo válido.'],['Link enviado para','Link sent to','Enlace enviado a'],
['Sair da conta?','Sign out?','¿Cerrar sesión?'],['Sair da conta','Sign out','Cerrar sesión'],['Seu saldo continua guardado na conta.','Your balance stays saved in your account.','Tu saldo sigue guardado en la cuenta.'],['=Sair','Leave','Salir'],
['Bônus diário','Daily bonus','Bono diario'],['=Ajuste','Adjustment','Ajuste'],['Bônus recebido!','Bonus received!','¡Bono recibido!'],['=Bônus','Bonus','Bono'],['Bônus +','Bonus +','Bono +'],['Recompensa','Reward','Recompensa'],
['Depositar','Deposit','Depositar'],['Depósito','Deposit','Depósito'],['Quantas NeewCoins','How many NeewCoins','Cuántas NeewCoins'],['Digite quantas NeewCoins você quer.','Type how many NeewCoins you want.','Escribe cuántas NeewCoins quieres.'],
['Forma de pagamento','Payment method','Forma de pago'],['Cartão','Card','Tarjeta'],['cartão','card','tarjeta'],['=Abrir','Open','Abrir'],['Pague R$','Pay R$','Paga R$'],['dólar do dia a R$','today\'s dollar at R$','dólar del día a R$'],
['Copiar código Pix','Copy Pix code','Copiar código Pix'],['Aguardando o pagamento…','Waiting for payment…','Esperando el pago…'],['Simular pagamento (teste)','Simulate payment (test)','Simular pago (prueba)'],['Pix recebido!','Pix received!','¡Pix recibido!'],['Este Pix expirou. Gere outro.','This Pix expired. Create a new one.','Este Pix expiró. Genera otro.'],['Pagamento em conferência…','Payment under review…','Pago en revisión…'],['Código Pix copiado','Pix code copied','Código Pix copiado'],['Copiar endereço','Copy address','Copiar dirección'],['Endereço copiado','Address copied','Dirección copiada'],
['Envie exatamente','Send exactly','Envía exactamente'],['pela rede TRON (TRC20)','on the TRON network (TRC20)','por la red TRON (TRC20)'],['modo de teste','test mode','modo de prueba'],
['Use só a rede TRC20: outra rede ou outra moeda faz o depósito se perder. O saldo entra depois da confirmação.','Use only the TRC20 network: another network or coin will lose the deposit. The balance arrives after confirmation.','Usa solo la red TRC20: otra red u otra moneda hace que el depósito se pierda. El saldo entra después de la confirmación.'],
['Pagamento cancelado.','Payment canceled.','Pago cancelado.'],['Pagamento recebido. O saldo aparece em instantes.','Payment received. The balance shows up in a moment.','Pago recibido. El saldo aparece en unos instantes.'],['pagamento','payment','pago'],
['Moedas de teste, sem valor em dinheiro','Test coins, no cash value','Monedas de prueba, sin valor en dinero'],['=Em breve','Coming soon','Próximamente'],
['Extrato','Statement','Movimientos'],['Sem movimentações ainda.','No transactions yet.','Sin movimientos todavía.'],['=Compra','Purchase','Compra'],['Devolução','Refund','Devolución'],['=Prêmio','Prize','Premio'],['=Aposta','Bet','Apuesta'],
['Comprado · saldo','Bought · balance','Comprado · saldo'],['Carteira indisponível.','Wallet unavailable.','Cartera no disponible.'],['Erro no servidor.','Server error.','Error del servidor.'],
['Aposta em NeewCoin','NeewCoin bet','Apuesta en NeewCoin'],['Sem aposta','No bet','Sin apuesta'],['Valor da aposta','Bet amount','Monto de la apuesta'],['Digite o valor da aposta.','Type the bet amount.','Escribe el monto de la apuesta.'],
['Valor total do pote','Total pot','Valor total del bote'],['Entrada por jogador','Entry per player','Entrada por jugador'],['Cada jogador vale a entrada. Quem elimina leva.','Each player is worth the entry. Whoever eliminates takes it.','Cada jugador vale la entrada. Quien elimina se la lleva.'],['=Valor','Amount','Valor'],
['Abrir aposta?','Open bet?','¿Abrir apuesta?'],['Abrir aposta','Open bet','Abrir apuesta'],['Pagar e abrir','Pay and open','Pagar y abrir'],['Aposta aberta','Bet open','Apuesta abierta'],['Aposta completa.','Bet complete.','Apuesta completa.'],
['Participar da aposta?','Join the bet?','¿Participar en la apuesta?'],['Pagar e participar','Pay and join','Pagar y participar'],['NC e participar','NC and join','NC y participar'],['=Pagar','Pay','Pagar'],['Pago! Aguarde o dono iniciar.','Paid! Wait for the owner to start.','¡Pagado! Espera a que el dueño inicie.'],
['Pago. Aguardando o dono iniciar','Paid. Waiting for the owner to start','Pagado. Esperando a que el dueño inicie'],['Pague para participar','Pay to join','Paga para participar'],['falta pagar','still to pay','falta pagar'],
['Entre na carteira','Open your wallet','Entra en la cartera'],['Abrir carteira','Open wallet','Abrir cartera'],['Para abrir uma aposta, entre na sua conta NeewCoin.','To open a bet, sign in to your NeewCoin account.','Para abrir una apuesta, entra en tu cuenta NeewCoin.'],['Para participar da aposta, entre na sua conta NeewCoin.','To join the bet, sign in to your NeewCoin account.','Para participar en la apuesta, entra en tu cuenta NeewCoin.'],
['Saldo insuficiente','Insufficient balance','Saldo insuficiente'],['Sua parte é','Your share is','Tu parte es'],['NC e seu saldo é','NC and your balance is','NC y tu saldo es'],['Você precisa de','You need','Necesitas'],['NC e tem','NC and you have','NC y tienes'],
['Sua parte (','Your share (','Tu parte ('],['NC) sai da carteira agora e fica guardada até o fim. Se a partida não começar, volta para você.','NC) leaves your wallet now and is held until the end. If the match does not start, it comes back to you.','NC) sale de la cartera ahora y queda guardada hasta el final. Si la partida no empieza, vuelve a ti.'],
['NC saem da sua carteira agora e ficam guardados até o fim. Se a partida não começar, você recebe de volta.','NC leave your wallet now and are held until the end. If the match does not start, you get them back.','NC salen de tu cartera ahora y quedan guardados hasta el final. Si la partida no empieza, te los devuelven.'],
['Entrada de','Entry of','Entrada de'],['NC por jogador. Quem eliminar alguém leva','NC per player. Whoever eliminates someone takes','NC por jugador. Quien elimine a alguien se lleva'],['fica com a NEEWHONOR). Quem não cair recupera os seus','goes to NEEWHONOR). Whoever is not taken down gets back their','se queda NEEWHONOR). Quien no caiga recupera sus'],
['fica com a NEEWHONOR','goes to NEEWHONOR','se queda NEEWHONOR'],['=Pote','Pot','Bote'],['Pote','Pot','Bote'],['cada um paga','each pays','cada uno paga'],['prêmio','prize','premio'],['PRÊMIO','PRIZE','PREMIO'],['POTE','POT','BOTE'],['=Prêmio','Prize','Premio'],
['para cada um dos','for each of the','para cada uno de los'],['vencedores)','winners)','ganadores)'],['para o vencedor','for the winner','para el ganador'],['NC por eliminação','NC per elimination','NC por eliminación'],
['X1 é para 2 jogadores, e já tem','1v1 is for 2 players, and there are already','X1 es para 2 jugadores, y ya hay'],['e já tem','and there are already','y ya hay'],['na sala.','in the room.','en la sala.'],['=são','are','son'],['são','are','son'],
['NC na sua carteira','NC in your wallet','NC en tu cartera'],['Sem prêmio desta vez','No prize this time','Sin premio esta vez'],['Aposta anulada:','Bet voided:','Apuesta anulada:'],['NC devolvidos','NC refunded','NC devueltos'],
['O prêmio cai na carteira assim que o resultado for confirmado.','The prize goes to your wallet as soon as the result is confirmed.','El premio llega a la cartera en cuanto se confirme el resultado.'],
['Conferindo o resultado da aposta…','Checking the bet result…','Verificando el resultado de la apuesta…'],['Aguardando os outros confirmarem o resultado (','Waiting for the others to confirm the result (','Esperando a que los demás confirmen el resultado ('],
['Os jogadores informaram resultados diferentes. O pote ficou guardado para análise.','Players reported different results. The pot is held for review.','Los jugadores informaron resultados distintos. El bote quedó guardado para revisión.'],
['Não consegui enviar o resultado:','Could not send the result:','No pude enviar el resultado:'],['travada','locked','bloqueada'],['aberta','open','abierta'],['=contra','vs','contra'],['=sala','room','sala'],['Sala','Room','Sala'],
];
const LANGS = { pt: 'Português', en: 'English', es: 'Español' };
const LOCALE = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };
let lang = 'pt';
try { lang = localStorage.getItem('nh_lang') || ''; } catch (e) {}
if (!LANGS[lang]) { const n = (navigator.language || 'pt').slice(0, 2).toLowerCase(); lang = LANGS[n] ? n : (n === 'pt' ? 'pt' : 'en'); }

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = {}, frag = [];
for (const [pt, en, es] of D) { const tr = { en, es }; if (pt[0] === '=') whole[pt.slice(1)] = tr; else frag.push([pt, tr]); }
frag.sort((a, b) => b[0].length - a[0].length);
const fmap = Object.fromEntries(frag);
const RX = new RegExp('(?<![\\p{L}\\p{N}])(' + frag.map(f => esc(f[0])).join('|') + ')(?![\\p{L}\\p{N}])', 'gu');
function tr(s) {
  if (lang === 'pt' || !s || !/\p{L}/u.test(s)) return s;
  const k = s.trim(); if (whole[k]) return s.replace(k, whole[k][lang]); if (fmap[k]) return s.replace(k, fmap[k][lang]);
  return s.replace(RX, m => fmap[m] ? fmap[m][lang] : m);
}
// texto na tela
const SRC = new WeakMap(), OUT = new WeakMap(), ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const skip = el => el && (el.closest && el.closest('script,style,code,.notr,#feed .nm'));
function doText(n) {
  if (skip(n.parentElement)) return;
  if (OUT.get(n) !== n.data) SRC.set(n, n.data); // o jogo escreveu um texto novo
  const src = SRC.get(n); if (src == null) return; const o = tr(src); OUT.set(n, o); if (n.data !== o) n.data = o;
}
function doAttrs(el) {
  if (skip(el)) return;
  for (const a of ATTRS) { const v = el.getAttribute(a); if (v == null) continue; const key = '_i18n_' + a;
    if (el[key + 'o'] !== v) el[key] = v; const o = tr(el[key]); el[key + 'o'] = o; if (v !== o) el.setAttribute(a, o); }
}
function walk(root) {
  if (root.nodeType === 3) return doText(root);
  if (root.nodeType !== 1) return;
  doAttrs(root); const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n; while ((n = it.nextNode())) n.nodeType === 3 ? doText(n) : doAttrs(n);
}
const mo = new MutationObserver(list => { for (const m of list) {
  if (m.type === 'characterData') doText(m.target);
  else if (m.type === 'attributes') doAttrs(m.target);
  else m.addedNodes.forEach(walk);
} });
function start() { walk(document.body); mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS }); paint(); }
// seletor de idioma
function paint() {
  document.documentElement.lang = LOCALE[lang]; document.title = { pt: 'Neewhonor — tiro em realidade aumentada', en: 'Neewhonor — augmented reality shooter', es: 'Neewhonor — disparos en realidad aumentada' }[lang];
  document.querySelectorAll('.langbtn').forEach(b => { b.textContent = lang.toUpperCase(); b.setAttribute('aria-label', { pt: 'Idioma', en: 'Language', es: 'Idioma' }[lang]); });
  document.querySelectorAll('#langDlg [data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === lang));
  const h = document.querySelector('#langDlg h2'); if (h) h.textContent = { pt: 'Idioma', en: 'Language', es: 'Idioma' }[lang];
}
function setLang(l) {
  if (!LANGS[l]) return; lang = l; try { localStorage.setItem('nh_lang', l); } catch (e) {}
  walk(document.body); paint(); window.dispatchEvent(new CustomEvent('nhlang', { detail: l }));
}
function addButtons() {
  if (!document.getElementById('langDlg')) {
    const d = document.createElement('dialog'); d.id = 'langDlg'; d.className = 'notr';
    d.innerHTML = '<h2></h2><div class="langs">' + Object.entries(LANGS).map(([k, v]) => `<button type="button" data-l="${k}"><b>${k.toUpperCase()}</b> ${v}</button>`).join('') + '</div>';
    d.addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { setLang(b.dataset.l); d.close(); } else if (e.target === d) d.close(); });
    (document.getElementById('nhLayer') || document.body).appendChild(d);
  }
  document.querySelectorAll('.nh header .ajuda').forEach(a => { if (a.previousElementSibling && a.previousElementSibling.classList.contains('langbtn')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'langbtn notr'; b.onclick = () => { paint(); document.getElementById('langDlg').showModal(); };
    const wrap = document.createElement('div'); wrap.className = 'hbtns'; a.replaceWith(wrap); wrap.append(b, a); });
}
window.NHI18N = { tr, setLang, get lang() { return lang; }, get locale() { return LOCALE[lang]; } };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { addButtons(); start(); }); else { addButtons(); start(); }
})();
