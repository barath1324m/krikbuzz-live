FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html main.jsx Cricket.jsx MatchRoom.jsx Home.jsx fixtures.css style.css home.css vite.config.mjs ./
COPY public public
RUN npm run build
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src src
COPY --from=web /app/dist dist
RUN mvn -B package
FROM eclipse-temurin:21-jre
COPY --from=web /usr/local/bin/node /usr/local/bin/node
COPY --from=build /app/target/krikbuzz-1.jar /app.jar
USER 10001
ENTRYPOINT ["java","-jar","/app.jar"]
