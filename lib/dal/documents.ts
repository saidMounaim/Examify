import { prisma } from "@/lib/prisma";

// Types
export type DocumentWithCounts = {
  id: string;
  fileName: string;
  imagekitUrl: string;
  createdAt: Date;
  pineconeNamespace: string | null;
  _count: {
    chunks: number;
    questions: number;
  };
};

export type DocumentBasic = {
  id: string;
  fileName: string;
  createdAt: Date;
  _count: {
    questions: number;
  };
};

export type DocumentFull = {
  id: string;
  userId: string;
  fileName: string;
  imagekitUrl: string;
  imagekitFileId: string;
  extractedText: string;
  pineconeNamespace: string | null;
  createdAt: Date;
  deletedAt: Date | null;
};

// Queries
export async function getDocumentsByUserId(
  userId: string
): Promise<DocumentWithCounts[]> {
  return prisma.document.findMany({
    where: {
      userId,
      deletedAt: null,
    },
    select: {
      id: true,
      fileName: true,
      imagekitUrl: true,
      createdAt: true,
      pineconeNamespace: true,
      _count: {
        select: {
          chunks: true,
          questions: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function getRecentDocumentsByUserId(
  userId: string,
  limit: number = 3
): Promise<DocumentBasic[]> {
  return prisma.document.findMany({
    where: {
      userId,
      deletedAt: null,
    },
    select: {
      id: true,
      fileName: true,
      createdAt: true,
      _count: {
        select: { questions: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}

export async function getDocumentById(
  documentId: string
): Promise<DocumentFull | null> {
  return prisma.document.findUnique({
    where: { id: documentId },
  });
}

export async function getDocumentCountByUserId(userId: string): Promise<number> {
  return prisma.document.count({
    where: {
      userId,
      deletedAt: null,
    },
  });
}

export async function canUserUploadDocument(userId: string): Promise<boolean> {
  const count = await getDocumentCountByUserId(userId);
  return count < 2;
}

// Mutations
export async function createDocument(data: {
  userId: string;
  fileName: string;
  imagekitUrl: string;
  imagekitFileId: string;
  extractedText?: string;
}) {
  return prisma.document.create({
    data: {
      userId: data.userId,
      fileName: data.fileName,
      imagekitUrl: data.imagekitUrl,
      imagekitFileId: data.imagekitFileId,
      extractedText: data.extractedText || "",
    },
  });
}

export async function updateDocumentWithProcessedData(
  documentId: string,
  data: {
    extractedText: string;
    pineconeNamespace: string;
  }
) {
  return prisma.document.update({
    where: { id: documentId },
    data: {
      extractedText: data.extractedText,
      pineconeNamespace: data.pineconeNamespace,
    },
  });
}

export async function softDeleteDocument(documentId: string) {
  return prisma.document.update({
    where: { id: documentId },
    data: { deletedAt: new Date() },
  });
}

// Authorization helpers
export async function isDocumentOwnedByUser(
  documentId: string,
  userId: string
): Promise<boolean> {
  const document = await getDocumentById(documentId);
  return document?.userId === userId;
}
