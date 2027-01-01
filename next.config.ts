import type { NextConfig } from "next";

function publicEnv(serverName: string, publicName: string): string {
  return process.env[serverName] || process.env[publicName] || "";
}

// Прокси к Supabase через наш домен для тех, у кого режут *.supabase.co
// (см. src/lib/supabase/mode.ts). HTTP API и realtime (в т.ч. websocket,
// если его пропускает nginx перед приложением).
const supabaseOrigin = publicEnv("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL")
  .trim()
  .replace(/\/+$/, "");
const SUPABASE_PROXY_APIS = [
  "rest",
  "auth",
  "storage",
  "functions",
  "realtime",
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Комнаты, админка и API не должны попадать в поиск (дублирует meta robots).
  async headers() {
    const noindex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      "/play/:path*",
      "/host/:path*",
      "/itog/:path*",
      "/admin/:path*",
      "/api/:path*",
    ]
      .map((source) => ({ source, headers: noindex }))
      .concat({
        // Ответы базы — живые данные партии: никаких кэшей по дороге.
        source: "/sb/:path*",
        headers: [...noindex, { key: "Cache-Control", value: "no-store" }],
      });
  },
  async rewrites() {
    if (!/^https:\/\//.test(supabaseOrigin)) return [];
    return SUPABASE_PROXY_APIS.map((api) => ({
      source: `/sb/${api}/v1/:path*`,
      destination: `${supabaseOrigin}/${api}/v1/:path*`,
    }));
  },
  transpilePackages: [
    "@supabase/supabase-js",
    "@supabase/realtime-js",
    "@supabase/postgrest-js",
    "@supabase/auth-js",
    "@supabase/storage-js",
    "@supabase/functions-js",
    "qrcode.react",
  ],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Браузеру нужны URL и anon-ключ для Realtime. Service role сюда не попадает.
  // VERCEL_ENV сам в клиент не вшивается. Он нужен Метрике, чтобы дефолтный
  // счётчик включался только в продакшен-сборке, не на превью и не локально.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: publicEnv(
      "SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_URL",
    ),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: publicEnv(
      "SUPABASE_ANON_KEY",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    ),
    NEXT_PUBLIC_VERCEL_ENV: process.env.VERCEL_ENV || "",
  },
};

export default nextConfig;
