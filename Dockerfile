# GeZC Wrapped: de statische pagina plus een kleine Node server (serve.mjs). Geen npm packages nodig.
# Met HELIOS_API geeft de server een wrapped.config.json met dat api-adres (lokaal http://localhost:3000/);
# zonder HELIOS_API geldt wrapped.config.json uit de image ("/helios/", zelfde domein als Mijn Zweefvliegclub).
FROM node:24-alpine

WORKDIR /app
COPY index.html serve.mjs wrapped.config.json airport-the-motors.mp3 ./
COPY css ./css
COPY js ./js

USER node
ENV HOST=0.0.0.0 \
    PORT=8126

EXPOSE 8126
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8126/index.html >/dev/null || exit 1

CMD ["node", "serve.mjs"]
