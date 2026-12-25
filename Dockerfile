FROM node:22-alpine
WORKDIR /app
COPY standalone ./standalone
COPY package.json ./
ENV PORT=8787
# Containers must bind all interfaces to be reachable through the published
# port. This image runs only the standalone demo: simulated data, draft-only
# outreach, mock CRM sync, and no credentials or sending capability.
ENV HOST=0.0.0.0
EXPOSE 8787
CMD ["node", "standalone/server.mjs"]
