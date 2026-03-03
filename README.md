# Examify

[![Built with Claude Code](https://img.shields.io/badge/Built%20with-Claude%20Code-blueviolet)](https://claude.ai/claude-code)

Transform PDFs into exam questions using AI-powered RAG (Retrieval-Augmented Generation).

> This project was developed using [Claude Code](https://claude.ai/claude-code), Anthropic's AI-powered coding assistant.

## Features

- Upload up to 2 PDF documents per user
- Automatic text extraction and chunking
- Vector embeddings stored in Pinecone for semantic search
- AI-generated exam questions using GPT-4
- Multiple question types: Multiple Choice, Short Answer, Essay
- Difficulty levels: Easy, Medium, Hard

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **UI**: Shadcn UI + Tailwind CSS
- **Authentication**: BetterAuth
- **Database**: PostgreSQL + Prisma
- **File Storage**: ImageKit
- **Vector Database**: Pinecone
- **Embeddings**: OpenAI text-embedding-3-small
- **LLM**: GPT-4 via LangChain

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL database
- Pinecone account
- OpenAI API key
- ImageKit account

### Installation

```bash
# Clone the repository
git clone https://github.com/saidMounaim/Examify.git
cd examify

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env
# Edit .env with your credentials

# Run database migrations
npx prisma migrate dev

# Start the development server
npm run dev
```

### Environment Variables

```env
# Database
DATABASE_URL=postgresql://...

# Authentication
BETTER_AUTH_SECRET=your-secret-key

# OpenAI
OPENAI_API_KEY=sk-...

# Pinecone
PINECONE_API_KEY=pc-...
PINECONE_INDEX_NAME=examify

# ImageKit
NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY=public_...
IMAGEKIT_PRIVATE_KEY=private_...
NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT=https://ik.imagekit.io/...
```

## Project Structure

```
examify/
├── app/
│   ├── api/
│   │   ├── auth/[...all]/      # BetterAuth handler
│   │   ├── documents/
│   │   │   ├── route.ts        # GET: List documents
│   │   │   ├── upload/         # POST: Upload PDF
│   │   │   └── [id]/           # DELETE: Remove document
│   │   └── questions/
│   │       ├── route.ts        # GET/DELETE: List/delete questions
│   │       └── generate/[docId]/ # POST: Generate questions
│   └── (app)/
│       ├── dashboard/          # User dashboard
│       ├── documents/          # Document management
│       └── questions/          # Question viewer
├── components/
│   ├── ui/                     # Shadcn components
│   ├── DocumentUpload.tsx
│   ├── DocumentList.tsx
│   └── QuestionList.tsx
├── lib/
│   ├── dal/                    # Data Access Layer
│   │   ├── index.ts
│   │   ├── documents.ts
│   │   ├── document-chunks.ts
│   │   └── questions.ts
│   ├── auth.ts                 # BetterAuth config
│   ├── auth-client.ts          # Client-side auth
│   ├── prisma.ts               # Prisma client
│   └── utils.ts
└── prisma/
    └── schema.prisma           # Database schema
```

## Data Access Layer (DAL)

All database operations are centralized in `lib/dal/` for better maintainability and testability.

### Documents

```typescript
import {
  getDocumentsByUserId,
  getDocumentById,
  createDocument,
  softDeleteDocument,
  canUserUploadDocument,
} from "@/lib/dal";

// List user's documents
const docs = await getDocumentsByUserId(userId);

// Check upload limit
const canUpload = await canUserUploadDocument(userId);

// Create document
const doc = await createDocument({
  userId,
  fileName: "exam.pdf",
  imagekitUrl: "https://...",
  imagekitFileId: "file_123",
});

// Soft delete
await softDeleteDocument(documentId);
```

### Questions

```typescript
import {
  getQuestionsByUserId,
  createQuestions,
  deleteQuestion,
  parseQuestionsOptions,
} from "@/lib/dal";

// List questions
const questions = await getQuestionsByUserId(userId, documentId);

// Parse JSON options
const parsed = parseQuestionsOptions(questions);

// Create questions
await createQuestions([
  {
    userId,
    documentId,
    questionType: "MULTIPLE_CHOICE",
    question: "What is...?",
    options: ["A. Option 1", "B. Option 2"],
    correctAnswer: "A",
    explanation: "Because...",
    difficulty: "MEDIUM",
  },
]);

// Delete question
await deleteQuestion(questionId);
```

## API Reference

### Documents

| Method | Endpoint                | Description           |
| ------ | ----------------------- | --------------------- |
| GET    | `/api/documents`        | List user's documents |
| POST   | `/api/documents/upload` | Upload PDF (max 2)    |
| DELETE | `/api/documents/:id`    | Delete document       |

### Questions

| Method | Endpoint                         | Description        |
| ------ | -------------------------------- | ------------------ |
| GET    | `/api/questions`                 | List questions     |
| GET    | `/api/questions?documentId=xxx`  | Filter by document |
| DELETE | `/api/questions?id=xxx`          | Delete question    |
| POST   | `/api/questions/generate/:docId` | Generate questions |

#### Generate Questions Request

```json
{
  "count": 5,
  "type": "MULTIPLE_CHOICE"
}
```

Type options: `MULTIPLE_CHOICE`, `SHORT_ANSWER`, `ESSAY`

## Database Schema

```prisma
model Document {
  id                String    @id @default(cuid())
  userId            String
  fileName          String
  imagekitUrl       String
  imagekitFileId    String
  extractedText     String    @db.Text
  pineconeNamespace String?
  createdAt         DateTime  @default(now())
  deletedAt         DateTime?

  user      User            @relation(...)
  chunks    DocumentChunk[]
  questions ExamQuestion[]
}

model ExamQuestion {
  id            String   @id @default(cuid())
  userId        String
  documentId    String
  questionType  String   // MULTIPLE_CHOICE, SHORT_ANSWER, ESSAY
  question      String   @db.Text
  options       String?  @db.Text
  correctAnswer String   @db.Text
  explanation   String?
  difficulty    String   // EASY, MEDIUM, HARD
  createdAt     DateTime @default(now())

  user     User     @relation(...)
  document Document @relation(...)
}
```

## How It Works

```
1. Upload PDF
   └── Store in ImageKit
   └── Create document record

2. Process PDF
   └── Extract text with pdf-parse
   └── Split into chunks (1000 chars, 200 overlap)
   └── Store chunks in PostgreSQL

3. Create Embeddings
   └── Generate vectors with OpenAI
   └── Store in Pinecone namespace

4. Generate Questions
   └── Query Pinecone for relevant chunks
   └── Send context to GPT-4
   └── Parse and save questions
```

## License

MIT
