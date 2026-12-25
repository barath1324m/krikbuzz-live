FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package*.json ./
COPY finals.json fast.mjs ./
RUN npm ci
COPY Moment.jsx moment.css crests.json Fan.jsx fan.css Ground.jsx Stadium.jsx Demo.jsx demo.css index.html main.jsx Cricket.jsx MatchRoom.jsx Home.jsx fixtures.css style.css home.css vite.config.mjs ./
COPY public public
RUN npm run build
FROM node:24-bookworm-slim AS gateway
WORKDIR /app
COPY --from=web /app/node_modules node_modules
COPY gateway.mjs .
CMD ["node","gateway.mjs"]
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY maven-render.xml /opt/render-settings.xml
COPY src src
RUN mvn -s /opt/render-settings.xml -B test
COPY --from=web /app/dist dist
RUN mvn -s /opt/render-settings.xml -B package -DskipTests
FROM eclipse-temurin:21-jre
COPY --from=web /usr/local/bin/node /usr/local/bin/node
COPY --from=build /app/target/krikbuzz-1-exec.jar /app.jar
COPY --from=web /app/node_modules /node_modules
COPY notify.cjs /notify.cjs
USER 10001
ENTRYPOINT ["java","-jar","/app.jar"]
