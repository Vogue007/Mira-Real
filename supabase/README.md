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

## 4. Pagamentos em modo de teste
Nada recebe dinheiro de verdade enquanto `settings.real_money = false` (padrão): as funções recusam chaves de produção.

| Meio | Conta de teste | Secrets |
|---|---|---|
| Cartão (Stripe) | dashboard.stripe.com, modo teste, chave `sk_test_...` | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Pix (PeachPag) | peachpag.com, Integrações > API Peach, chave `peach_test_...` | `PEACH_API_KEY` (opcional: `PIX_MAX_BRL`, padrão 5000) |
| USDT TRC20 (NOWPayments) | account-sandbox.nowpayments.io | `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `NOWPAYMENTS_SANDBOX=true` |

Endereços de aviso (webhooks) para cadastrar em cada provedor:
- Stripe: `https://<projeto>.supabase.co/functions/v1/stripe-webhook` (evento `checkout.session.completed`)
- PeachPag: Integrações > Webhooks, evento `venda.paga`, endereço `https://<projeto>.supabase.co/functions/v1/pix-webhook`
- NOWPayments: já vai em cada cobrança (`usdt-webhook`)

## Regras (tabela `settings`)
- `rake` 0.20 = 20% da NEEWHONOR · `signup_bonus` 100 e `daily_bonus` 10 NeewCoins de teste
- `min_stake`/`max_stake` por jogador · `min_deposit`/`max_deposit`
- `real_money` só deve virar `true` depois de parecer jurídico, licença e aprovação dos provedores.

Preços da loja na tabela `items`. Disputas: `select admin_resolve('<id da partida>', '{"winner":0}')` ou `null` para devolver a todos.
