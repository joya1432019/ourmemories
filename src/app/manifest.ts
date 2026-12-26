import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Our Memories",
    short_name: "Memories",
    description: "Private two-user photo and video sanctuary.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#070506",
    theme_color: "#070506",
    orientation: "portrait-primary",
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
