FROM caddy:2-alpine AS proxy
# Plain copy drops the image binary's file capability; bind via a per-netns sysctl.
RUN cp /usr/bin/caddy /usr/local/bin/caddy-unprivileged \
    && mkdir -p /data/caddy /config/caddy \
    && chown -R 10001:10001 /data /config
COPY deploy/Caddyfile /etc/caddy/Caddyfile
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/caddy-unprivileged"]
CMD ["run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]

FROM node:24-bookworm-slim AS app
WORKDIR /app
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787 SQUISHY_DB=/data/app.db
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY index.html favicon.ico sounds.js LICENSE ./
COPY server/ ./server/
COPY admin/ ./admin/
COPY css/ ./css/
COPY js/ ./js/
COPY sounds/ ./sounds/
COPY assets/ ./assets/
COPY docs/ ./docs/
COPY deploy/sqlite.mjs ./deploy/sqlite.mjs
USER node
EXPOSE 8787
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8787/api/health',{redirect:'error',signal:AbortSignal.timeout(3500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server/server.mjs"]
