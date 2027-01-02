# Fila das roupas dos jogadores. Construir na raiz do repositório:
#   docker build -f tools/criador/servidor/Dockerfile -t nh-criador .
# Variáveis só no servidor, num arquivo fora do repositório com permissão 600 (ver iniciar.mjs). Não abre porta nenhuma.
FROM node:22-trixie-slim
WORKDIR /app/tools
COPY tools/criador/servidor/package.json ./package.json
RUN npm install --omit=dev --no-audit --no-fund
COPY tools/avatar/servidor ./avatar/servidor
COPY tools/criador/servidor ./criador/servidor
COPY tools/criador/moldes ./criador/moldes
COPY loja/assets/corpos /app/loja/assets/corpos
COPY loja/assets/andar.bin /app/loja/assets/andar.bin
COPY loja/assets/pecas /app/loja/assets/pecas
COPY club/assets/movimentos.bin /app/club/assets/movimentos.bin
ENV NODE_ENV=production SITE=/app
USER node
CMD ["node", "criador/servidor/iniciar.mjs"]
