import { mkdir, writeFile } from "node:fs/promises";

const output = new URL("../dist-netlify/", import.meta.url);
const upstream = "https://dintre-api.syntra-b2b.workers.dev";

await mkdir(output, { recursive: true });
await writeFile(
  new URL("_redirects", output),
  `/api/* https://dintre-auth-proxy.syntra-b2b.workers.dev/api/:splat 200!\n/* ${upstream}/:splat 200!\n`,
  "utf8",
);
await writeFile(
  new URL("index.html", output),
  "<!doctype html><html lang=\"pt-BR\"><meta charset=\"utf-8\"><title>Dintre</title><p>Carregando a jornada Dintre…</p></html>\n",
  "utf8",
);
