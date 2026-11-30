import http from "node:http";

const upstream = new URL("http://wacrm:3000");
const webhookPath = "/api/whatsapp/webhook";

http.createServer((request, response) => {
  const url = new URL(request.url, "http://webhook-relay");
  if (url.pathname !== webhookPath || !["GET", "POST"].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }

  const headers = { ...request.headers, host: upstream.host };
  delete headers.connection;
  const proxy = http.request(new URL(url.pathname + url.search, upstream), {
    method: request.method,
    headers,
    timeout: 30000,
  }, (result) => {
    response.writeHead(result.statusCode ?? 502, {
      ...result.headers,
      "cache-control": "no-store",
    });
    result.pipe(response);
  });

  proxy.on("timeout", () => proxy.destroy(new Error("Webhook upstream timeout")));
  proxy.on("error", () => {
    if (!response.headersSent) response.writeHead(502);
    response.end();
  });
  request.on("aborted", () => proxy.destroy());
  request.pipe(proxy);
}).listen(8787, "0.0.0.0");
