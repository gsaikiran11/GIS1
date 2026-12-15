// Cloudflare Worker for the Adangal tool.
// The tool calls this Worker with ?village=1306011&plot=92.
// This Worker calls Andhra Pradesh's official BhuNaksha service directly.

const OFFICIAL_API =
  "https://bhunaksha.ap.gov.in/bhunakshalpm/rest/ManagementService/getweblanddata";
const AP_STATE_CODE = "28";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Accept, Content-Type",
  "Access-Control-Max-Age": "86400",
  "Access-Control-Expose-Headers": "Content-Type, Cache-Control",
  "Vary": "Origin",
};

function jsonResponse(data, status, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (request.method !== "GET") {
      return jsonResponse(
        { success: false, error: "Method not allowed. Use GET." },
        405,
        { Allow: "GET, OPTIONS" },
      );
    }

    const incoming = new URL(request.url);
    // `village` is the AP village code (vsrno), e.g. 1306011.
    // `plot` is the parcel/LP number, e.g. 92.
    const village = incoming.searchParams.get("village") || "";
    const plot = incoming.searchParams.get("plot") || "";

    if (!/^\d{1,12}$/.test(village) || !/^\d{1,12}$/.test(plot)) {
      return jsonResponse(
        { success: false, error: "Village and plot must contain digits only." },
        400,
      );
    }

    const upstreamUrl = new URL(OFFICIAL_API);
    upstreamUrl.searchParams.set("vsrno", village);
    upstreamUrl.searchParams.set("gisCode", `B${village}_`);
    upstreamUrl.searchParams.set("plotNo", plot);
    upstreamUrl.searchParams.set("state", AP_STATE_CODE);

    try {
      const upstream = await fetch(upstreamUrl, {
        method: "GET",
        headers: {
          Accept: "text/plain, text/html, application/json, */*",
          Referer: "https://bhunaksha.ap.gov.in/bhunakshalpm/28/index.jsp",
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(30000),
      });

      const body = await upstream.text();
      return new Response(body, {
        status: upstream.status,
        headers: {
          ...CORS_HEADERS,
          "Content-Type": upstream.headers.get("Content-Type") || "text/plain; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      const timedOut = error && error.name === "TimeoutError";
      return jsonResponse(
        {
          success: false,
          error: timedOut
            ? "The official BhuNaksha service timed out. Please retry."
            : "Could not connect to the official BhuNaksha service.",
        },
        502,
      );
    }
  },
};
