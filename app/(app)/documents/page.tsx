import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { DocumentUpload } from "@/components/DocumentUpload";
import { DocumentList } from "@/components/DocumentList";
import { getDocumentsByUserId } from "@/lib/dal";

export default async function DocumentsPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const documents = await getDocumentsByUserId(session!.user.id);

  const formattedDocuments = documents.map((doc) => ({
    ...doc,
    createdAt: doc.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Documents</h1>
        <p className="text-muted-foreground mt-1">
          Upload and manage your PDF documents
        </p>
      </div>

      <DocumentUpload currentDocumentCount={documents.length} />

      <div>
        <h2 className="text-xl font-semibold mb-4">Your Documents</h2>
        <DocumentList documents={formattedDocuments} />
      </div>
    </div>
  );
}
