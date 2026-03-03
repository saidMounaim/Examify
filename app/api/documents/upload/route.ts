import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import ImageKit from "imagekit";
import pdfParse from "pdf-parse";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { OpenAIEmbeddings } from "@langchain/openai";
import { Pinecone } from "@pinecone-database/pinecone";
import {
  canUserUploadDocument,
  createDocument,
  updateDocumentWithProcessedData,
} from "@/lib/dal";
import { createDocumentChunks } from "@/lib/dal";

const imagekit = new ImageKit({
  publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY!,
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY!,
  urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT!,
});

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check 2-document limit using DAL
    const canUpload = await canUserUploadDocument(session.user.id);

    if (!canUpload) {
      return NextResponse.json(
        { error: "Maximum 2 PDFs allowed. Please delete one to upload more." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json(
        { error: "Only PDF files are allowed" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Upload to ImageKit
    const uploadResponse = await imagekit.upload({
      file: buffer,
      fileName: `${Date.now()}-${file.name}`,
      folder: "/examify",
    });

    // Create document record using DAL
    const document = await createDocument({
      userId: session.user.id,
      fileName: file.name,
      imagekitUrl: uploadResponse.url,
      imagekitFileId: uploadResponse.fileId,
    });

    // Auto-process: Extract text from PDF
    const pdfData = await pdfParse(buffer);
    const extractedText = pdfData.text;

    // Split text into chunks
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
    });

    const chunks = await splitter.splitText(extractedText);

    // Save chunks to database using DAL
    await createDocumentChunks(document.id, chunks);

    // Create embeddings and upload to Pinecone
    const embeddings = new OpenAIEmbeddings({
      modelName: "text-embedding-3-small",
      dimensions: 1024,
    });

    const pc = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY!,
    });

    const index = pc.Index(process.env.PINECONE_INDEX_NAME!);
    const namespace = `${session.user.id}_${document.id}`;

    // Create embeddings and upsert to Pinecone
    for (let i = 0; i < chunks.length; i++) {
      const vector = await embeddings.embedQuery(chunks[i]);
      await index.namespace(namespace).upsert([
        {
          id: `${document.id}_${i}`,
          values: vector,
          metadata: {
            content: chunks[i],
            documentId: document.id,
            chunkIndex: i,
          },
        },
      ]);
    }

    // Update document with extracted text and namespace using DAL
    await updateDocumentWithProcessedData(document.id, {
      extractedText,
      pineconeNamespace: namespace,
    });

    return NextResponse.json(
      {
        documentId: document.id,
        fileName: file.name,
        chunksCount: chunks.length,
        message: "Document uploaded and processed successfully",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload and process document" },
      { status: 500 }
    );
  }
}
