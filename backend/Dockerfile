# Built from the repository root (see docker-compose.yml) so the shared rule files can be copied in.
FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node backend/package.json ./
COPY --chown=node:node backend/src ./src
COPY --chown=node:node frontend/public/shared ./shared
RUN mkdir -p /data && chown node:node /data
ENV ISSUER_KEY_FILE=/data/issuer-key.json
ENV SHARED_DIR=/app/shared
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
