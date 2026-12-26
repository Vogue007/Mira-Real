# NeewHonor — homologação da carteira e disputas

## Estado atual
- O jogo principal contém a carteira Supabase, ledger de partidas dobradas, escrow, RPCs de aposta, depósitos/saques e painel administrativo.
- A prévia Neewhonor-Teste é estática e desativa carteira e rede. Manter esse ambiente separado.
- A rede MQTT é controlada pelo cliente anfitrião. Relatos coincidentes não comprovam que o resultado é legítimo. Não habilitar dinheiro real nem abrir depósitos reais.
- Esta branch habilita X1 e equipes tanto na Arena 3D quanto na câmera do celular, somente sob flag explícita de homologação e saldo fictício. FFA por eliminação fica indisponível neste fluxo; não equivale a um prêmio único ao campeão.

## Homologação sem valor monetário
1. Criar/identificar um projeto Supabase exclusivamente de staging. Nunca reutilizar o ledger de teste em produção. Aplicar todas as migrations, inclusive a nova proteção. Manter settings.real_money=false. Publicar as Edge Functions apenas com credenciais sandbox; saques reais permanecem desativados.
2. Criar uma publicação de staging autenticada com config.js apontando somente para esse projeto e `wagerStaging: true`, sem alterar a prévia pública nem o domínio oficial. Testar login OTP em dois aparelhos e conferir o saldo em NC fictícios.
3. Testar a matriz abaixo e registrar IDs de partidas, lançamentos e resultado esperado/observado. Valores são apenas créditos fictícios.
4. Implementar autoridade de jogo no servidor: identidade autenticada por sessão, roster imutável, eventos validados, relógio e resultado de partida independentes do cliente, replay e trilha de auditoria. Para AR, definir evidência e mecanismos de verificação apropriados.
5. O servidor de jogo autenticado deverá publicar o resultado para uma operação de liquidação restrita, idempotente; resultados dos jogadores são apenas evidências. Desacordo, ausência de evidência e falha de integridade devem manter escrow em análise ou devolver conforme regras publicadas.
6. Antes de lançamento: enquadramento jurídico por território, aprovação contratual do PSP para este modelo, verificação de idade/identidade, limites, autoexclusão, segregação e reconciliação de fundos, política de contestação, testes antifraude e auditoria independente. Criar outro banco limpo para produção; não converter créditos de teste em dinheiro real.

## Matriz mínima de aceite
Assume-se comissão de 20% somente para este exemplo, conforme configuração padrão atual. Valores não determinam a política comercial final.

| Caso | Esperado |
|---|---|
| X1, duas contas, pote 100 NC | 50 NC reservados de cada conta; prêmio 80 NC ao vencedor; 20 NC para a plataforma |
| X1 com ambos no mesmo lado | Rejeitar início, sem alteração parcial de saldo/roster |
| 2v2, quatro contas, pote 200 NC | 50 NC por pessoa; 80 NC para cada vencedor; 40 NC para a plataforma |
| 2v2 com times 3/1 ou lado inválido | Rejeitar início atomicamente |
| Jogador insuficiente | Rejeitar reserva, sem débito |
| Dupla solicitação de entrada | Uma única reserva |
| Cancelamento antes de iniciar | Todos recebem a entrada de volta; sem taxa |
| Empate | Devolução integral |
| Resultado divergente | Escrow sem pagamento automático por concordância; disputa para análise |
| Resultado repetido | Sem novo prêmio ou nova comissão |
| Depósito sandbox duplicado | Somente um crédito após confirmação válida do provedor |
| Saque sandbox | Operação real recusada |
| Tentativa de criar partida com real_money=true | Recusar nova partida ainda não homologada |
| Sessão desconectada, abandono, expiração | Simular e verificar reembolso/análise sem saldo negativo |
| Alteração de pacote MQTT ou resultado pelo cliente | Demonstrar que o modelo atual precisa de árbitro autoritativo antes de uso real |

## Entrega desta branch
A migration adiciona uma barreira de novas apostas monetárias e valida lado 0/1 e tamanho equilibrado ao travar X1/equipes. Não altera partidas existentes, taxas, interface, nem publica o jogo. Esta proteção é intermediária e deverá ser substituída por um mecanismo de ativação controlado após a implementação e auditoria do árbitro. Os testes de integração ainda precisam ser executados em uma instância de staging, sem fundos reais.

## Decisões de produto confirmadas
- Brasil: PIX e outros meios já integrados; internacional: USDT TRC20 pelo provedor existente, condicionado à disponibilidade e à autorização por território. Não trocar o provedor. USDT não torna operação automaticamente autorizada no mundo todo.
- Modos: Arena 3D e câmera/AR do celular com a mesma carteira e regras de X1 e equipes.
- A moeda NC já é apresentada como 1 NC = US$ 1 quando monetária; nenhum saldo de teste tem valor. Preservar a configuração comercial existente até confirmar a cotação e o funcionamento dos meios de pagamento na homologação.

## Configuração da interface de homologação
Configurar **somente na publicação de staging** (não usar a URL atual sem confirmar que pertence a staging):
```js
window.NH_CONFIG = {
  supabaseUrl: 'https://SEU-PROJETO-STAGING.supabase.co',
  supabaseAnonKey: 'CHAVE-ANON-DO-STAGING',
  wagerStaging: true
};
```
O lobby de disputas permanece fechado sem a flag; abrir/entrar/iniciar requer conta autenticada e `wallet().real_money === false`. Na Arena 3D, a calibração por câmera não se aplica; no modo AR, todos devem confirmar as cores. O árbitro atual ainda é o anfitrião; isso não é seguro para operação monetária.

Repetir todos os casos X1 e equipes da matriz nos dois modos. Verificar no AR a calibração, a negação de início sem confirmação de cores, erros de câmera e iluminação; na Arena, mapa, colisões, posição e desconexão. Repetir em Android, iOS e desktop (Arena). Não tratar a validação de JS como teste de partidas ou de banco.

Teste de política local: `node --test tests/wager-staging.test.cjs` (4 testes aprovados nesta revisão).
