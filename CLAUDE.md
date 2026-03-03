# Examify - RAG Exam Question Generator

## Overview

Transform PDFs into exam questions using AI. Max 2 PDFs per user.

## Tech Stack

- **Frontend**: Next.js 16, Shadcn UI
- **Backend**: Next.js API Routes
- **Auth**: BetterAuth
- **Database**: PostgreSQL + Prisma
- **Storage**: ImageKit (PDFs)
- **Embeddings**: OpenAI + Pinecone
- **LLM**: LangChain + GPT-4

## Database

```prisma
model User {
  id        String @id @default(cuid())
  email     String @unique
  documents Document[]
  questions ExamQuestion[]
  @@map("users")
}

model Document {
  id             String @id @default(cuid())
  userId         String
  fileName       String
  imagekitUrl    String
  imagekitFileId String
  extractedText  String @db.Text
  pineconeNamespace String?
  createdAt      DateTime @default(now())
  deletedAt      DateTime?
  user      User @relation(fields: [userId], references: [id], onDelete: Cascade)
  chunks    DocumentChunk[]
  questions ExamQuestion[]
  @@index([userId])
  @@map("documents")
}

model DocumentChunk {
  id         String @id @default(cuid())
  documentId String
  chunkIndex Int
  content    String @db.Text
  document   Document @relation(fields: [documentId], references: [id], onDelete: Cascade)
  @@unique([documentId, chunkIndex])
  @@map("document_chunks")
}

model ExamQuestion {
  id            String @id @default(cuid())
  userId        String
  documentId    String
  questionType  String // MULTIPLE_CHOICE, SHORT_ANSWER, ESSAY
  question      String @db.Text
  options       String? @db.Text
  correctAnswer String @db.Text
  explanation   String?
  difficulty    String // EASY, MEDIUM, HARD
  createdAt     DateTime @default(now())
  user     User @relation(fields: [userId], references: [id], onDelete: Cascade)
  document Document @relation(fields: [documentId], references: [id], onDelete: Cascade)
  @@index([userId])
  @@map("exam_questions")
}
```

## API Routes

```
POST   /api/documents/upload      → Upload PDF (2 limit check)
GET    /api/documents             → List documents
DELETE /api/documents/:id         → Delete document

POST /api/questions/generate/:docId → Generate questions
GET  /api/questions                → List questions
```

## Key Code

### 1. Upload PDF (2 Limit)

```typescript
// app/api/documents/upload.ts
export async function POST(req: Request) {
  const session = await getSession();

  const count = await prisma.document.count({
    where: { userId: session.user.id, deletedAt: null },
  });

  if (count >= 2) {
    return Response.json({ error: "Max 2 PDFs" }, { status: 403 });
  }

  // Upload to ImageKit
  const imagekit = new ImageKit({
    publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT,
  });

  const file = await req.formData().then((f) => f.get("file"));
  const response = await imagekit.upload({
    file: Buffer.from(await file.arrayBuffer()),
    fileName: `${Date.now()}.pdf`,
    folder: "/examify",
  });

  // Save to DB
  const doc = await prisma.document.create({
    data: {
      userId: session.user.id,
      fileName: file.name,
      imagekitUrl: response.url,
      imagekitFileId: response.fileId,
      extractedText: "",
    },
  });

  return Response.json({ documentId: doc.id }, { status: 201 });
}
```

### 2. Process PDF (Extract & Chunk)

```typescript
// app/api/documents/process.ts
import * as pdfParse from "pdf-parse";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";

export async function POST(req: Request) {
  const { documentId, imagekitUrl } = await req.json();

  // Download PDF
  const pdf = await fetch(imagekitUrl).then((r) => r.arrayBuffer());
  const data = await pdfParse(pdf);

  // Split text
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 200,
  });

  const chunks = await splitter.splitText(data.text);

  // Save chunks
  await Promise.all(
    chunks.map((content, i) =>
      prisma.documentChunk.create({
        data: { documentId, chunkIndex: i, content },
      }),
    ),
  );

  // Create embeddings & upload to Pinecone
  const { OpenAIEmbeddings } = await import("@langchain/openai");
  const { Pinecone } = await import("@pinecone-database/pinecone");

  const embeddings = new OpenAIEmbeddings({
    modelName: "text-embedding-3-small",
  });
  const pc = new Pinecone();
  const index = pc.Index(process.env.PINECONE_INDEX_NAME);
  const ns = `${session.user.id}_${documentId}`;

  for (let i = 0; i < chunks.length; i++) {
    const vec = await embeddings.embedQuery(chunks[i]);
    await index.namespace(ns).upsert([
      {
        id: `${documentId}_${i}`,
        values: vec,
        metadata: { content: chunks[i] },
      },
    ]);
  }

  return Response.json({ chunksCount: chunks.length });
}
```

