/** @type {import('next').NextConfig} */
const nextConfig = {
  // Prompts are read from disk at runtime, so make sure they ship with the server bundle.
  outputFileTracingIncludes: { "/api/**/*": ["./lib/prompts/**/*"] },
};
export default nextConfig;
