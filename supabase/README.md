# Carteira NeewCoin: como ligar

O jogo funciona sem isto (a carteira aparece como "Em breve"). Para ligar:

## 1. Criar o projeto no Supabase
1. Crie uma conta em supabase.com e um projeto novo (região São Paulo).
2. Em **Project Settings → API**, copie a **Project URL** e a chave **anon public**.
3. Cole as duas em `config.js` (na raiz do repositório). A chave anon é pública por design.

## 2. Criar o banco e as funções
Opção A, automática (recomendada): no GitHub, em **Settings → Secrets and variables → Actions**, crie os secrets
`SUPABASE_ACCESS_TOKEN` (supabase.com/dashboard/account/tokens), `SUPABASE_PROJECT_REF` (o código do projeto, aparece na URL)
e `SUPABASE_DB_PASSWORD` (a senha do banco que você criou), e a variável `SUPABASE_ENABLED=true`.
Depois rode o workflow **Supabase** em **Actions**.

Opção B, manual: cole o conteúdo de `migrations/*.sql` no **SQL Editor** do Supabase, em ordem, e publique as funções com o
Supabase CLI (`supabase functions deploy`).

## 3. Login por e-mail
Em **Authentication → URL Configuration**, coloque `https://neewhonor.com` em Site URL e Redirect URLs.
Em **Authentication → Email Templates → Magic Link**, inclua `{{ .Token }}` no texto para o código de 6 dígitos funcionar.

**Apelido e conta:** jogar pelo "Jogar agora" e entrar em salas exige conta (e-mail + código). O apelido fica em `profiles.nick`,
é único (sem diferenciar maiúsculas, acentos e espaços) e o jogador troca uma vez sozinho. Outras trocas: painel admin, em Jogador > Trocar apelido.
O limite de e-mails por hora fica em **Authentication → Rate Limits**.

## 4. Pagamentos em modo de teste
Nada recebe dinheiro de verdade enquanto `settings.real_money = false` (padrão): as funções recusam chaves de produção.

| Meio | Conta de teste | Secrets |
|---|---|---|
| Cartão (Stripe) | dashboard.stripe.com, modo teste, chave `sk_test_...` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Pix (PeachPag) | peachpag.com, Integrações > API Peach, chave `peach_test_...` | `PEACH_API_KEY` (opcional: `PIX_MAX_BRL`, padrão 5000) |
| USDT TRC20 (NOWPayments) | account-sandbox.nowpayments.io | `CP_PUBLIC_KEY, CP_PRIVATE_KEY, CP_IPN_SECRET, CP_MERCHANT_ID |

Endereços de aviso (webhooks) para cadastrar em cada provedor:
- Stripe: `https://<projeto>.supabase.co/functions/v1/stripe-webhook` (evento `checkout.session.completed`)
- PeachPag: Integrações > Webhooks, evento `venda.paga`, endereço `https://<projeto>.supabase.co/functions/v1/pix-webhook`
- NOWPayments: já vai em cada cobrança (`usdt-webhook`)

## Regras (tabela `settings`)
- `rake` 0.20 = 20% da NEEWHONOR · `signup_bonus` 100 e `daily_bonus` 10 NeewCoins de teste
- `min_stake`/`max_stake` por jogador · `min_deposit`/`max_deposit`
- `real_money` só deve virar `true` depois de parecer jurídico, licença e aprovação dos provedores.

Preços da loja na tabela `items`. Disputas: `select admin_resolve('<id da partida>', '{"winner":0}')` ou `null` para devolver a todos.

## Saques (Pix manual)

O PeachPag não tem API para enviar Pix, então o admin paga cada saque à mão.

1. Veja a fila no SQL Editor: `select * from public.withdraw_queue;`
2. Pague o Pix (valor `brl`) para a `pix_key`. Antes de confirmar no banco, confira se o nome e o CPF do recebedor batem com `full_name` e `cpf`.
3. Registre: `select admin_withdraw_paid('<id>', '<id end-to-end do Pix>');`
4. Para recusar e devolver as moedas: `select admin_withdraw_reject('<id>', 'motivo');`
5. Para recusar uma verificação: `select admin_kyc_set('<user_id>', 'rejected', 'motivo');`

Regras: só sai saldo vindo de depósitos e prêmios (bônus e moedas de teste ficam), o jogador precisa de verificação
(nome, CPF válido e único, celular, 18+), a troca de chave Pix pede código do e-mail e bloqueia saques por 24 h.

## USDT TRC20 pela CoinPayments

Secrets no Supabase: `CP_PUBLIC_KEY`, `CP_PRIVATE_KEY`, `CP_IPN_SECRET`, `CP_MERCHANT_ID` (opcional `CP_USDT_CODE`, padrão `USDT.TRC20`).

Na CoinPayments: chave de API com create_transaction, get_tx_info, rates, balances, create_withdrawal e get_withdrawal_info
(auto_confirm desligado, sem restrição de IP). Em Configurações da conta > Configurações do comerciante, defina o IPN Secret
e use a URL `https://<projeto>.supabase.co/functions/v1/usdt-webhook`.

Depósito: `usdt-create` gera o endereço e o valor; o aviso IPN credita as NeewCoins. Saque: o jogador cadastra um endereço
TRC20 como chave de saque; no painel admin, "Enviar USDT pela CoinPayments" chama `usdt-payout`, a CoinPayments pede
confirmação por e-mail e o aviso IPN marca o saque como pago.


## E-mail com o resultado da verificação 18+

Aprovou ou recusou (no painel ou pela Didit), o jogador recebe um aviso no e-mail de cadastro, em PT, EN ou ES conforme o país.

1. Na Resend, crie uma chave só de envio para `mail.neewhonor.com` e salve como `RESEND_API_KEY` nos secrets do Supabase (opcional: `MAIL_FROM`).
2. Aplique `20270101210000_kyc_mail.sql` e publique a função `kyc-mail`.
3. Ligue: `update kyc_mail_control set enabled = true, url = 'https://<projeto>.supabase.co/functions/v1/kyc-mail';` (desligar: `enabled = false`).

Só decisões tomadas depois de ligar são avisadas. Envios: `select created_at, kind, status, error from kyc_mails order by created_at desc;`
A cota da Resend é a mesma dos códigos de login.


## Configurações do jogador na conta

`20270108000000_account_settings.sql` cria a tabela `account_settings` (foto, botões, sensibilidade e números do perfil) e as funções `settings_get` e `settings_set`.
Aplique antes de publicar a página. Sem ela, o jogo segue guardando no aparelho. Desfazer: `drop function settings_get(), settings_set(jsonb); drop table account_settings;`


## Enviar NC a um jogador (admin)

`20270110000000_admin_send.sql` cria a senha de segurança do admin e o envio por e-mail (aba "Enviar NC"). Aplique antes de publicar a página: depois dela, o ajuste antigo só tira NC.
A senha fica só como resumo bcrypt; 5 erros travam por 15 min; refazer sem saber a antiga para os envios por 24 h. Teste: `tools/admin/enviar.test.cjs`.
Desfazer: `drop function adm_send(uuid,uuid,text,numeric,boolean,text,text), adm_send_find(text), adm_send_info(), adm_pass_set(text,text), admin_pass_check(uuid,text), admin_person(); drop table admin_pass;` e recriar `adm_adjust` como em `20261218000400_admin.sql`.
