# ---- Stage 1: build de Vue-app ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Stage 2: runtime (server serveert dist + WebSocket) ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
# Alleen productie-dependencies (express, ws, …).
COPY package*.json ./
RUN npm ci --omit=dev
# Server + gebouwde frontend.
COPY server ./server
COPY --from=build /app/dist ./dist
EXPOSE 3000
CMD ["node", "server/index.js"]
