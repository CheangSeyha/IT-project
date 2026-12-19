/** @type {import('next').NextConfig} */
const nextConfig = {
  // Removed pages: "My applications" became "Saved"; curated lists are gone. Old links still land somewhere.
  async redirects() {
    return [
      { source: '/applications', destination: '/saved', permanent: false },
      { source: '/curated', destination: '/opportunities', permanent: false },
    ];
  },
};

export default nextConfig;
