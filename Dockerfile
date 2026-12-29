FROM node:22-slim AS web
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM python:3.13-slim
WORKDIR /app
COPY server/requirements.txt server/
RUN pip install --no-cache-dir -r server/requirements.txt
COPY server server
COPY --from=web /app/dist dist
CMD gunicorn --chdir server app:app --bind 0.0.0.0:${PORT:-10000} --workers 1 --threads 8 --timeout 180
