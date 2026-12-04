FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY . .
RUN npm run build && mkdir /data && chown node /data
USER node
ENV HOST=0.0.0.0 PORT=8787 HAQ_DB=/data/haq.db
VOLUME /data
EXPOSE 8787
CMD ["node", "apps/api/src/server.ts"]
