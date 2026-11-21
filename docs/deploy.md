# Запуск и выкладка первой рабочей версии FastFitnessAssistent

Приложение собирается в единый production-сервер (`Node.js 22+`), который с одного порта отдаёт:
- собранный интерфейс (`dist/`),
- REST API (`/api/*`),
- встроенную базу данных SQLite (`server/data/fastfitness.sqlite`),
- серверный прокси для внешней LLM с жёстким учётом бесплатных лимитов.

---

## 1. Настройка `.env` (опционально)
Скопируйте `.env.example` в `.env`:

```bash
cp .env.example .env
```

- **Без API-ключа (0 ₽):** оставьте `LLM_API_KEY=` пустым — ассистент работает на встроенном бесплатном парсере.
- **Google Gemini / Vertex Express (`AQ.*` или `AIza*`):** сервер определяет ключ автоматически; рекомендуемые настройки:
  ```env
  LLM_API_KEY=ваш_ключ
  LLM_BASE_URL=https://aiplatform.googleapis.com/v1/publishers/google/models
  LLM_MODEL=gemini-2.5-flash
  ```
- **OpenAI / OpenRouter / Ollama:**
  - OpenAI: `LLM_BASE_URL=https://api.openai.com/v1`, `LLM_MODEL=gpt-4o-mini`
  - OpenRouter: `LLM_BASE_URL=https://openrouter.ai/api/v1`, `LLM_MODEL=openai/gpt-4o-mini`
  - Ollama: `LLM_API_KEY=ollama`, `LLM_BASE_URL=http://127.0.0.1:11434/v1`, `LLM_MODEL=qwen2.5:7b`
- **Лимиты бесплатной версии (хранятся в SQLite):**
  - `LLM_DAILY_LIMIT=15` — бесплатных LLM-запросов на пользователя (или IP) в сутки; при исчерпании автоматически включается встроенный бесплатный парсер;
  - `LLM_GLOBAL_DAILY_LIMIT=500` — общий суточный предохранитель по всему серверу;
  - `LLM_RATE_LIMIT_MS=2500` — минимальный интервал между запросами.

---

## 2. Вариант А — Запуск на ноутбуке (быстрый доступ другим пользователям)

В первом терминале соберите и запустите сервер:
```bash
npm run build:start
```
Сервер запустится на `http://localhost:3001`.

Во втором терминале откройте публичную HTTPS-ссылку одним из способов:

1. **Через Cloudflare Tunnel (`cloudflared`) по TCP/HTTP2 (если QUIC/UDP блокируется провайдером):**
   ```bash
   cloudflared tunnel --protocol http2 --edge-ip-version 4 --url http://127.0.0.1:3001
   ```

2. **Через `ssh` (`localhost.run`, ничего устанавливать не нужно):**
   ```bash
   ssh -4 -o ServerAliveInterval=30 -R 80:127.0.0.1:3001 nokey@localhost.run
   ```
   В терминале появится готовая ссылка вида `https://xxxxx.lhr.life` — её можно сразу открывать с телефона или другого ПК.

3. **Альтернативный SSH-туннель (`pinggy.io`, также без установки):**
   ```bash
   ssh -4 -p 443 -o ServerAliveInterval=30 -R0:127.0.0.1:3001 a.pinggy.io
   ```

---

## 3. Вариант Б — Выкладка 24/7 на VPS / облачный хостинг

### На VPS (Ubuntu / Debian с Node.js 22+)
```bash
git clone <ваш-репозиторий>
cd 4526_FitnessAssistent
cp .env.example .env
npm ci
npm run build
npm run start
```
Для фоновой работы 24/7 используйте `systemd` или `pm2` (`pm2 start server/index.mjs --name fastfitness`) за Nginx/Caddy с HTTPS.

### Через Docker (Render, Railway, Amvera, Timeweb Cloud, VPS)
```bash
docker build -t fastfitness .
docker run -d -p 3001:3001 --env-file .env -v $(pwd)/server/data:/app/server/data fastfitness
```
*(Том `/app/server/data` сохраняет файл SQLite между перезапусками контейнера.)*
