import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import ImageKit from "imagekit";
import { Pinecone } from "@pinecone-database/pinecone";
import { getDocumentById, softDeleteDocument } from "@/lib/dal";

const imagekit = new ImageKit({
  publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY!,
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY!,
  urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT!,
});

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    // Get document using DAL
    const document = await getDocumentById(id);

    if (!document) {
      return NextResponse.json(
        { error: "Document not found" },
        { status: 404 }
      );
    }

    if (document.userId !== session.user.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Delete from ImageKit
    try {
      await imagekit.deleteFile(document.imagekitFileId);
    } catch (error) {
      console.error("ImageKit delete error:", error);
    }

    // Delete from Pinecone
    if (document.pineconeNamespace) {
      try {
        const pc = new Pinecone({
          apiKey: process.env.PINECONE_API_KEY!,
        });
        const index = pc.Index(process.env.PINECONE_INDEX_NAME!);
        await index.namespace(document.pineconeNamespace).deleteAll();
      } catch (error) {
        console.error("Pinecone delete error:", error);
      }
    }

    // Soft delete the document using DAL
    await softDeleteDocument(id);

    return NextResponse.json({ message: "Document deleted successfully" });
  } catch (error) {
    console.error("Delete document error:", error);
    return NextResponse.json(
      { error: "Failed to delete document" },
      { status: 500 }
    );
  }
}
