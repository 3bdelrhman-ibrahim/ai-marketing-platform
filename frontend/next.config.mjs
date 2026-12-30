const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const target = process.env.BACKEND_URL || "http://127.0.0.1:8000";
    return [
      { source: "/backend/api/:path*", destination: `${target}/api/:path*` },
      { source: "/backend/:path*", destination: `${target}/api/:path*` },
    ];
  },
};

export default nextConfig;
