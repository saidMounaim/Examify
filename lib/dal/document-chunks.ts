import { prisma } from "@/lib/prisma";

// Types
export type DocumentChunk = {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
};

// Mutations
export async function createDocumentChunks(
  documentId: string,
  chunks: string[]
): Promise<void> {
  await Promise.all(
    chunks.map((content, index) =>
      prisma.documentChunk.create({
        data: {
          documentId,
          chunkIndex: index,
          content,
        },
      })
    )
  );
}

// Queries
export async function getChunksByDocumentId(
  documentId: string
): Promise<DocumentChunk[]> {
  return prisma.documentChunk.findMany({
    where: { documentId },
    orderBy: { chunkIndex: "asc" },
  });
}
