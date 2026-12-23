# syntax=docker/dockerfile:1
# Base images are pinned by digest so a rebuild runs the same bytes. The readable tag stays in
# front of the digest so Dependabot's docker ecosystem can see the version and bump both.
# node:24-alpine is the Active LTS line (Node 25 is an odd release and is end of life, so
# Dependabot ignores node major bumps; move to the next even LTS by hand). The digest is the
# multi-arch index, so linux/amd64 (CI, Railway) and linux/arm64 (image.yml) both resolve.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# Railway passes its commit as a build argument; next.config.ts uses it as the deployment id.
ARG RAILWAY_GIT_COMMIT_SHA
COPY . .
RUN npm run build

# The same node:24-alpine digest as the builder stage.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
# Set BRAIN_URL at run time: one image serves any domain.
# The commit and the release tag /version reports in a published image (Railway sets RAILWAY_GIT_COMMIT_SHA instead).
ARG GIT_COMMIT
ARG APP_VERSION
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 GIT_COMMIT=$GIT_COMMIT APP_VERSION=$APP_VERSION
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
