FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node src ./src
RUN mkdir -p /data && chown node:node /data
ENV ISSUER_KEY_FILE=/data/issuer-key.json
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
