import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { QuestionList } from "@/components/QuestionList";
import { getQuestionsByUserId, parseQuestionsOptions } from "@/lib/dal";

export default async function QuestionsPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const questions = await getQuestionsByUserId(session!.user.id);
  const parsedQuestions = parseQuestionsOptions(questions);

  const formattedQuestions = parsedQuestions.map((q) => ({
    ...q,
    createdAt: q.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Questions</h1>
        <p className="text-muted-foreground mt-1">
          View all generated exam questions
        </p>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-muted-foreground">
          {formattedQuestions.length} question
          {formattedQuestions.length !== 1 ? "s" : ""} generated
        </p>
      </div>

      <QuestionList questions={formattedQuestions} />
    </div>
  );
}
