# Efeitos de combate (Effekseer)

O jogo toca os arquivos `assets/fx/*.efk` com o Effekseer 1.80.8 para WebGL (`assets/vendor/effekseer`), pelo módulo `combat-fx.js`.
Tudo aqui é gerado por código próprio: nenhuma imagem ou efeito de terceiros.

1. `python3 make_textures.py PASTA` cria `fire.png`, `smoke.png` e `atlas.png` (precisa de numpy, scipy e pillow).
2. `python3 make_effects.py PASTA` cria os projetos `.efkproj`. Eles abrem no editor do Effekseer, se quiser ajustar no visual.
3. Exportar para `.efk` pelo editor (File > Export) ou pela linha de comando, com o .NET 10 e uma cópia de https://github.com/effekseer/Effekseer:
   `dotnet build exportador -c Release -o out -p:Effekseer=/caminho/Effekseer` e depois `dotnet out/efktool.dll explosion.efkproj explosion.efk`
4. Copiar os `.efk` para `assets/fx/` e as imagens em webp (`fire_s.webp` é a de fogo em 512 px, para celulares com pouca memória).
5. Ao trocar qualquer arquivo, subir `VER` em `combat-fx.js`, o `?v=` de quem importa e a versão do `sw.js`.
