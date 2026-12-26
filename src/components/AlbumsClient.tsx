"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import type { AlbumSummary } from "@/types/api";
import { api } from "@/lib/api-client";
import { AlbumCard } from "./AlbumCard";
import { AlbumFormDialog } from "./AlbumForm";
import { EmptyState } from "./EmptyState";

export function AlbumsClient({ albums }: { albums: AlbumSummary[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  return (
    <div className="page">
      <header className="mb-10 flex items-center justify-between gap-4">
        <h1 className="t-title">Albums</h1>
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <Plus className="size-4" />
          New album
        </button>
      </header>
      {albums.length === 0 ? (
        <EmptyState title="Give a trip, a season or a Sunday its own place">
          Albums collect photos and videos from the library. Nothing is moved or copied.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 xl:grid-cols-4 xl:gap-x-8">
          {albums.map((album) => (
            <AlbumCard key={album.id} album={album} />
          ))}
        </div>
      )}
      <AlbumFormDialog
        open={creating}
        title="New album"
        submitLabel="Create album"
        onClose={() => setCreating(false)}
        onSubmit={async (details) => {
          const { item } = await api<{ item: { id: string } }>("/api/albums", {
            method: "POST",
            json: details,
          });
          router.push(`/albums/${item.id}`);
        }}
      />
    </div>
  );
}
