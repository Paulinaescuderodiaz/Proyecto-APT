# Node compila Angular; esta etapa no se incluye en la imagen final.
FROM node:26-bookworm-slim AS build
WORKDIR /app
ENV NG_CLI_ANALYTICS=false

# Se aprovecha la caché de dependencias mientras no cambie el lockfile.
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Nginx sirve únicamente el resultado de producción, sin Node ni node_modules.
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/www /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
