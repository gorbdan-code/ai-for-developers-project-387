import { describe, expect, it } from "vitest";
import { client } from "./client";

describe("API client", () => {
  it("uses the /api base URL and returns errors instead of throwing", () => {
    expect(client.getConfig()).toMatchObject({
      baseUrl: "/api",
      throwOnError: false,
    });
  });
});
