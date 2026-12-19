-- Carregadores das novas armas automáticas (Pistola Auto, Submetralhadora, Carabina) para comprar na partida.
insert into public.items(code,name,price) values
  ('mag_mpistol','Carregador de pistola automática',0.35),
  ('mag_smg','Carregador de submetralhadora',0.50),
  ('mag_carbine','Carregador de carabina',0.50)
on conflict (code) do nothing;
