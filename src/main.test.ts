import http from "node:http";
import type { AddressInfo } from "node:net";
import { HttpClient, NetworkError, type HttpClientOptions } from "./main";
import {
  vi,
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
  type MockedFunction,
} from "vitest";

const testApiKey = "testApiKey";
const testBaseUrl = "http://non-existing.domain";
const testSourceToken = "2222-2222";
const testSourceName = "test-source-name";
const apiResponseSuccess = { message: "Logged!" };
// Captured before any test replaces global.fetch with a mock.
const realFetch = globalThis.fetch;

describe("HttpClient", () => {
  let httpClient: HttpClient;
  let httpClientOnError: HttpClient;
  let httpClientWithSourceName: HttpClient;
  let nativeFetch: typeof fetch;
  let onErrorCallback: MockedFunction<any>;

  beforeAll(() => {
    nativeFetch = global.fetch;
  });

  beforeEach(() => {
    console["error"] = vi.fn();
    onErrorCallback = vi.fn();

    httpClient = new HttpClient({
      apiKey: testApiKey,
      sourceToken: testSourceToken,
      apiBaseUrl: "http://non-existing.domain",
    });
    httpClientOnError = new HttpClient({
      apiKey: testApiKey,
      sourceToken: testSourceToken,
      apiBaseUrl: "http://non-existing.domain",
      onError: onErrorCallback,
      debug: true,
    });
    httpClientWithSourceName = new HttpClient({
      apiKey: testApiKey,
      sourceName: testSourceName,
      apiBaseUrl: "http://non-existing.domain",
    });
  });

  afterEach(() => {
    (global.fetch as MockedFunction<typeof fetch>).mockClear();
  });

  afterAll(() => {
    global.fetch = nativeFetch;
  });

  it("successfully send a post request", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(apiResponseSuccess),
        ok: true,
        status: 200,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };
    const response = await httpClient.postLogEvents([le]);

    expect(response).toMatchObject(apiResponseSuccess);
    expect(global.fetch).toHaveBeenCalledWith(
      `${testBaseUrl}/logs?source=${testSourceToken}`,
      {
        body: JSON.stringify({ batch: [le] }),
        method: "POST",
        redirect: "manual",
        headers: {
          Accept: "application/json, text/plain, */*",
          "Content-Type": "application/json",
          "X-API-Key": testApiKey,
        },
      },
    );
  });

  it("successfully send a post request with sourceName", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(apiResponseSuccess),
        ok: true,
        status: 200,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };
    const response = await httpClientWithSourceName.postLogEvents([le]);

    expect(response).toMatchObject(apiResponseSuccess);
    expect(global.fetch).toHaveBeenCalledWith(
      `${testBaseUrl}/logs?source_name=${testSourceName}`,
      {
        body: JSON.stringify({ batch: [le] }),
        method: "POST",
        redirect: "manual",
        headers: {
          Accept: "application/json, text/plain, */*",
          "Content-Type": "application/json",
          "X-API-Key": testApiKey,
        },
      },
    );
  });

  it("throws error when neither sourceToken nor sourceName is provided", () => {
    expect(() => {
      new HttpClient({
        apiKey: testApiKey,
        apiBaseUrl: testBaseUrl,
      });
    }).toThrow(
      "Ingestion source is not configured. sourceToken or sourceName is not set.",
    );
  });

  it("throws error when both sourceToken and sourceName are provided", () => {
    expect(() => {
      new HttpClient({
        apiKey: testApiKey,
        sourceToken: testSourceToken,
        sourceName: testSourceName,
        apiBaseUrl: testBaseUrl,
      });
    }).toThrow("Only one of sourceName or sourceToken can be set.");
  });

  it("returns error on HTTP error", async () => {
    const errorResponse = { message: "Schema validation error" };

    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(errorResponse),
        ok: false,
        status: 406,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };

    const result = await httpClient.postLogEvents([le]);
    expect(result).toBeInstanceOf(NetworkError);
    expect((result as NetworkError).message).toMatch(
      /Network response was not ok for/,
    );
    expect((result as NetworkError).data).toBe(errorResponse);
  });

  it("returns error on HTTP error with sourceName", async () => {
    const errorResponse = { message: "Schema validation error" };

    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(errorResponse),
        ok: false,
        status: 406,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };

    const result = await httpClientWithSourceName.postLogEvents([le]);
    expect(result).toBeInstanceOf(NetworkError);
    expect((result as NetworkError).message).toMatch(
      /Network response was not ok for/,
    );
    expect((result as NetworkError).data).toBe(errorResponse);
  });

  it("invoke onError callback on error when debug is enabled", async () => {
    const errorResponse = { message: "Schema validation error" };

    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(errorResponse),
        ok: false,
        status: 406,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };

    const result = await httpClientOnError.postLogEvents([le]);

    expect(result).toBeInstanceOf(NetworkError);
    expect(onErrorCallback).toHaveBeenCalledTimes(1);

    const [payload, err] = onErrorCallback.mock.calls[0];
    expect(payload).toStrictEqual({
      batch: [le],
    });
    expect(err).toBeInstanceOf(NetworkError);
    expect((err as NetworkError).message).toMatch(
      /Network response was not ok for/,
    );
    expect((err as NetworkError).data).toBe(errorResponse);
  });

  it("invoke onError callback on error with sourceName when debug is enabled", async () => {
    const httpClientSourceNameOnError = new HttpClient({
      apiKey: testApiKey,
      sourceName: testSourceName,
      apiBaseUrl: "http://non-existing.domain",
      onError: onErrorCallback,
      debug: true,
    });

    const errorResponse = { message: "Schema validation error" };

    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(errorResponse),
        ok: false,
        status: 406,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };

    const result = await httpClientSourceNameOnError.postLogEvents([le]);

    expect(result).toBeInstanceOf(NetworkError);
    expect(onErrorCallback).toHaveBeenCalledTimes(1);

    const [payload, err] = onErrorCallback.mock.calls[0];
    expect(payload).toStrictEqual({
      batch: [le],
    });
    expect(err).toBeInstanceOf(NetworkError);
    expect((err as NetworkError).message).toMatch(
      /Network response was not ok for/,
    );
    expect((err as NetworkError).data).toBe(errorResponse);
  });

  it("invokes onError callback and logs to console when debug is enabled", async () => {
    const httpClientDebugEnabled = new HttpClient({
      apiKey: testApiKey,
      sourceToken: testSourceToken,
      apiBaseUrl: "http://non-existing.domain",
      onError: onErrorCallback,
      debug: true,
    });

    const errorResponse = { message: "Schema validation error" };

    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(errorResponse),
        ok: false,
        status: 406,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };

    const result = await httpClientDebugEnabled.postLogEvents([le]);

    expect(result).toBeInstanceOf(NetworkError);
    expect(onErrorCallback).toHaveBeenCalledTimes(1);

    const [payload, err] = onErrorCallback.mock.calls[0];
    expect(payload).toStrictEqual({
      batch: [le],
    });
    expect(err).toBeInstanceOf(NetworkError);

    // Check console.error was called for debug logging
    expect(console.error).toHaveBeenCalledWith(
      `Logflare API request failed with 406 status: ${JSON.stringify(errorResponse)}`,
    );
  });

  it("invokes onError callback but does not log to console when debug is disabled", async () => {
    const httpClientDebugDisabled = new HttpClient({
      apiKey: testApiKey,
      sourceToken: testSourceToken,
      apiBaseUrl: "http://non-existing.domain",
      onError: onErrorCallback,
      debug: false,
    });

    const errorResponse = { message: "Schema validation error" };

    global.fetch = vi.fn(() =>
      Promise.resolve({
        json: () => Promise.resolve(errorResponse),
        ok: false,
        status: 406,
      } as Response),
    );

    const le = { message: "info log msg", metadata: { p1: "v1" } };

    const result = await httpClientDebugDisabled.postLogEvents([le]);

    expect(result).toBeInstanceOf(NetworkError);
    expect(onErrorCallback).toHaveBeenCalledTimes(1);

    const [payload, err] = onErrorCallback.mock.calls[0];
    expect(payload).toStrictEqual({
      batch: [le],
    });
    expect(err).toBeInstanceOf(NetworkError);

    // Check console.error was NOT called when debug is disabled
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe("HttpClient request timeout", () => {
  const le = { message: "info log msg" };
  // How the test server answers: never, with headers and part of the body,
  // or with a complete JSON response.
  let respond: "never" | "partial-body" | "ok";
  let server: http.Server;
  let baseUrl: string;
  let onError: MockedFunction<any>;

  beforeAll(async () => {
    globalThis.fetch = realFetch;
    server = http.createServer((_req, res) => {
      if (respond === "partial-body") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.write("{");
      } else if (respond === "ok") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(apiResponseSuccess));
      }
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    respond = "never";
    onError = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const createClient = (
    options: { requestTimeout?: number; debug?: boolean } = {},
  ) =>
    new HttpClient({
      apiKey: testApiKey,
      sourceToken: testSourceToken,
      apiBaseUrl: baseUrl,
      onError,
      ...options,
    });

  it("gives up when no response arrives within requestTimeout", async () => {
    const result = await createClient({ requestTimeout: 100 }).postLogEvents([
      le,
    ]);

    expect(result).toBeInstanceOf(Error);
    expect((result as Error).name).toBe("TimeoutError");
    expect(onError).toHaveBeenCalledWith({ batch: [le] }, result);
  });

  it("gives up when the response body stalls past requestTimeout", async () => {
    respond = "partial-body";

    const result = await createClient({ requestTimeout: 100 }).postLogEvents([
      le,
    ]);

    expect(result).toBeInstanceOf(Error);
    expect((result as Error).name).toBe("TimeoutError");
    expect(onError).toHaveBeenCalledWith({ batch: [le] }, result);
  });

  it("sends without a timeout by default", async () => {
    respond = "ok";
    const timeout = vi.spyOn(AbortSignal, "timeout");

    const result = await createClient().postLogEvents([le]);

    expect(result).toStrictEqual(apiResponseSuccess);
    expect(timeout).not.toHaveBeenCalled();
  });

  it.each([
    ["0", 0],
    ["above the largest timer delay", 2 ** 31],
    ["Infinity", Infinity],
    ["negative", -1],
    ["NaN", NaN],
  ])(
    "sends without a timeout when requestTimeout is %s",
    async (_label, requestTimeout) => {
      respond = "ok";
      const timeout = vi.spyOn(AbortSignal, "timeout");

      const result = await createClient({ requestTimeout }).postLogEvents([le]);

      expect(result).toStrictEqual(apiResponseSuccess);
      expect(timeout).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    },
  );

  it("rounds a fractional requestTimeout down", async () => {
    respond = "ok";
    const timeout = vi.spyOn(AbortSignal, "timeout");

    const result = await createClient({ requestTimeout: 1500.5 }).postLogEvents(
      [le],
    );

    expect(result).toStrictEqual(apiResponseSuccess);
    expect(timeout).toHaveBeenCalledWith(1500);
  });

  it.each([-1, NaN])(
    "warns about a requestTimeout of %s when debug is on",
    (requestTimeout) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      createClient({ requestTimeout, debug: true });

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain(String(requestTimeout));
    },
  );

  it("does not warn about an invalid requestTimeout when debug is off", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    createClient({ requestTimeout: -1 });

    expect(warn).not.toHaveBeenCalled();
  });

  it.each([0, 5000, Infinity])(
    "does not warn about a requestTimeout of %s",
    (requestTimeout) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      createClient({ requestTimeout, debug: true });

      expect(warn).not.toHaveBeenCalled();
    },
  );

  it("uses the largest timer delay as requestTimeout", async () => {
    respond = "ok";
    const timeout = vi.spyOn(AbortSignal, "timeout");

    await createClient({ requestTimeout: 2147483647 }).postLogEvents([le]);

    expect(timeout).toHaveBeenCalledWith(2147483647);
  });

  // Runs the callback on a runtime without AbortSignal.timeout, or without
  // AbortSignal at all.
  const withoutTimeoutSupport = async (
    missing: "timeout" | "AbortSignal",
    run: () => Promise<void> | void,
  ) => {
    const original = AbortSignal.timeout;
    if (missing === "timeout") {
      (AbortSignal as any).timeout = undefined;
    } else {
      vi.stubGlobal("AbortSignal", undefined);
    }
    try {
      await run();
    } finally {
      vi.unstubAllGlobals();
      AbortSignal.timeout = original;
    }
  };

  it.each(["timeout", "AbortSignal"] as const)(
    "sends without a timeout where %s is unavailable",
    async (missing) => {
      respond = "ok";

      await withoutTimeoutSupport(missing, async () => {
        const result = await createClient({
          requestTimeout: 5000,
        }).postLogEvents([le]);

        expect(result).toStrictEqual(apiResponseSuccess);
        expect(onError).not.toHaveBeenCalled();
      });
    },
  );

  it.each(["timeout", "AbortSignal"] as const)(
    "warns when debug is on and %s is unavailable",
    async (missing) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      await withoutTimeoutSupport(missing, () => {
        createClient({ requestTimeout: 5000, debug: true });
      });

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain("AbortSignal.timeout");
    },
  );

  it.each([
    ["no requestTimeout is set", { debug: true }],
    ["requestTimeout is 0", { requestTimeout: 0, debug: true }],
    ["debug is off", { requestTimeout: 5000 }],
  ])(
    "does not warn about missing AbortSignal.timeout when %s",
    async (_label, options) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      await withoutTimeoutSupport("timeout", () => {
        createClient(options);
      });

      expect(warn).not.toHaveBeenCalled();
    },
  );
});

