FROM node:22-alpine

WORKDIR /app

# Install Docker CLI and Git so the container can spawn sibling sandbox containers and push PR branches
RUN apk add --no-cache docker-cli git

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
