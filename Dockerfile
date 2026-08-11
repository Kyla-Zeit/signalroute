FROM node:22-alpine
WORKDIR /app
COPY standalone ./standalone
COPY package.json ./
ENV PORT=8787
EXPOSE 8787
CMD ["node", "standalone/server.mjs"]
