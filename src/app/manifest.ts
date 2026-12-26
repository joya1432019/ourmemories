import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Our Memories",
    short_name: "Memories",
    description: "A private place for the two of us.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0d0914",
    theme_color: "#0d0914",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
