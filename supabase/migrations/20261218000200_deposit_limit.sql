-- Limite por depósito: 1000 NC (o Pix ainda tem o teto de R$ 5.000 na função pix-create).
update public.settings set max_deposit = 1000;
