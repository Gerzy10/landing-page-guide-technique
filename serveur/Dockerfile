# Depuis la racine du dépôt : docker build -f serveur/Dockerfile -t aplomb .
FROM node:22-slim
ENV NODE_ENV=production PORT=8080 APLOMB_PROD=1 APLOMB_BD=/donnees/aplomb.db
WORKDIR /aplomb
COPY app/ app/
COPY serveur/ serveur/
RUN mkdir -m 700 /donnees && chown node:node /donnees
USER node
VOLUME /donnees
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/api/sante').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "--disable-warning=ExperimentalWarning", "serveur/index.js"]
