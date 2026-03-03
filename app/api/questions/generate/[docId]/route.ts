import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { ChatOpenAI } from "@langchain/openai";
import { PromptTemplate } from "@langchain/core/prompts";
import { Pinecone } from "@pinecone-database/pinecone";
import { OpenAIEmbeddings } from "@langchain/openai";
import {
  getDocumentById,
  createQuestions,
  type QuestionType,
  type Difficulty,
} from "@/lib/dal";

interface GeneratedQuestion {
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  difficulty: string;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ docId: string }> }
) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { docId } = await params;

    // Get document using DAL
    const document = await getDocumentById(docId);

    if (!document) {
      return NextResponse.json(
        { error: "Document not found" },
        { status: 404 }
      );
    }

    if (document.userId !== session.user.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!document.pineconeNamespace) {
      return NextResponse.json(
        { error: "Document has not been processed yet" },
        { status: 400 }
      );
    }

    // Get request body for optional parameters
    let questionCount = 5;
    let questionType: QuestionType = "MULTIPLE_CHOICE";
    try {
      const body = await req.json();
      questionCount = body.count || 5;
      questionType = body.type || "MULTIPLE_CHOICE";
    } catch {
      // Use defaults if no body
    }

    // Query Pinecone for relevant chunks
    const pc = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY!,
    });

    const index = pc.Index(process.env.PINECONE_INDEX_NAME!);
    const embeddings = new OpenAIEmbeddings({
      modelName: "text-embedding-3-small",
      dimensions: 1024,
    });

    // Create a query embedding based on the document topic
    const queryVector = await embeddings.embedQuery(
      "Generate exam questions about the main topics and concepts"
    );

    const results = await index.namespace(document.pineconeNamespace).query({
      topK: 10,
      includeMetadata: true,
      vector: queryVector,
    });

    const context = results.matches
      .map((match) => match.metadata?.content)
      .filter(Boolean)
      .join("\n\n");

    if (!context) {
      return NextResponse.json(
        { error: "No content found to generate questions from" },
        { status: 400 }
      );
    }

    // Generate questions with LangChain
    const llm = new ChatOpenAI({
      modelName: "gpt-4",
      temperature: 0.7,
    });

    let promptTemplate: string;

    if (questionType === "MULTIPLE_CHOICE") {
      promptTemplate = `Based on the following content, generate {count} multiple choice exam questions.
Each question should test understanding of key concepts.

Content:
{context}

Return a JSON array with this exact format (no markdown, just pure JSON):
[
  {{
    "question": "The question text",
    "options": ["A. Option 1", "B. Option 2", "C. Option 3", "D. Option 4"],
    "correctAnswer": "A",
    "explanation": "Brief explanation of why this is correct",
    "difficulty": "EASY" | "MEDIUM" | "HARD"
  }}
]

Generate exactly {count} questions with varying difficulty levels.`;
    } else if (questionType === "SHORT_ANSWER") {
      promptTemplate = `Based on the following content, generate {count} short answer exam questions.
Each question should require a brief written response.

Content:
{context}

Return a JSON array with this exact format (no markdown, just pure JSON):
[
  {{
    "question": "The question text",
    "options": null,
    "correctAnswer": "The expected short answer",
    "explanation": "Additional context or grading criteria",
    "difficulty": "EASY" | "MEDIUM" | "HARD"
  }}
]

Generate exactly {count} questions with varying difficulty levels.`;
    } else {
      promptTemplate = `Based on the following content, generate {count} essay exam questions.
Each question should require a detailed written response.

Content:
{context}

Return a JSON array with this exact format (no markdown, just pure JSON):
[
  {{
    "question": "The essay question",
    "options": null,
    "correctAnswer": "Key points that should be covered in the answer",
    "explanation": "Grading rubric or criteria",
    "difficulty": "EASY" | "MEDIUM" | "HARD"
  }}
]

Generate exactly {count} questions with varying difficulty levels.`;
    }

    const prompt = PromptTemplate.fromTemplate(promptTemplate);
    const chain = prompt.pipe(llm);

    const result = await chain.invoke({
      context,
      count: questionCount.toString(),
    });

    // Parse the generated questions
    let questions: GeneratedQuestion[];
    try {
      const content =
        typeof result.content === "string"
          ? result.content
          : JSON.stringify(result.content);
      // Remove any markdown code blocks if present
      const cleanContent = content
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();
      questions = JSON.parse(cleanContent);
    } catch (parseError) {
      console.error("Parse error:", parseError);
      return NextResponse.json(
        { error: "Failed to parse generated questions" },
        { status: 500 }
      );
    }

    // Save questions to database using DAL
    const savedQuestions = await createQuestions(
      questions.map((q) => ({
        userId: session.user.id,
        documentId: docId,
        questionType,
        question: q.question,
        options: q.options || null,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation || null,
        difficulty: (q.difficulty || "MEDIUM") as Difficulty,
      }))
    );

    return NextResponse.json({
      count: savedQuestions.length,
      questions: savedQuestions,
    });
  } catch (error) {
    console.error("Generate questions error:", error);
    return NextResponse.json(
      { error: "Failed to generate questions" },
      { status: 500 }
    );
  }
}
