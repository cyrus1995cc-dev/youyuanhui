FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN npx --yes pnpm@11.18.0 install --prod --frozen-lockfile --ignore-scripts
COPY apps/server/ apps/server/
COPY packages/ packages/
COPY scripts/start-all.mjs scripts/shutdown.mjs scripts/
COPY vite.preview.config.ts ./
COPY dist/web/ dist/web/
COPY public/ public/
RUN mkdir -p .local-data && chown node:node .local-data
USER node
ENV CARNIVAL_CONTAINER=1
EXPOSE 8092
CMD ["node", "scripts/start-all.mjs", "--production"]
