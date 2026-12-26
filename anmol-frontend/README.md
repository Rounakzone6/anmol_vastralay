This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Google sign-in

Use the same **Web application** client ID for `NEXT_PUBLIC_GOOGLE_CLIENT_ID` in the storefront and `GOOGLE_CLIENT_ID` in the backend (root `.env` for Docker Compose). Restart development servers or rebuild the frontend after changing the ID. The browser never needs a client secret.

In [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), add `http://localhost` and `http://localhost:3000` to the web client's **Authorized JavaScript origins** for local testing. Add each deployed storefront origin separately, including the scheme and any non-default port. Use origins without a path. See [Google's setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

Visit `/login` and `/register`. If both return 404 while the home page works, restart the Next.js development server to refresh its route list. A 403 from Google's button iframe can indicate that the current origin is missing from the client configuration.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