### 3. Generate Questions

```typescript
// app/api/questions/generate/[docId].ts
import { ChatOpenAI } from "@langchain/openai";
import { PromptTemplate } from "@langchain/core/prompts";

export async function POST(req: Request, { params }: any) {
  const session = await getSession();
  const { docId } = params;

  const doc = await prisma.document.findUnique({ where: { id: docId } });
  if (doc.userId !== session.user.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get chunks from Pinecone
  const { Pinecone } = await import("@pinecone-database/pinecone");
  const pc = new Pinecone();
  const index = pc.Index(process.env.PINECONE_INDEX_NAME);
  const ns = `${session.user.id}_${docId}`;

  const results = await index.namespace(ns).query({
    topK: 5,
    includeMetadata: true,
    vector: new Array(1536).fill(0.1),
  });

  const context = results.matches.map((m) => m.metadata.content).join("\n\n");

  // Generate with LangChain
  const llm = new ChatOpenAI({ modelName: "gpt-4", temperature: 0.7 });

  const prompt = PromptTemplate.fromTemplate(`
Generate 5 multiple choice questions from:

{context}

Return JSON: [{question, options: [A,B,C,D], correctAnswer, explanation, difficulty}]`);

  const chain = prompt.pipe(llm);
  const result = await chain.invoke({ context });

  const questions = JSON.parse(result.content);

  // Save questions
  await Promise.all(
    questions.map((q) =>
      prisma.examQuestion.create({
        data: {
          userId: session.user.id,
          documentId: docId,
          questionType: "MULTIPLE_CHOICE",
          question: q.question,
          options: JSON.stringify(q.options),
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          difficulty: q.difficulty,
        },
      }),
    ),
  );

  return Response.json({ count: questions.length });
}
```

## File Structure

```
examify/
├── app/
│   ├── api/
│   │   ├── documents/
│   │   │   ├── upload.ts
│   │   │   ├── process.ts
│   │   │   ├── route.ts
│   │   │   └── [id]/route.ts
│   │   └── questions/
│   │       ├── route.ts
│   │       └── generate/[docId].ts
│   └── (app)/
│       ├── documents/
│       ├── questions/
│       └── dashboard/
├── components/
│   ├── DocumentUpload.tsx
│   ├── DocumentList.tsx
│   └── QuestionList.tsx
├── lib/
│   ├── auth.ts
│   └── prisma.ts
└── prisma/
    └── schema.prisma
```

## Env Variables

```
DATABASE_URL=postgresql://...
BETTER_AUTH_SECRET=...
OPENAI_API_KEY=sk-...
PINECONE_API_KEY=pc-...
PINECONE_INDEX_NAME=examify
NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY=...
IMAGEKIT_PRIVATE_KEY=...
NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/...
```

## Setup

```bash
npm install
npx prisma migrate dev --name init
npm run dev
```

## Flow

```
Upload PDF → ImageKit
    ↓
Extract text → Create chunks
    ↓
Create embeddings → Pinecone
    ↓
Save chunks → PostgreSQL
    ↓
Query Pinecone + LangChain
    ↓
Generate questions
    ↓
Save → Database
```

## Features

✅ Max 2 PDF uploads  
✅ PDF extraction  
✅ RAG with Pinecone  
✅ AI question generation  
✅ Multiple question types  
✅ BetterAuth  
✅ PostgreSQL + Prisma  
✅ Shadcn UI

## Install

```bash
npm install next react prisma @prisma/client better-auth shadcn-ui langchain @langchain/openai @pinecone-database/pinecone imagekit pdf-parse openai
```
