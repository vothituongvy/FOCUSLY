export type AuthStackParams = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type TabParams = {
  Dashboard: undefined;
  Plan: undefined;
  Focus: { taskId?: string; quickStart?: number } | undefined;
  Learn: undefined;
  Community: undefined;
  Profile: undefined;
};

export type AppStackParams = {
  Tabs: undefined;
  TaskEdit: { taskId?: string; subjectId?: string | null; scheduledDate?: string } | undefined;
  SubjectEdit: { subjectId?: string } | undefined;
  Journal: undefined;
  // Phase 2-3
  Review: { deckId?: string } | undefined;
  QuizTake: { quizId: string };
  Materials: undefined;
  AIChat: { materialId?: string; conversationId?: string } | undefined;
  AICoach: undefined;
  Notifications: undefined;
  Analytics: undefined;
  // Bổ sung cho bằng bản Web
  History: undefined;
  Guide: undefined;
  MaterialDetail: { materialId: string };
  MaterialAdd: { kind?: 'link' | 'text' | 'file' } | undefined;
  DeckEdit: { deckId?: string; fromFile?: boolean } | undefined;
  QuizEdit: { quizId?: string; fromFile?: boolean } | undefined;
  Preferences: undefined;
  ShieldSettings: undefined;
  NotificationSettings: undefined;
  Security: undefined;
  Mistakes: undefined;
  LearnProgress: undefined;
  Goals: undefined;
  // Học cùng nhau, ôn thi, thư viện, lớp học
  Friends: undefined;
  Rooms: { code?: string } | undefined;
  Room: { roomId: string };
  WeeklyReport: undefined;
  Exams: undefined;
  ExamDetail: { examId: string };
  ExamEdit: { examId?: string } | undefined;
  Library: undefined;
  Classes: undefined;
  ClassDetail: { classId: string };
  Chats: undefined;
  Feedback: undefined;
  Games: undefined;
  Garden: undefined;
  PlayTogether: { code?: string; roomId?: string; challengeId?: string; togetherCode?: string; gardenCode?: string } | undefined;
  AdminHome: undefined;
  AdminFeedback: undefined;
  AdminUsers: undefined;
  AdminLibrary: undefined;
  AdminBroadcast: undefined;
  AdminAlerts: undefined;
  ChatThread: { chatId: string };
};
