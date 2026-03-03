"use client";

import { useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  HelpCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  FileText,
} from "lucide-react";

interface Question {
  id: string;
  questionType: string;
  question: string;
  options: string[] | null;
  correctAnswer: string;
  explanation: string | null;
  difficulty: string;
  createdAt: string;
  document: {
    id: string;
    fileName: string;
  };
}

interface QuestionListProps {
  questions: Question[];
}

function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const variant =
    difficulty === "EASY"
      ? "success"
      : difficulty === "HARD"
        ? "destructive"
        : "warning";

  return <Badge variant={variant}>{difficulty}</Badge>;
}

function QuestionTypeBadge({ type }: { type: string }) {
  const label = type.replace(/_/g, " ");
  return <Badge variant="outline">{label}</Badge>;
}

function QuestionCard({ question }: { question: Question }) {
  const [showAnswer, setShowAnswer] = useState(false);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <CardTitle className="text-lg font-medium flex items-start gap-2">
              <HelpCircle className="h-5 w-5 mt-0.5 flex-shrink-0 text-primary" />
              <span>{question.question}</span>
            </CardTitle>
            <CardDescription className="mt-2 flex items-center gap-2">
              <FileText className="h-4 w-4" />
              {question.document.fileName}
            </CardDescription>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <DifficultyBadge difficulty={question.difficulty} />
            <QuestionTypeBadge type={question.questionType} />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {question.options && (
          <div className="space-y-2 mb-4">
            {question.options.map((option, index) => (
              <div
                key={index}
                className={`p-3 rounded-lg border ${
                  showAnswer && option.startsWith(question.correctAnswer)
                    ? "bg-green-50 border-green-200 dark:bg-green-950 dark:border-green-800"
                    : "bg-muted/50"
                }`}
              >
                <div className="flex items-center gap-2">
                  {showAnswer && option.startsWith(question.correctAnswer) && (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  )}
                  <span>{option}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowAnswer(!showAnswer)}
          className="w-full"
        >
          {showAnswer ? (
            <>
              <ChevronUp className="h-4 w-4 mr-2" />
              Hide Answer
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 mr-2" />
              Show Answer
            </>
          )}
        </Button>

        {showAnswer && (
          <div className="mt-4 space-y-3">
            {!question.options && (
              <div className="p-3 bg-green-50 dark:bg-green-950 rounded-lg border border-green-200 dark:border-green-800">
                <p className="font-medium text-green-800 dark:text-green-200">
                  Answer:
                </p>
                <p className="text-green-700 dark:text-green-300">
                  {question.correctAnswer}
                </p>
              </div>
            )}

            {question.explanation && (
              <div className="p-3 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800">
                <p className="font-medium text-blue-800 dark:text-blue-200">
                  Explanation:
                </p>
                <p className="text-blue-700 dark:text-blue-300">
                  {question.explanation}
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function QuestionList({ questions }: QuestionListProps) {
  if (questions.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center">
          <HelpCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <p className="text-lg font-medium">No questions yet</p>
          <p className="text-muted-foreground">
            Generate questions from your uploaded documents to see them here.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {questions.map((question) => (
        <QuestionCard key={question.id} question={question} />
      ))}
    </div>
  );
}
