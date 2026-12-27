# Anmol AI Service

Standalone Gemini and RAG service for the Anmol Vastralay storefront.

## Local setup

```bash
cp .env.example .env
npm install
npm run dev
```

The service listens on `http://localhost:3010`.

- `GET /health` checks service availability.
- `POST /chat` accepts AI SDK text messages from users and assistants. The final turn must contain user text.

The service keeps the Gemini API key server-side and calls the backend tRPC API for live product and authenticated order data. The frontend should call its own `/api/chat` proxy rather than exposing this service publicly.

Chat can look up selling prices, review the current cart and report order status. Customers review their address and final total and explicitly confirm cash on delivery or online payment at `/checkout`. Chat has no purchase tool.

Run `npm test` to exercise the assistant with a simulated model and backend. No provider account is needed.

## Environment

Set `GEMINI_API_KEY`, `BACKEND_API_URL`, and `AI_SERVICE_INTERNAL_TOKEN` in deployment. The same internal token must be configured in the frontend proxy and AI service.
Use `GEMINI_MODEL` to select a model available to the account. The default is `gemini-3.8-flash`.
