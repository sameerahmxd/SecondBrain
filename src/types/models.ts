export interface BaseEntity {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
}

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number; // every N days/weeks/months/years
  daysOfWeek?: number[]; // 0 = Sun .. 6 = Sat
  endDate?: string | null; // ISO YYYY-MM-DD
  count?: number | null;
}

export type ThemeMode = 'system' | 'light' | 'dark';
export type AccentVariant = 'zinc' | 'slate' | 'neutral' | 'stone' | 'blue';
export type DateFormatOption = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD MMM YYYY';
export type TimeFormatOption = '12h' | '24h';

export interface UserPreferences {
  display_name: string;
  theme: ThemeMode;
  accent: AccentVariant;
  timezone: string;
  date_format: DateFormatOption;
  time_format: TimeFormatOption;
  first_day_of_week: 0 | 1;
  focus_work_min: number;
  focus_short_break_min: number;
  focus_long_break_min: number;
  focus_sessions_before_long: number;
  sound_enabled: boolean;
  browser_notifications_enabled: boolean;
  reminder_lead_minutes: number;
  backup_reminder_days: number; // 0 = disabled
  last_backup_at: string | null;
  backup_banner_dismissed_at: string | null;
  dashboard_sections: string[];
  updated_at: string;
}

export interface Folder extends BaseEntity {
  scope: 'notes' | 'resources';
  name: string;
  parent_id: string | null;
  sort_order: number;
}

export interface TagItem extends BaseEntity {
  name: string;
  color: string;
}

export interface Note extends BaseEntity {
  folder_id: string | null;
  title: string;
  content_json: Record<string, unknown> | null;
  content_text: string;
  content_markdown: string;
  word_count: number;
  is_pinned: boolean;
  is_favorite: boolean;
  is_archived: boolean;
  tags: string[];
  linked_task_ids: string[];
  linked_goal_ids: string[];
  linked_topic_ids: string[];
}

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'none' | 'low' | 'medium' | 'high' | 'urgent';

export interface Subtask extends BaseEntity {
  task_id: string;
  title: string;
  is_completed: boolean;
  sort_order: number;
}

export interface Task extends BaseEntity {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  category: string;
  tags: string[];
  due_date: string | null; // YYYY-MM-DD
  due_time: string | null; // HH:mm
  recurrence_rule: RecurrenceRule | null;
  sort_order: number;
  goal_id: string | null;
  completed_at: string | null;
}

export type ReminderStatus = 'pending' | 'sent' | 'snoozed' | 'completed' | 'missed';

export interface Reminder extends BaseEntity {
  title: string;
  notes: string;
  remind_at: string; // ISO timestamptz
  timezone: string;
  recurrence_rule: RecurrenceRule | null;
  task_id: string | null;
  status: ReminderStatus;
  snoozed_until: string | null;
  last_sent_at: string | null;
  delivery_attempts: number;
}

export interface CalendarEvent extends BaseEntity {
  title: string;
  description: string;
  start_at: string; // ISO timestamptz
  end_at: string; // ISO timestamptz
  is_all_day: boolean;
  category: string;
  color: string;
  location: string;
  recurrence_rule: RecurrenceRule | null;
}

export type GoalTimeframe = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type GoalStatus = 'active' | 'completed' | 'archived';

export interface Goal extends BaseEntity {
  title: string;
  description: string;
  timeframe: GoalTimeframe;
  category: string;
  target_date: string | null;
  status: GoalStatus;
  completed_at: string | null;
}

export interface Milestone extends BaseEntity {
  goal_id: string;
  title: string;
  is_completed: boolean;
  target_date: string | null;
  sort_order: number;
}

export interface LearningPath extends BaseEntity {
  title: string;
  description: string;
  subject: string;
  target_date: string | null;
  status: 'active' | 'completed' | 'paused';
}

export type LearningTopicKind = 'topic' | 'exercise' | 'project' | 'milestone';

export interface LearningTopic extends BaseEntity {
  path_id: string;
  parent_id: string | null;
  title: string;
  kind: LearningTopicKind;
  resource_url: string;
  is_completed: boolean;
  study_minutes: number;
  linked_note_ids: string[];
  sort_order: number;
  completed_at: string | null;
}

export interface StudySession extends BaseEntity {
  path_id: string;
  topic_id: string | null;
  duration_min: number;
  notes: string;
  session_date: string; // YYYY-MM-DD
}

export type FocusMode = 'focus' | 'short_break' | 'long_break';

export interface FocusSession extends BaseEntity {
  mode: FocusMode;
  duration_min: number;
  task_id: string | null;
  started_at: string;
  ended_at: string | null;
  completed: boolean;
}

export interface JournalEntry extends BaseEntity {
  entry_date: string; // YYYY-MM-DD
  content_json: Record<string, unknown> | null;
  content_text: string;
  learned_today: string;
  tomorrow_priorities: string;
  reflection: string;
  tags: string[];
}

export type ResourceType =
  | 'website'
  | 'article'
  | 'youtube'
  | 'course'
  | 'docs'
  | 'github'
  | 'pdf'
  | 'bookmark';

export type ReadingStatus = 'to_read' | 'reading' | 'completed';

export interface Resource extends BaseEntity {
  folder_id: string | null;
  title: string;
  url: string;
  type: ResourceType;
  description: string;
  reading_status: ReadingStatus;
  is_favorite: boolean;
  tags: string[];
}

export interface InboxItem extends BaseEntity {
  content: string;
  processed_at: string | null;
  converted_to: string | null;
}

export interface AppNotification extends BaseEntity {
  reminder_id: string | null;
  title: string;
  body: string;
  channel: 'in_app' | 'browser';
  status: 'unread' | 'read' | 'dismissed';
}

export interface AppMetadata {
  key: string;
  value: string;
  updated_at: string;
}

export type StoreTableName =
  | 'notes'
  | 'folders'
  | 'tags'
  | 'tasks'
  | 'subtasks'
  | 'reminders'
  | 'events'
  | 'goals'
  | 'milestones'
  | 'learning_paths'
  | 'learning_topics'
  | 'study_sessions'
  | 'focus_sessions'
  | 'journal_entries'
  | 'resources'
  | 'inbox_items'
  | 'notifications';
