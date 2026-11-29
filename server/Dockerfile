FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm ci --prefix functions && npm run build
ENV PORT=3001
EXPOSE 3001
CMD ["node","server/index.mjs"]