describe("HttpClient request target", () => {
  const le = { message: "info log msg" };
  let respond: http.RequestListener;
  let requests: { url?: string; apiKey?: string | string[] }[];
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    globalThis.fetch = realFetch;
    server = http.createServer((req, res) => {
      requests.push({ url: req.url, apiKey: req.headers["x-api-key"] });
      respond(req, res);
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  const json =
    (status: number, body: unknown): http.RequestListener =>
    (_req, res) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };

  beforeEach(() => {
    requests = [];
    respond = json(200, apiResponseSuccess);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const createClient = (options: Partial<HttpClientOptions> = {}) =>
    new HttpClient({
      apiKey: testApiKey,
      apiBaseUrl: baseUrl,
      ...(!options.sourceName && { sourceToken: testSourceToken }),
      ...options,
    });

  it.each([301, 302, 303, 307, 308])(
    "reports a %s redirect without following it",
    async (status) => {
      respond = (req, res) => {
        if (req.url === "/moved") {
          json(200, apiResponseSuccess)(req, res);
        } else {
          res.writeHead(status, { Location: "/moved" });
          res.end();
        }
      };
      const onError = vi.fn();

      const result = await createClient({ onError }).postLogEvents([le]);

      expect(requests).toHaveLength(1);
      expect(result).toBeInstanceOf(Error);
      expect((result as Error).message).toBe(
        `Redirect from "${baseUrl}/logs" was not followed`,
      );
      expect(onError).toHaveBeenCalledWith({ batch: [le] }, result);
    },
  );

  // Browsers hide the status of a redirect that is not followed.
  it("reports an opaque redirect", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      type: "opaqueredirect",
      status: 0,
      ok: false,
    } as Response);

    const result = await createClient().postLogEvents([le]);

    expect((result as Error).message).toContain("was not followed");
  });

  it("sends the API key when there is no redirect", async () => {
    const result = await createClient().postLogEvents([le]);

    expect(result).toStrictEqual(apiResponseSuccess);
    expect(requests).toStrictEqual([
      { url: `/logs?source=${testSourceToken}`, apiKey: testApiKey },
    ]);
  });

  it.each([
    ["sourceToken", "source"],
    ["sourceName", "source_name"],
  ])("encodes reserved characters in %s", async (option, param) => {
    const value = "a b&c=d#e+f%20é";

    await createClient({ [option]: value }).postLogEvents([le]);

    const { searchParams } = new URL(requests[0].url!, baseUrl);
    expect(Array.from(searchParams)).toStrictEqual([[param, value]]);
  });

  it.each([
    ["", "/logs"],
    ["/", "/logs"],
    ["/prefix", "/prefix/logs"],
    ["/prefix/", "/prefix/logs"],
    ["/a/b/", "/a/b/logs"],
    ["/prefix?x=1#y", "/prefix/logs"],
  ])("posts to the base URL path %j as %s", async (path, expected) => {
    await createClient({ apiBaseUrl: baseUrl + path }).postLogEvents([le]);

    expect(requests[0].url).toBe(`${expected}?source=${testSourceToken}`);
  });

  it("ignores the endpoint option", async () => {
    await createClient({ endpoint: "/other" }).postLogEvents([le]);

    expect(requests[0].url).toBe(`/logs?source=${testSourceToken}`);
  });

  it.each(["ftp://example.com", "file:///tmp", "example.com", ""])(
    "rejects %j as apiBaseUrl",
    (apiBaseUrl) => {
      expect(() => createClient({ apiBaseUrl })).toThrow(
        new Error("apiBaseUrl must be an http or https URL."),
      );
    },
  );

  it.each(["http://example.com", "http://127.example.com"])(
    "accepts %s and warns only when debug is on",
    (apiBaseUrl) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      createClient({ apiBaseUrl });
      expect(warn).not.toHaveBeenCalled();

      createClient({ apiBaseUrl, debug: true });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][0]).toContain("unencrypted");
    },
  );

  it.each([
    undefined,
    "https://example.com",
    "http://localhost:4000",
    "http://logflare.localhost",
    "http://127.0.0.1:4000",
    "http://[::1]:4000",
  ])("does not warn about %s as apiBaseUrl", (apiBaseUrl) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    createClient({ apiBaseUrl, debug: true });

    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    [
      { apiKey: testApiKey },
      "Ingestion source is not configured. sourceToken or sourceName is not set.",
    ],
    [
      { apiKey: testApiKey, sourceToken: "a", sourceName: "b" },
      "Only one of sourceName or sourceToken can be set.",
    ],
    [{ apiKey: "", sourceToken: "a" }, "Ingestion API key is not configured."],
  ])("throws an Error for invalid options %j", (options, message) => {
    let thrown: unknown;
    try {
      new HttpClient(options);
    } catch (e) {
      thrown = e;
    }

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe(message);
  });

  it.each([{ sourceToken: "my-source" }, { sourceName: "my-source" }])(
    "leaves the source out of the NetworkError message for %j",
    async (options) => {
      const body = { message: "Schema validation error" };
      respond = json(406, body);

      const result = await createClient(options).postLogEvents([le]);

      expect(result).toBeInstanceOf(NetworkError);
      expect((result as NetworkError).message).toBe(
        `Network response was not ok for "${baseUrl}/logs"`,
      );
      expect((result as NetworkError).response.status).toBe(406);
      expect((result as NetworkError).data).toStrictEqual(body);
    },
  );
});
