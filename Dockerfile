FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_API_URL=/api/v1
ARG VITE_IDENTITY_URL
ARG VITE_PROPERTY_URL
ARG VITE_MAINTENANCE_URL
ARG VITE_NOTIFICATIONS_URL
RUN npm run build

FROM ghcr.io/nginx/nginx-unprivileged:stable-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/

EXPOSE 8080
