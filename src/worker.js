const MD_TWINS = new Set([
  "/index.md",
  "/blog/index.md",
  "/blog/cuanto-peso-se-baja-con-ozempic.md",
  "/blog/efecto-rebote-glp1.md",
  "/blog/ejercicio-perdida-peso-glp1.md",
  "/blog/ozempic-vs-mounjaro.md",
  "/blog/perdida-musculo-glp1.md",
  "/blog/que-comer-tratamiento-glp1.md",
  "/aviso-de-privacidad.md",
  "/terminos-y-condiciones.md",
]);

function getMdPath(pathname) {
  if (pathname === "/" || pathname === "/index" || pathname === "/index.html") {
    return "/index.md";
  }
  if (pathname === "/blog" || pathname === "/blog/" || pathname === "/blog/index.html") {
    return "/blog/index.md";
  }
  const stripped = pathname.endsWith(".html") ? pathname.slice(0, -5) : pathname;
  const candidate = stripped + ".md";
  if (MD_TWINS.has(candidate)) return candidate;
  return null;
}

function prefersMarkdown(acceptHeader) {
  if (!acceptHeader) return false;
  let mdQ = -1;
  let htmlQ = -1;
  for (const part of acceptHeader.split(",")) {
    const segments = part.trim().split(";");
    const type = segments[0].trim().toLowerCase();
    let q = 1;
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i].trim();
      if (seg.startsWith("q=")) {
        q = parseFloat(seg.slice(2));
        if (isNaN(q)) q = 1;
      }
    }
    if (type === "text/markdown") mdQ = q;
    else if (type === "text/html") htmlQ = q;
  }
  if (mdQ < 0) return false;
  if (htmlQ < 0) return mdQ > 0;
  return mdQ > htmlQ;
}

function mergeVary(existing, addition) {
  if (!existing) return addition;
  const parts = existing.split(",").map((s) => s.trim().toLowerCase());
  if (parts.includes(addition.toLowerCase())) return existing;
  return existing + ", " + addition;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    const mdPath = getMdPath(pathname);
    const wantMd = prefersMarkdown(request.headers.get("Accept"));

    let response;
    let servedAsMd = false;

    if (wantMd && mdPath) {
      const mdUrl = new URL(request.url);
      mdUrl.pathname = mdPath;
      response = await env.ASSETS.fetch(new Request(mdUrl.toString(), request));
      servedAsMd = response.ok;
    }

    if (!response || !response.ok) {
      response = await env.ASSETS.fetch(request);
      servedAsMd = false;
    }

    const mutable = new Response(response.body, response);

    if (servedAsMd) {
      mutable.headers.set("Content-Type", "text/markdown; charset=utf-8");
      mutable.headers.set("Vary", "Accept");
      return mutable;
    }

    const contentType = mutable.headers.get("Content-Type") || "";
    if (contentType.startsWith("text/html")) {
      mutable.headers.append("Link", `</llms.txt>; rel="llms-txt"`);
      if (mdPath) {
        mutable.headers.append("Link", `<${mdPath}>; rel="alternate"; type="text/markdown"`);
      }
      const existingVary = mutable.headers.get("Vary");
      mutable.headers.set("Vary", mergeVary(existingVary, "Accept"));
    }

    return mutable;
  },
};
