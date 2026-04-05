FROM node:22-alpine
WORKDIR /app
COPY frontend/package.json frontend/tsconfig.json frontend/tsconfig.app.json frontend/vite.config.ts frontend/index.html ./
COPY frontend/src ./src
RUN npm install
EXPOSE 3000
CMD ["npm", "run", "dev"]
