FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY tsconfig.json ./
COPY client ./client
COPY public ./public
COPY server ./server
COPY db ./db
COPY tests ./tests
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit && mkdir -p /data/photos && chown -R node:node /data && chmod 700 /data/photos
COPY --from=build /app/public ./public
COPY --from=build /app/server ./server
COPY --from=build /app/db ./db
COPY content/oge/course.json ./content/oge/course.json
COPY content/base/course.json ./content/base/course.json
COPY content/profile/course.json ./content/profile/course.json
ENV HOST=0.0.0.0 PORT=3080 FILES_DIR=/data/photos
USER node
EXPOSE 3080
CMD ["node", "server/index.mjs"]
