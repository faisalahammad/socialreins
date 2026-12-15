# syntax=docker/dockerfile:1
# Base images are pinned by digest so a rebuild runs the same bytes. The readable tag stays in
# front of the digest so Dependabot's docker ecosystem can see the version and bump both.
# node:24-alpine is the Active LTS line (Node 25 is an odd release and is end of life, so
# Dependabot ignores node major bumps; move to the next even LTS by hand). The digest is the
# multi-arch index, so linux/amd64 (CI, Railway) and linux/arm64 (image.yml) both resolve.
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4 AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
# Railway passes its commit as a build argument; next.config.ts uses it as the deployment id.
ARG RAILWAY_GIT_COMMIT_SHA
# SocialReins Cloud's browser error tracking key (a DSN is public by design). A self-hosted install does not need it: an admin saves a DSN
# in the Admin console and the browser follows it at run time. Empty, and with no saved DSN, no Sentry code reaches the browser.
ARG NEXT_PUBLIC_SENTRY_DSN
COPY . .
RUN npm run build

# The same node:24-alpine digest as the builder stage.
FROM node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4
WORKDIR /app
# Set BRAIN_URL at run time: one image serves any domain.
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
