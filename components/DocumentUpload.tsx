"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Upload, FileText, Loader2, CheckCircle } from "lucide-react";

interface DocumentUploadProps {
  currentDocumentCount: number;
}

export function DocumentUpload({ currentDocumentCount }: DocumentUploadProps) {
  const router = useRouter();
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canUpload = currentDocumentCount < 2;

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);

      if (!canUpload) {
        setError("Maximum 2 PDFs allowed. Delete one to upload more.");
        return;
      }

      const file = e.dataTransfer.files[0];
      if (file) {
        uploadFile(file);
      }
    },
    [canUpload]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (!canUpload) {
        setError("Maximum 2 PDFs allowed. Delete one to upload more.");
        return;
      }

      const file = e.target.files?.[0];
      if (file) {
        uploadFile(file);
      }
    },
    [canUpload]
  );

  const uploadFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Only PDF files are allowed");
      return;
    }

    setIsUploading(true);
    setError(null);
    setSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Upload failed");
      }

      setSuccess(
        `Successfully uploaded "${data.fileName}" with ${data.chunksCount} chunks processed`
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Upload className="h-5 w-5" />
          Upload PDF
        </CardTitle>
        <CardDescription>
          Upload a PDF to generate exam questions. Maximum 2 PDFs allowed (
          {currentDocumentCount}/2 used).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert variant="success" className="mb-4">
            <CheckCircle className="h-4 w-4" />
            <AlertDescription>{success}</AlertDescription>
          </Alert>
        )}

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`
            border-2 border-dashed rounded-lg p-8 text-center transition-colors
            ${isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/25"}
            ${!canUpload ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:border-primary"}
          `}
        >
          {isUploading ? (
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="h-10 w-10 text-primary animate-spin" />
              <p className="text-muted-foreground">
                Uploading and processing PDF...
              </p>
              <p className="text-sm text-muted-foreground">
                This may take a moment while we extract text and create
                embeddings.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <FileText className="h-10 w-10 text-muted-foreground" />
              <div>
                <p className="text-lg font-medium">
                  {canUpload
                    ? "Drop your PDF here or click to browse"
                    : "Upload limit reached"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {canUpload
                    ? "PDF files only, max 10MB"
                    : "Delete a document to upload more"}
                </p>
              </div>
              {canUpload && (
                <label>
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                    disabled={!canUpload || isUploading}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canUpload || isUploading}
                    asChild
                  >
                    <span>Select PDF</span>
                  </Button>
                </label>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
