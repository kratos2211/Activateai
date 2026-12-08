# ActivateAI

```bash
npm install
cp .env.example .env          # then set ANTHROPIC_API_KEY
npx prisma migrate dev --name init   # creates prisma/dev.db and generates the client
npm run dev                   # http://localhost:3000
```
Reset to the Free plan: delete `prisma/dev.db` and re-run the migrate command.
