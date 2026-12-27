// Minimal Supabase type definitions generated from schema.sql for typed clients.
// Keep in sync with Supabase DB schema when tables or columns change.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          nickname: string;
          real_name: string;
          favorite_genres: string[] | null;
          recommended_book: string | null;
          profile_emoji: string | null;
          profile_bg_color: string | null;
          role: "pending" | "member" | "admin";
          is_deactivated: boolean;
          expires_at: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id: string;
          nickname: string;
          real_name: string;
          favorite_genres?: string[] | null;
          recommended_book?: string | null;
          profile_emoji?: string | null;
          profile_bg_color?: string | null;
          role?: "pending" | "member" | "admin";
          is_deactivated?: boolean;
          expires_at?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["users"]["Insert"]>;
        Relationships: [];
      };
      user_profiles: {
        Row: {
          user_id: string;
          profile_image_url: string | null;
          profile_decoration: string;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          user_id: string;
          profile_image_url?: string | null;
          profile_decoration?: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["user_profiles"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "user_profiles_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      summer_palette_boards: {
        Row: {
          user_id: string;
          board: Json;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          user_id: string;
          board: Json;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["summer_palette_boards"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "summer_palette_boards_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      reading_log_books: {
        Row: {
          id: string; user_id: string; title: string; author: string | null;
          genre: string | null; finished_on: string; rating: number | null;
          one_line_review: string | null; isbn: string | null; publisher: string | null;
          thumbnail_url: string | null; book_url: string | null;
          created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; user_id: string; title: string; author?: string | null;
          genre?: string | null; finished_on: string; rating?: number | null;
          one_line_review?: string | null; isbn?: string | null; publisher?: string | null;
          thumbnail_url?: string | null; book_url?: string | null;
          created_at?: string; updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["reading_log_books"]["Insert"]>;
        Relationships: [{ foreignKeyName: "reading_log_books_user_id_fkey"; columns: ["user_id"]; referencedRelation: "users"; referencedColumns: ["id"] }];
      };
      year_in_review_recommendations: {
        Row: {
          user_id: string; year: number; recommendations: Json; source_hash: string;
          model: string; generation_count: number; generated_at: string;
        };
        Insert: {
          user_id: string; year: number; recommendations: Json; source_hash: string;
          model: string; generation_count?: number; generated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["year_in_review_recommendations"]["Insert"]>;
        Relationships: [{ foreignKeyName: "year_in_review_recommendations_user_id_fkey"; columns: ["user_id"]; referencedRelation: "users"; referencedColumns: ["id"] }];
      };
      year_in_review_generation_claims: {
        Row: { user_id: string; year: number; token: string; claimed_at: string };
        Insert: { user_id: string; year: number; token: string; claimed_at?: string };
        Update: Partial<Database["public"]["Tables"]["year_in_review_generation_claims"]["Insert"]>;
        Relationships: [{ foreignKeyName: "year_in_review_generation_claims_user_id_fkey"; columns: ["user_id"]; referencedRelation: "users"; referencedColumns: ["id"] }];
      };
      schedules: {
        Row: {
          id: string;
          date: string;
          place: string;
          book_title: string;
          book_link: string | null;
          genre_tag: string | null;
          cohort: number | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          date: string;
          place: string;
          book_title: string;
          book_link?: string | null;
          genre_tag?: string | null;
          cohort?: number | null;
          created_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["schedules"]["Insert"]>;
        Relationships: [];
      };
      schedule_attendees: {
        Row: {
          schedule_id: string;
          user_id: string;
          is_attending: boolean | null;
          requested_attending: boolean | null;
          actual_attended: boolean | null;
          fee_paid: boolean | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          schedule_id: string;
          user_id: string;
          is_attending?: boolean | null;
          requested_attending?: boolean | null;
          actual_attended?: boolean | null;
          fee_paid?: boolean | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["schedule_attendees"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "schedule_attendees_schedule_id_fkey";
            columns: ["schedule_id"];
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "schedule_attendees_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      schedule_timetable_items: {
        Row: {
          id: string;
          schedule_id: string;
          position: number;
          start_time: string;
          end_time: string;
          detail: string;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          schedule_id: string;
          position: number;
          start_time: string;
          end_time: string;
          detail: string;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["schedule_timetable_items"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "schedule_timetable_items_schedule_id_fkey";
            columns: ["schedule_id"];
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
        ];
      };
      reviews: {
        Row: {
          id: string;
          schedule_id: string | null;
          author_id: string | null;
          title: string;
          content_rich: string;
          content_markdown: string | null;
          view_count: number;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          schedule_id?: string | null;
          author_id?: string | null;
          title: string;
          content_rich: string;
          content_markdown?: string | null;
          view_count?: number;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["reviews"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "reviews_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reviews_schedule_id_fkey";
            columns: ["schedule_id"];
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
        ];
      };
      review_spellcheck_uses: {
        Row: {
          review_id: string;
          user_id: string;
          used_at: string;
        };
        Insert: {
          review_id: string;
          user_id: string;
          used_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_spellcheck_uses"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_spellcheck_uses_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      review_spellcheck_drafts: {
        Row: {
          review_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          review_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_spellcheck_drafts"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_spellcheck_drafts_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      review_comments: {
        Row: {
          id: string;
          review_id: string | null;
          author_id: string | null;
          body: string;
          image_paths: string[];
          created_at: string | null;
        };
        Insert: {
          id?: string;
          review_id?: string | null;
          author_id?: string | null;
          body: string;
          image_paths?: string[];
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_comments"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_comments_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_comments_review_id_fkey";
            columns: ["review_id"];
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      review_highlights: {
        Row: {
          id: string;
          review_id: string | null;
          author_id: string | null;
          highlight_text: string;
          start_pos: number | null;
          end_pos: number | null;
          reaction: string[] | null;
          comment: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          review_id?: string | null;
          author_id?: string | null;
          highlight_text: string;
          start_pos?: number | null;
          end_pos?: number | null;
          reaction?: string[] | null;
          comment?: string | null;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_highlights"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_highlights_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_highlights_review_id_fkey";
            columns: ["review_id"];
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      highlight_comments: {
        Row: {
          id: string;
          highlight_id: string | null;
          author_id: string | null;
          body: string;
          image_paths: string[];
          created_at: string | null;
        };
        Insert: {
          id?: string;
          highlight_id?: string | null;
          author_id?: string | null;
          body: string;
          image_paths?: string[];
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["highlight_comments"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "highlight_comments_highlight_id_fkey";
            columns: ["highlight_id"];
            referencedRelation: "review_highlights";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "highlight_comments_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      highlight_comment_replies: {
        Row: {
          id: string;
          comment_id: string | null;
          author_id: string | null;
          body: string;
          image_paths: string[];
          created_at: string | null;
        };
        Insert: {
          id?: string;
          comment_id?: string | null;
          author_id?: string | null;
          body: string;
          image_paths?: string[];
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["highlight_comment_replies"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "highlight_comment_replies_comment_id_fkey";
            columns: ["comment_id"];
            referencedRelation: "highlight_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "highlight_comment_replies_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      highlight_notifications: {
        Row: {
          id: string;
          recipient_id: string;
          actor_id: string | null;
          actor_nickname: string;
          kind:
            | "highlight"
            | "comment"
            | "reply"
            | "highlight_reaction"
            | "comment_reaction";
          review_id: string | null;
          highlight_id: string | null;
          comment_id: string | null;
          reply_id: string | null;
          excerpt: string;
          source_table: string;
          source_id: string;
          created_at: string;
          read_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      highlight_reactions: {
        Row: {
          id: string;
          highlight_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          highlight_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["highlight_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "highlight_reactions_highlight_id_fkey";
            columns: ["highlight_id"];
            referencedRelation: "review_highlights";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "highlight_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      highlight_comment_reactions: {
        Row: {
          id: string;
          comment_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          comment_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["highlight_comment_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "highlight_comment_reactions_comment_id_fkey";
            columns: ["comment_id"];
            referencedRelation: "highlight_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "highlight_comment_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      review_reactions: {
        Row: {
          id: string;
          review_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          review_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_reactions_review_id_fkey";
            columns: ["review_id"];
            referencedRelation: "reviews";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      quotes: {
        Row: {
          id: string;
          schedule_id: string | null;
          author_id: string | null;
          page_number: string | null;
          text: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          schedule_id?: string | null;
          author_id?: string | null;
          page_number?: string | null;
          text: string;
          created_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["quotes"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "quotes_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_schedule_id_fkey";
            columns: ["schedule_id"];
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_reactions: {
        Row: {
          id: string;
          quote_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          quote_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["quote_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "quote_reactions_quote_id_fkey";
            columns: ["quote_id"];
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      topics: {
        Row: {
          id: string;
          schedule_id: string | null;
          author_id: string | null;
          title: string;
          body_rich: Json;
          body_markdown: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          schedule_id?: string | null;
          author_id?: string | null;
          title: string;
          body_rich: Json;
          body_markdown?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["topics"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "topics_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "topics_schedule_id_fkey";
            columns: ["schedule_id"];
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
        ];
      };
      topic_comments: {
        Row: {
          id: string;
          topic_id: string | null;
          author_id: string | null;
          body: string;
          image_paths: string[];
          created_at: string | null;
        };
        Insert: {
          id?: string;
          topic_id?: string | null;
          author_id?: string | null;
          body: string;
          image_paths?: string[];
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["topic_comments"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "topic_comments_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "topic_comments_topic_id_fkey";
            columns: ["topic_id"];
            referencedRelation: "topics";
            referencedColumns: ["id"];
          },
        ];
      };
      review_comment_replies: {
        Row: {
          id: string;
          comment_id: string | null;
          author_id: string | null;
          body: string;
          image_paths: string[];
          created_at: string | null;
        };
        Insert: {
          id?: string;
          comment_id?: string | null;
          author_id?: string | null;
          body: string;
          image_paths?: string[];
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_comment_replies"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_comment_replies_comment_id_fkey";
            columns: ["comment_id"];
            referencedRelation: "review_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_comment_replies_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      topic_comment_replies: {
        Row: {
          id: string;
          comment_id: string | null;
          author_id: string | null;
          body: string;
          image_paths: string[];
          created_at: string | null;
        };
        Insert: {
          id?: string;
          comment_id?: string | null;
          author_id?: string | null;
          body: string;
          image_paths?: string[];
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["topic_comment_replies"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "topic_comment_replies_comment_id_fkey";
            columns: ["comment_id"];
            referencedRelation: "topic_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "topic_comment_replies_author_id_fkey";
            columns: ["author_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      review_comment_reply_reactions: {
        Row: {
          id: string;
          reply_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          reply_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_comment_reply_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_comment_reply_reactions_reply_id_fkey";
            columns: ["reply_id"];
            referencedRelation: "review_comment_replies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_comment_reply_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      topic_comment_reply_reactions: {
        Row: {
          id: string;
          reply_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          reply_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["topic_comment_reply_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "topic_comment_reply_reactions_reply_id_fkey";
            columns: ["reply_id"];
            referencedRelation: "topic_comment_replies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "topic_comment_reply_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      review_comment_reactions: {
        Row: {
          id: string;
          comment_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          comment_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["review_comment_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "review_comment_reactions_comment_id_fkey";
            columns: ["comment_id"];
            referencedRelation: "review_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "review_comment_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      topic_comment_reactions: {
        Row: {
          id: string;
          comment_id: string | null;
          user_id: string | null;
          emoji: string;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          comment_id?: string | null;
          user_id?: string | null;
          emoji: string;
          created_at?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["topic_comment_reactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "topic_comment_reactions_comment_id_fkey";
            columns: ["comment_id"];
            referencedRelation: "topic_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "topic_comment_reactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
      point_transactions: {
        Row: {
          id: string;
          user_id: string;
          schedule_id: string | null;
          source_type: string;
          source_id: string | null;
          points: number;
          memo: string | null;
          created_by: string | null;
          created_at: string;
          cohort: number;
          idempotency_key: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          schedule_id?: string | null;
          source_type: string;
          source_id?: string | null;
          points: number;
          memo?: string | null;
          created_by?: string | null;
          created_at?: string;
          cohort?: number;
          idempotency_key: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["point_transactions"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "point_transactions_user_id_fkey";
            columns: ["user_id"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_schedule_id_fkey";
            columns: ["schedule_id"];
            referencedRelation: "schedules";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_transactions_created_by_fkey";
            columns: ["created_by"];
            referencedRelation: "users";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {};
    Functions: {
      read_highlight_notifications: {
        Args: { p_ids?: string[]; p_before?: string };
        Returns: undefined;
      };
      list_summer_palette_boards: {
        Args: Record<PropertyKey, never>;
        Returns: Array<{
          user_id: string;
          nickname: string;
          profile_image_url: string | null;
          profile_decoration: string | null;
          board: Json;
          filled_count: number;
          is_full_clear: boolean;
          updated_at: string | null;
        }>;
      };
      delete_point_transactions_for_source: {
        Args: {
          p_source_type: string;
          p_source_ids: string[];
          p_cohort?: number;
        };
        Returns: void;
      };
      replace_schedule_timetable_items: {
        Args: {
          p_schedule_id: string;
          p_items: Json;
        };
        Returns: void;
      };
      recompute_review_rank_bonus_points: {
        Args: {
          p_schedule_id: string;
          p_cohort?: number;
        };
        Returns: void;
      };
    };
    Enums: {
      user_role: "pending" | "member" | "admin";
    };
    CompositeTypes: {};
  };
}
