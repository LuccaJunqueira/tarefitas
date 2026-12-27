export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      children: {
        Row: {
          anonymized_at: string | null;
          archived_at: string | null;
          avatar_key: string | null;
          created_at: string;
          display_name: string;
          family_id: string;
          id: string;
          is_demo: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          anonymized_at?: string | null;
          archived_at?: string | null;
          avatar_key?: string | null;
          created_at?: string;
          display_name: string;
          family_id: string;
          id?: string;
          is_demo?: boolean;
          updated_at?: string;
        };
        Update: {
          anonymized_at?: string | null;
          archived_at?: string | null;
          avatar_key?: string | null;
          created_at?: string;
          display_name?: string;
          family_id?: string;
          id?: string;
          is_demo?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'children_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
        ];
      };
      choice_group_options: {
        Row: {
          created_at: string;
          group_id: string;
          position: number;
          template_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          group_id: string;
          position: number;
          template_id: string;
        };
        Update: {
          created_at?: string;
          group_id?: string;
          position?: number;
          template_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'choice_group_options_group_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'choice_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'choice_group_options_template_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'task_templates';
            referencedColumns: ['id'];
          },
        ];
      };
      choice_groups: {
        Row: {
          archived_at: string | null;
          child_id: string;
          created_at: string;
          family_id: string;
          id: string;
          is_demo: boolean;
          recurrence_due_date: string | null;
          recurrence_interval_days: number | null;
          recurrence_kind: string;
          recurrence_weekdays: string[] | null;
          responsible_id: string;
          scheduled_time: string | null;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          child_id: string;
          created_at?: string;
          family_id: string;
          id?: string;
          is_demo?: boolean;
          recurrence_due_date?: string | null;
          recurrence_interval_days?: number | null;
          recurrence_kind: string;
          recurrence_weekdays?: string[] | null;
          responsible_id: string;
          scheduled_time?: string | null;
          starts_on: string;
        };
        Update: {
          archived_at?: string | null;
          child_id?: string;
          created_at?: string;
          family_id?: string;
          id?: string;
          is_demo?: boolean;
          recurrence_due_date?: string | null;
          recurrence_interval_days?: number | null;
          recurrence_kind?: string;
          recurrence_weekdays?: string[] | null;
          responsible_id?: string;
          scheduled_time?: string | null;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'choice_groups_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'child_balances';
            referencedColumns: ['child_id', 'family_id'];
          },
          {
            foreignKeyName: 'choice_groups_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'choice_groups_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'choice_groups_responsible_family_fkey';
            columns: ['responsible_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id', 'family_id'];
          },
        ];
      };
      families: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          time_zone: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          time_zone?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          time_zone?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          child_id: string | null;
          created_at: string;
          family_id: string;
          id: string;
          kind: string;
          read_at: string | null;
          recipient_id: string;
        };
        ComputedFields: never;
        Insert: {
          child_id?: string | null;
          created_at?: string;
          family_id: string;
          id?: string;
          kind: string;
          read_at?: string | null;
          recipient_id: string;
        };
        Update: {
          child_id?: string | null;
          created_at?: string;
          family_id?: string;
          id?: string;
          kind?: string;
          read_at?: string | null;
          recipient_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'child_balances';
            referencedColumns: ['child_id', 'family_id'];
          },
          {
            foreignKeyName: 'notifications_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'notifications_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_recipient_family_fkey';
            columns: ['recipient_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id', 'family_id'];
          },
        ];
      };
      occurrence_events: {
        Row: {
          actor_id: string;
          child_id: string;
          created_at: string;
          detail: string | null;
          family_id: string;
          feedback: string | null;
          id: string;
          occurrence_id: string;
          step_id: string | null;
          type: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id: string;
          child_id: string;
          created_at?: string;
          detail?: string | null;
          family_id: string;
          feedback?: string | null;
          id?: string;
          occurrence_id: string;
          step_id?: string | null;
          type: string;
        };
        Update: {
          actor_id?: string;
          child_id?: string;
          created_at?: string;
          detail?: string | null;
          family_id?: string;
          feedback?: string | null;
          id?: string;
          occurrence_id?: string;
          step_id?: string | null;
          type?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'occurrence_events_actor_family_fkey';
            columns: ['actor_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrence_events_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrence_events_occurrence_scope_fkey';
            columns: ['occurrence_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'occurrences';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrence_events_step_fkey';
            columns: ['step_id'];
            isOneToOne: false;
            referencedRelation: 'task_steps';
            referencedColumns: ['id'];
          },
        ];
      };
      occurrence_options: {
        Row: {
          child_id: string;
          created_at: string;
          family_id: string;
          occurrence_id: string;
          position: number;
          template_id: string;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          created_at?: string;
          family_id: string;
          occurrence_id: string;
          position: number;
          template_id: string;
        };
        Update: {
          child_id?: string;
          created_at?: string;
          family_id?: string;
          occurrence_id?: string;
          position?: number;
          template_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'occurrence_options_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrence_options_occurrence_scope_fkey';
            columns: ['occurrence_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'occurrences';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrence_options_template_scope_fkey';
            columns: ['template_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'task_templates';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
        ];
      };
      occurrence_steps: {
        Row: {
          attempts: number;
          auto_corrected: boolean;
          child_id: string;
          completed: boolean;
          created_at: string;
          family_id: string;
          kind: string;
          last_answer: string | null;
          last_result: string | null;
          occurrence_id: string;
          original_position: number;
          position: number;
          shield_uses_remaining: number;
          step_id: string;
          updated_at: string;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          auto_corrected?: boolean;
          child_id: string;
          completed?: boolean;
          created_at?: string;
          family_id: string;
          kind: string;
          last_answer?: string | null;
          last_result?: string | null;
          occurrence_id: string;
          original_position: number;
          position: number;
          shield_uses_remaining?: number;
          step_id: string;
          updated_at?: string;
          version_id: string;
        };
        Update: {
          attempts?: number;
          auto_corrected?: boolean;
          child_id?: string;
          completed?: boolean;
          created_at?: string;
          family_id?: string;
          kind?: string;
          last_answer?: string | null;
          last_result?: string | null;
          occurrence_id?: string;
          original_position?: number;
          position?: number;
          shield_uses_remaining?: number;
          step_id?: string;
          updated_at?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'occurrence_steps_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrence_steps_occurrence_scope_fkey';
            columns: ['occurrence_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'occurrences';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrence_steps_occurrence_version_fkey';
            columns: ['occurrence_id', 'version_id'];
            isOneToOne: false;
            referencedRelation: 'occurrences';
            referencedColumns: ['id', 'version_id'];
          },
          {
            foreignKeyName: 'occurrence_steps_step_version_fkey';
            columns: ['step_id', 'version_id'];
            isOneToOne: false;
            referencedRelation: 'task_steps';
            referencedColumns: ['id', 'version_id'];
          },
        ];
      };
      occurrences: {
        Row: {
          child_id: string;
          choice_group_id: string | null;
          created_at: string;
          family_id: string;
          feedback: string | null;
          finished_at: string | null;
          id: string;
          local_date: string;
          points_base: number;
          points_granted: number;
          requires_confirmation: boolean;
          round: number;
          scheduled_time: string | null;
          source_type: string;
          started_at: string | null;
          status: string;
          step_order_mode: string;
          submitted_at: string | null;
          template_id: string | null;
          timer_accumulated_ms: number | null;
          timer_limit_ms: number | null;
          timer_started_at: string | null;
          timer_state: string | null;
          title: string;
          updated_at: string;
          version_id: string | null;
          wait_reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          child_id: string;
          choice_group_id?: string | null;
          created_at?: string;
          family_id: string;
          feedback?: string | null;
          finished_at?: string | null;
          id?: string;
          local_date: string;
          points_base?: number;
          points_granted?: number;
          requires_confirmation?: boolean;
          round?: number;
          scheduled_time?: string | null;
          source_type: string;
          started_at?: string | null;
          status?: string;
          step_order_mode: string;
          submitted_at?: string | null;
          template_id?: string | null;
          timer_accumulated_ms?: number | null;
          timer_limit_ms?: number | null;
          timer_started_at?: string | null;
          timer_state?: string | null;
          title: string;
          updated_at?: string;
          version_id?: string | null;
          wait_reason?: string | null;
        };
        Update: {
          child_id?: string;
          choice_group_id?: string | null;
          created_at?: string;
          family_id?: string;
          feedback?: string | null;
          finished_at?: string | null;
          id?: string;
          local_date?: string;
          points_base?: number;
          points_granted?: number;
          requires_confirmation?: boolean;
          round?: number;
          scheduled_time?: string | null;
          source_type?: string;
          started_at?: string | null;
          status?: string;
          step_order_mode?: string;
          submitted_at?: string | null;
          template_id?: string | null;
          timer_accumulated_ms?: number | null;
          timer_limit_ms?: number | null;
          timer_started_at?: string | null;
          timer_state?: string | null;
          title?: string;
          updated_at?: string;
          version_id?: string | null;
          wait_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'occurrences_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'child_balances';
            referencedColumns: ['child_id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrences_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrences_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'occurrences_group_scope_fkey';
            columns: ['choice_group_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'choice_groups';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrences_template_scope_fkey';
            columns: ['template_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'task_templates';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrences_version_scope_fkey';
            columns: ['version_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'task_versions';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
          {
            foreignKeyName: 'occurrences_version_template_fkey';
            columns: ['version_id', 'template_id'];
            isOneToOne: false;
            referencedRelation: 'task_versions';
            referencedColumns: ['id', 'template_id'];
          },
        ];
      };
      point_ledger: {
        Row: {
          amount: number;
          child_id: string | null;
          created_at: string;
          created_by: string | null;
          entry_key: string;
          family_id: string;
          id: string;
          kind: string;
          occurrence_id: string | null;
          profile_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          child_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          entry_key: string;
          family_id: string;
          id?: string;
          kind: string;
          occurrence_id?: string | null;
          profile_id?: string | null;
        };
        Update: {
          amount?: number;
          child_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          entry_key?: string;
          family_id?: string;
          id?: string;
          kind?: string;
          occurrence_id?: string | null;
          profile_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'point_ledger_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'child_balances';
            referencedColumns: ['child_id', 'family_id'];
          },
          {
            foreignKeyName: 'point_ledger_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'point_ledger_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'point_ledger_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'point_ledger_occurrence_family_fkey';
            columns: ['occurrence_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'occurrences';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'point_ledger_profile_family_fkey';
            columns: ['profile_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id', 'family_id'];
          },
        ];
      };
      preferences: {
        Row: {
          calm_mode: boolean;
          complexity: string;
          contrast: string;
          created_at: string;
          family_id: string;
          font_family: string;
          font_size_level: number;
          id: string;
          motion: string;
          profile_id: string | null;
          schema_version: number;
          sounds_enabled: boolean;
          theme: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          calm_mode?: boolean;
          complexity?: string;
          contrast?: string;
          created_at?: string;
          family_id: string;
          font_family?: string;
          font_size_level?: number;
          id?: string;
          motion?: string;
          profile_id?: string | null;
          schema_version?: number;
          sounds_enabled?: boolean;
          theme?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          calm_mode?: boolean;
          complexity?: string;
          contrast?: string;
          created_at?: string;
          family_id?: string;
          font_family?: string;
          font_size_level?: number;
          id?: string;
          motion?: string;
          profile_id?: string | null;
          schema_version?: number;
          sounds_enabled?: boolean;
          theme?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'preferences_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'preferences_profile_family_fkey';
            columns: ['profile_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'preferences_updated_by_fkey';
            columns: ['updated_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          anonymized_at: string | null;
          child_id: string | null;
          created_at: string;
          display_name: string;
          family_id: string;
          id: string;
          role: string;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          anonymized_at?: string | null;
          child_id?: string | null;
          created_at?: string;
          display_name: string;
          family_id: string;
          id?: string;
          role: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          anonymized_at?: string | null;
          child_id?: string | null;
          created_at?: string;
          display_name?: string;
          family_id?: string;
          id?: string;
          role?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'child_balances';
            referencedColumns: ['child_id', 'family_id'];
          },
          {
            foreignKeyName: 'profiles_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'profiles_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
        ];
      };
      task_steps: {
        Row: {
          checklist_items: Json | null;
          child_id: string;
          created_at: string;
          family_id: string;
          id: string;
          kind: string;
          position: number;
          prompt: string | null;
          question: string | null;
          shield_enabled: boolean;
          title: string | null;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          checklist_items?: Json | null;
          child_id: string;
          created_at?: string;
          family_id: string;
          id?: string;
          kind: string;
          position: number;
          prompt?: string | null;
          question?: string | null;
          shield_enabled?: boolean;
          title?: string | null;
          version_id: string;
        };
        Update: {
          checklist_items?: Json | null;
          child_id?: string;
          created_at?: string;
          family_id?: string;
          id?: string;
          kind?: string;
          position?: number;
          prompt?: string | null;
          question?: string | null;
          shield_enabled?: boolean;
          title?: string | null;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'task_steps_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'task_steps_version_scope_fkey';
            columns: ['version_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'task_versions';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
        ];
      };
      task_templates: {
        Row: {
          archived_at: string | null;
          child_id: string;
          created_at: string;
          family_id: string;
          id: string;
          is_demo: boolean;
          responsible_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          child_id: string;
          created_at?: string;
          family_id: string;
          id?: string;
          is_demo?: boolean;
          responsible_id: string;
        };
        Update: {
          archived_at?: string | null;
          child_id?: string;
          created_at?: string;
          family_id?: string;
          id?: string;
          is_demo?: boolean;
          responsible_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'task_templates_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'child_balances';
            referencedColumns: ['child_id', 'family_id'];
          },
          {
            foreignKeyName: 'task_templates_child_family_fkey';
            columns: ['child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'children';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'task_templates_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'task_templates_responsible_family_fkey';
            columns: ['responsible_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id', 'family_id'];
          },
        ];
      };
      task_versions: {
        Row: {
          category: string;
          child_id: string;
          created_at: string;
          family_id: string;
          icon: string;
          id: string;
          modified_by: string;
          points_base: number;
          recurrence_due_date: string | null;
          recurrence_interval_days: number | null;
          recurrence_kind: string;
          recurrence_weekdays: string[] | null;
          requires_confirmation: boolean;
          scheduled_time: string | null;
          starts_on: string;
          step_order_mode: string;
          template_id: string;
          timer_limit_ms: number | null;
          title: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          child_id: string;
          created_at?: string;
          family_id: string;
          icon: string;
          id?: string;
          modified_by: string;
          points_base: number;
          recurrence_due_date?: string | null;
          recurrence_interval_days?: number | null;
          recurrence_kind: string;
          recurrence_weekdays?: string[] | null;
          requires_confirmation?: boolean;
          scheduled_time?: string | null;
          starts_on: string;
          step_order_mode: string;
          template_id: string;
          timer_limit_ms?: number | null;
          title: string;
          version_number: number;
        };
        Update: {
          category?: string;
          child_id?: string;
          created_at?: string;
          family_id?: string;
          icon?: string;
          id?: string;
          modified_by?: string;
          points_base?: number;
          recurrence_due_date?: string | null;
          recurrence_interval_days?: number | null;
          recurrence_kind?: string;
          recurrence_weekdays?: string[] | null;
          requires_confirmation?: boolean;
          scheduled_time?: string | null;
          starts_on?: string;
          step_order_mode?: string;
          template_id?: string;
          timer_limit_ms?: number | null;
          title?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'task_versions_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'task_versions_modified_by_family_fkey';
            columns: ['modified_by', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id', 'family_id'];
          },
          {
            foreignKeyName: 'task_versions_template_scope_fkey';
            columns: ['template_id', 'child_id', 'family_id'];
            isOneToOne: false;
            referencedRelation: 'task_templates';
            referencedColumns: ['id', 'child_id', 'family_id'];
          },
        ];
      };
    };
    Views: {
      child_balances: {
        Row: {
          balance: number | null;
          child_id: string;
          family_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'children_family_fkey';
            columns: ['family_id'];
            isOneToOne: false;
            referencedRelation: 'families';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      accept_guardian_invite: {
        Args: { p_display_name: string; p_token: string };
        Returns: string;
      };
      answer_step: {
        Args: {
          p_answer: string;
          p_occurrence_id: string;
          p_request_id: string;
          p_step_id: string;
        };
        Returns: Json;
      };
      apply_generation_plan: {
        Args: {
          p_child_id: string;
          p_create: string[];
          p_remove: string[];
          p_source_id: string;
          p_source_type: string;
          p_update: string[];
        };
        Returns: Json;
      };
      apply_task_edit: {
        Args: {
          p_create: string[];
          p_edits: Json;
          p_remove: string[];
          p_template_id: string;
          p_update: string[];
          p_version_id: string;
        };
        Returns: Json;
      };
      approve: { Args: { p_occurrence_id: string; p_points_granted?: number }; Returns: Json };
      archive_child: { Args: { p_child_id: string }; Returns: Json };
      archive_task: { Args: { p_template_id: string }; Returns: Json };
      begin_child_login: {
        Args: { p_child_id: string };
        Returns: {
          blocked_until: string;
          pin_iterations: number;
          pin_salt: string;
        }[];
      };
      cancel: { Args: { p_occurrence_id: string }; Returns: Json };
      choose_option: { Args: { p_occurrence_id: string; p_template_id: string }; Returns: Json };
      clear_demo_seed: { Args: { p_family_id?: string }; Returns: Json };
      complete_child_invite: {
        Args: {
          p_child_id: string;
          p_pin_hash: string;
          p_pin_iterations?: number;
          p_pin_salt: string;
          p_token_hash: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      copy_preferences: {
        Args: { p_from_profile_id: string; p_to_profile_id: string };
        Returns: Json;
      };
      create_child: { Args: { p_avatar_key?: string; p_display_name: string }; Returns: string };
      create_child_invite: { Args: { p_child_id: string }; Returns: Json };
      create_choice_group: {
        Args: {
          p_child_id: string;
          p_group_id: string;
          p_recurrence_due_date: string;
          p_recurrence_interval_days: number;
          p_recurrence_kind: string;
          p_recurrence_weekdays: string[];
          p_scheduled_time: string;
          p_starts_on: string;
          p_template_ids: string[];
        };
        Returns: Json;
      };
      create_family: {
        Args: { p_display_name: string; p_name: string; p_time_zone: string };
        Returns: string;
      };
      create_guardian_invite: { Args: Record<PropertyKey, never>; Returns: Json };
      create_task: {
        Args: {
          p_category: string;
          p_child_id: string;
          p_icon: string;
          p_points_base: number;
          p_recurrence_due_date: string;
          p_recurrence_interval_days: number;
          p_recurrence_kind: string;
          p_recurrence_weekdays: string[];
          p_requires_confirmation: boolean;
          p_scheduled_time: string;
          p_starts_on: string;
          p_step_order_mode: string;
          p_steps: Json;
          p_template_id: string;
          p_timer_limit_ms: number;
          p_title: string;
          p_version_id: string;
        };
        Returns: Json;
      };
      delete_untouched: { Args: { p_ids: string[] }; Returns: string[] };
      deny_more_time: { Args: { p_occurrence_id: string }; Returns: Json };
      finish_child_login: {
        Args: { p_child_id: string; p_derived: string };
        Returns: {
          blocked_until: string;
          status: string;
        }[];
      };
      get_choice_group_options: { Args: { p_occurrence_id: string }; Returns: Json };
      get_occurrence_timeline: { Args: { p_occurrence_id: string }; Returns: Json };
      get_task_edit: { Args: { p_template_id: string }; Returns: Json };
      get_weekly_panel: { Args: { p_child_id: string; p_week_start: string }; Returns: Json };
      grant_more_time: { Args: { p_extra_ms: number; p_occurrence_id: string }; Returns: Json };
      health: { Args: Record<PropertyKey, never>; Returns: Json };
      health_db: { Args: Record<PropertyKey, never>; Returns: Json };
      load_demo_seed: { Args: { p_family_id?: string }; Returns: Json };
      pause_timer: { Args: { p_occurrence_id: string; p_reason: string }; Returns: Json };
      relaunch: {
        Args: { p_feedback?: string; p_occurrence_id: string; p_step_ids?: string[] };
        Returns: Json;
      };
      reorder_steps: { Args: { p_occurrence_id: string; p_step_order: string[] }; Returns: Json };
      request_help: { Args: { p_occurrence_id: string }; Returns: Json };
      request_more_time: { Args: { p_occurrence_id: string }; Returns: Json };
      reset_child_pin: {
        Args: {
          p_actor_user_id: string;
          p_child_id: string;
          p_pin_hash: string;
          p_pin_iterations: number;
          p_pin_salt: string;
        };
        Returns: undefined;
      };
      respond_to_help: { Args: { p_feedback?: string; p_occurrence_id: string }; Returns: Json };
      restore_child: { Args: { p_child_id: string }; Returns: Json };
      resume_timer: { Args: { p_occurrence_id: string }; Returns: Json };
      revoke_child_pending_invite: {
        Args: { p_actor_user_id: string; p_child_id: string };
        Returns: undefined;
      };
      revoke_child_sessions: { Args: { p_child_id: string }; Returns: number };
      set_family_default: { Args: { p_profile_id: string }; Returns: Json };
      start_occurrence: { Args: { p_occurrence_id: string }; Returns: Json };
      submit_occurrence: { Args: { p_occurrence_id: string }; Returns: Json };
      update_preferences: { Args: { p_patch: Json; p_target_profile_id: string }; Returns: Json };
      use_shield: {
        Args: { p_occurrence_id: string; p_request_id: string; p_step_id: string };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
