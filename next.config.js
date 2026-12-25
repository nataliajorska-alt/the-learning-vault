/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Wstawiona na stałe także wtedy, gdy jej nie ma: tylko tak kod trybu demo
  // wypada ze zwykłej paczki.
  env: {
    NEXT_PUBLIC_DEMO: process.env.NEXT_PUBLIC_DEMO === "1" ? "1" : "",
  },
};

module.exports = nextConfig;
