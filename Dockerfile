FROM node:20-alpine
WORKDIR /app
# No npm dependencies: the server uses only Node's built-in modules.
COPY package.json ./
COPY server.js ./
COPY src ./src
COPY public ./public
ENV PORT=3000
EXPOSE 3000
# 127.0.0.1, not localhost: Alpine tries IPv6 first, and the server listens on IPv4.
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
