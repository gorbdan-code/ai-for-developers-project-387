import { client } from "./generated/client.gen";

client.setConfig({
  baseUrl: "/api",
  throwOnError: false,
});

export { client };
