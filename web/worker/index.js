// Runs on Cloudflare in front of the built site.
// Only /img/* reaches this code (see run_worker_first in wrangler.jsonc);
// everything else is served straight from the static files in dist/.

const IMMUTABLE = "public, max-age=31536000, immutable"; // image keys never change

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/img/")) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405 });
      }

      const key = decodeURIComponent(url.pathname.slice("/img/".length));
      if (!key.startsWith("images/") || key.includes("..")) {
        return new Response("Not found", { status: 404 });
      }

      // onlyIf lets R2 answer "304 Not Modified" when the browser already has it
      const object = await env.IMAGES.get(key, { onlyIf: request.headers });
      if (object === null) return new Response("Not found", { status: 404 });

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("etag", object.httpEtag);
      headers.set("cache-control", IMMUTABLE);

      if (!("body" in object)) return new Response(null, { status: 304, headers });
      return new Response(request.method === "HEAD" ? null : object.body, { headers });
    }

    return env.ASSETS.fetch(request);
  },
};