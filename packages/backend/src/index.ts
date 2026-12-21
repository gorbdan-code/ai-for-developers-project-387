import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";

const port = Number(process.env.PORT ?? 3000);
const app = createApp();

serve({ fetch: app.fetch, hostname: "0.0.0.0", port }, (info) => {
  console.log(`backend listening on http://0.0.0.0:${info.port}`);
});
