import { prisma } from "@/lib/prisma";

// Types
export type QuestionType = "MULTIPLE_CHOICE" | "SHORT_ANSWER" | "ESSAY";
export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export type QuestionWithDocument = {
  id: string;
  questionType: string;
  question: string;
  options: string | null;
  correctAnswer: string;
  explanation: string | null;
  difficulty: string;
  createdAt: Date;
  document: {
    id: string;
    fileName: string;
  };
};

export type QuestionWithParsedOptions = Omit<QuestionWithDocument, "options"> & {
  options: string[] | null;
};

export type QuestionBasic = {
  id: string;
  userId: string;
  documentId: string;
  questionType: string;
  question: string;
  options: string | null;
  correctAnswer: string;
  explanation: string | null;
  difficulty: string;
  createdAt: Date;
};

// Queries
export async function getQuestionsByUserId(
  userId: string,
  documentId?: string
): Promise<QuestionWithDocument[]> {
  const where: {
    userId: string;
    documentId?: string;
    document?: { deletedAt: null };
  } = {
    userId,
    document: { deletedAt: null },
  };

  if (documentId) {
    where.documentId = documentId;
  }

  return prisma.examQuestion.findMany({
    where,
    select: {
      id: true,
      questionType: true,
      question: true,
      options: true,
      correctAnswer: true,
      explanation: true,
      difficulty: true,
      createdAt: true,
      document: {
        select: {
          id: true,
          fileName: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

export async function getQuestionById(
  questionId: string
): Promise<QuestionBasic | null> {
  return prisma.examQuestion.findUnique({
    where: { id: questionId },
  });
}

export async function getQuestionCountByUserId(userId: string): Promise<number> {
  return prisma.examQuestion.count({
    where: {
      userId,
      document: { deletedAt: null },
    },
  });
}

// Mutations
export async function createQuestion(data: {
  userId: string;
  documentId: string;
  questionType: QuestionType;
  question: string;
  options: string[] | null;
  correctAnswer: string;
  explanation: string | null;
  difficulty: Difficulty;
}) {
  return prisma.examQuestion.create({
    data: {
      userId: data.userId,
      documentId: data.documentId,
      questionType: data.questionType,
      question: data.question,
      options: data.options ? JSON.stringify(data.options) : null,
      correctAnswer: data.correctAnswer,
      explanation: data.explanation,
      difficulty: data.difficulty,
    },
  });
}

export async function createQuestions(
  questions: Array<{
    userId: string;
    documentId: string;
    questionType: QuestionType;
    question: string;
    options: string[] | null;
    correctAnswer: string;
    explanation: string | null;
    difficulty: Difficulty;
  }>
) {
  return Promise.all(questions.map((q) => createQuestion(q)));
}

export async function deleteQuestion(questionId: string) {
  return prisma.examQuestion.delete({
    where: { id: questionId },
  });
}

// Authorization helpers
export async function isQuestionOwnedByUser(
  questionId: string,
  userId: string
): Promise<boolean> {
  const question = await getQuestionById(questionId);
  return question?.userId === userId;
}

// Transformers
export function parseQuestionOptions(
  question: QuestionWithDocument
): QuestionWithParsedOptions {
  return {
    ...question,
    options: question.options ? JSON.parse(question.options) : null,
  };
}

export function parseQuestionsOptions(
  questions: QuestionWithDocument[]
): QuestionWithParsedOptions[] {
  return questions.map(parseQuestionOptions);
}
