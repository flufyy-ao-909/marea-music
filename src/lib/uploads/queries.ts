import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { deleteUpload, listUploads, uploadMusic, type MusicUpload, type UploadInput } from "./api";

const UPLOADS_KEY = ["uploads", "list"] as const;

export function useUploads() {
  return useQuery({
    queryKey: UPLOADS_KEY,
    queryFn: listUploads,
    staleTime: 30_000,
  });
}

export function useUploadMusic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UploadInput) => uploadMusic(input),
    onSuccess: (upload) => {
      toast.success(`“${upload.title}” ya está en Subidas`);
      void qc.invalidateQueries({ queryKey: UPLOADS_KEY });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo subir la canción.");
    },
  });
}

export function useDeleteUpload() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (upload: MusicUpload) => deleteUpload(upload),
    onSuccess: () => {
      toast.success("Canción eliminada");
      void qc.invalidateQueries({ queryKey: UPLOADS_KEY });
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar la canción.");
    },
  });
}
