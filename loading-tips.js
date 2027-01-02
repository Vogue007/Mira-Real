// Dicas na tela de carregamento da arena. Uma por vez, em ordem sorteada, só com o que vale para o modo e para o aparelho.
// Os números e as teclas repetem as regras do jogo (index.html, arena.js e servidor): mudou lá, confira aqui.
const L = (pt, en, es) => ({ en, es })[window.NHI18N?.lang] || pt, EVERY = 6000;
// o: { heal, nade, run, slide, field: barreira ligada, pub: arena com servidor, team, one: uma vida só, ext: ms para extrair }; pc: tem mouse ou touchpad
export function tipsFor(o, pc) {
  const first = [], t = [];
  if (o.ext) first.push(L(`Depois da primeira eliminação, ${pc ? 'aperte X' : 'toque em Extrair'} e fique ${o.ext / 1000} s no círculo para sair com o que acumulou.`, `After your first elimination, ${pc ? 'press X' : 'tap Extract'} and stay ${o.ext / 1000} s in the circle to leave with what you hold.`, `Tras tu primera eliminación, ${pc ? 'pulsa X' : 'toca Extraer'} y quédate ${o.ext / 1000} s en el círculo para salir con lo acumulado.`),
    L('Durante a extração, atirar ou levar dano interrompe a contagem. Procure um lugar protegido antes de começar.', 'While extracting, shooting or taking damage stops the countdown. Find cover before you start.', 'Durante la extracción, disparar o recibir daño interrumpe la cuenta. Busca un lugar protegido antes de empezar.'));
  else if (o.one) first.push(L('Aqui você tem uma vida só. Procure cobertura antes de comprar briga.', 'You only have one life here. Find cover before picking a fight.', 'Aquí tienes una sola vida. Busca cobertura antes de pelear.'));
  if (o.team) t.push(L('No minimapa, os pontos brancos são seus companheiros de equipe.', 'On the minimap, the white dots are your teammates.', 'En el minimapa, los puntos blancos son tus compañeros de equipo.'));
  t.push(L('Mire na cabeça: o tiro tira muito mais vida do que no corpo.', 'Aim for the head: it takes far more life than a body shot.', 'Apunta a la cabeza: quita mucha más vida que un tiro al cuerpo.'),
    pc ? L('Aperte C para abaixar e de novo para deitar. Assim seus tiros espalham menos.', 'Press C to crouch and again to lie down. Your shots spread less that way.', 'Pulsa C para agacharte y otra vez para tumbarte. Así tus tiros se dispersan menos.')
      : L('Abaixe ou deite antes de atirar: assim seus tiros espalham menos.', 'Crouch or lie down before shooting: your shots spread less that way.', 'Agáchate o túmbate antes de disparar: así tus tiros se dispersan menos.'),
    L('Atirar andando ou pulando espalha os tiros. Pare um instante para acertar de longe.', 'Shooting while moving or jumping spreads your shots. Stop for a moment to hit from afar.', 'Disparar en movimiento o saltando dispersa los tiros. Detente un instante para acertar de lejos.'),
    pc ? L('Troque de arma com as teclas 1 a 6 ou com a roda do mouse. É mais rápido que recarregar.', 'Switch weapons with keys 1 to 6 or the mouse wheel. It is faster than reloading.', 'Cambia de arma con las teclas 1 a 6 o con la rueda del ratón. Es más rápido que recargar.')
      : L('Acabaram as balas no meio do confronto? Trocar de arma é mais rápido que recarregar.', 'Out of bullets mid-fight? Switching weapons is faster than reloading.', '¿Sin balas en pleno combate? Cambiar de arma es más rápido que recargar.'),
    pc ? L('Recarregue com R atrás de uma cobertura, nunca no meio do confronto.', 'Reload with R behind cover, never in the middle of a fight.', 'Recarga con R detrás de una cobertura, nunca en pleno combate.')
      : L('Recarregue atrás de uma cobertura, nunca no meio do confronto.', 'Reload behind cover, never in the middle of a fight.', 'Recarga detrás de una cobertura, nunca en pleno combate.'),
    L('Jogue com fones: dá para ouvir de que lado vêm os passos e os tiros.', 'Play with headphones: you can hear which side footsteps and shots come from.', 'Juega con auriculares: se oye de qué lado vienen los pasos y los disparos.'),
    L('O Rifle tem luneta: é a melhor escolha para alvos distantes.', 'The Rifle has a scope: it is the best choice for distant targets.', 'El Rifle tiene mira telescópica: es la mejor opción para objetivos lejanos.'),
    L('A mira está rápida ou lenta demais? Ajuste em Sensibilidade da mira, no menu de pausa.', 'Aim too fast or too slow? Adjust Aim sensitivity in the pause menu.', '¿La mira va muy rápida o muy lenta? Ajusta Sensibilidad de mira en el menú de pausa.'));
  t.push(pc ? L('Aperte V para trocar entre primeira e terceira pessoa. O jogo lembra a sua escolha.', 'Press V to switch between first and third person. The game remembers your choice.', 'Pulsa V para cambiar entre primera y tercera persona. El juego recuerda tu elección.')
    : L('O botão da câmera troca entre primeira e terceira pessoa. O jogo lembra a sua escolha.', 'The camera button switches between first and third person. The game remembers your choice.', 'El botón de la cámara cambia entre primera y tercera persona. El juego recuerda tu elección.'));
  if (o.nade) t.push(pc ? L('G lança a granada. Ela explode em 2 segundos, e uma parede protege da explosão.', 'G throws a grenade. It explodes in 2 seconds, and a wall protects from the blast.', 'G lanza la granada. Explota en 2 segundos, y una pared protege de la explosión.')
    : L('A granada explode em 2 segundos, e uma parede protege da explosão.', 'A grenade explodes in 2 seconds, and a wall protects from the blast.', 'La granada explota en 2 segundos, y una pared protege de la explosión.'));
  if (o.run) t.push(pc ? L('Segure Shift enquanto anda para a frente para correr.', 'Hold Shift while moving forward to run.', 'Mantén Shift mientras avanzas para correr.')
    : L('Para correr, leve o dedo esquerdo até a borda do círculo, para a frente.', 'To run, push your left thumb forward to the edge of the circle.', 'Para correr, lleva el pulgar izquierdo hacia adelante hasta el borde del círculo.'));
  if (o.run && o.slide) t.push(pc ? L('Correndo, aperte C para deslizar e chegar mais rápido na cobertura.', 'While running, press C to slide into cover faster.', 'Mientras corres, pulsa C para deslizarte y llegar antes a la cobertura.')
    : L('Correndo, toque no botão de abaixar para deslizar e chegar mais rápido na cobertura.', 'While running, tap the crouch button to slide into cover faster.', 'Mientras corres, toca el botón de agacharse para deslizarte y llegar antes a la cobertura.'));
  if (o.heal) t.push(pc ? L('Vida baixa? Aperte H em um lugar seguro. Atirar ou levar dano interrompe a recarga de vida.', 'Low on life? Press H somewhere safe. Shooting or taking damage stops the life recharge.', '¿Poca vida? Pulsa H en un lugar seguro. Disparar o recibir daño interrumpe la recarga de vida.')
    : L('Vida baixa? Toque na maleta verde em um lugar seguro. Atirar ou levar dano interrompe a recarga de vida.', 'Low on life? Tap the green case somewhere safe. Shooting or taking damage stops the life recharge.', '¿Poca vida? Toca el maletín verde en un lugar seguro. Disparar o recibir daño interrumpe la recarga de vida.'));
  if (o.pub) t.push(L('Quem cai deixa uma caixa de munição. Passe por cima dela para pegar carregadores e granadas.', 'Fallen players leave an ammo box. Walk over it to grab magazines and grenades.', 'Quien cae deja una caja de munición. Pasa por encima para tomar cargadores y granadas.'),
    L('O minimapa só mostra os adversários que estão à sua vista. Olhe também para os lados.', 'The minimap only shows opponents you can see. Check your sides too.', 'El minimapa solo muestra a los rivales que tienes a la vista. Mira también a los lados.'));
  if (o.field) t.push(L('A barreira não tira vida: ela empurra você para dentro. A seta abaixo do minimapa aponta para o centro.', 'The barrier does not hurt you: it pushes you inward. The arrow below the minimap points to the center.', 'La barrera no quita vida: te empuja hacia adentro. La flecha debajo del minimapa apunta al centro.'));
  if (pc) t.push(L('Sem mouse? As teclas Q e E também viram a câmera.', 'No mouse? The Q and E keys also turn the camera.', '¿Sin ratón? Las teclas Q y E también giran la cámara.'));
  for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; }
  return first.concat(t);
}
let timer = 0, last = '';
export function stop() { clearInterval(timer); timer = 0; const box = document.getElementById('loadTip'); if (box) box.hidden = true; }
export function start(o) {
  stop(); const box = document.getElementById('loadTip'); if (!box) return;
  const list = tipsFor(o, matchMedia('(pointer:fine)').matches), text = box.querySelector('span'); if (list.length > 1 && list[0] === last) list.push(list.shift()); // não repete a última do carregamento anterior
  box.querySelector('b').textContent = L('Dica', 'Tip', 'Consejo'); let i = 0;
  const show = () => { text.textContent = last = list[i++ % list.length]; text.style.animation = 'none'; void text.offsetWidth; text.style.animation = ''; };
  show(); box.hidden = false; timer = setInterval(show, EVERY);
}
