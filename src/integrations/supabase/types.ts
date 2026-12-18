export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          id: string
          record_id: string | null
          summary: string
          table_name: string
          undone_at: string | null
          undone_by: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          record_id?: string | null
          summary?: string
          table_name: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          record_id?: string | null
          summary?: string
          table_name?: string
          undone_at?: string | null
          undone_by?: string | null
        }
        Relationships: []
      }
      app_user_connections: {
        Row: {
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          id: string
          reconnect_required: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          id?: string
          reconnect_required?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          id?: string
          reconnect_required?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      area_maturity: {
        Row: {
          action_plan: string
          area_id: string
          created_at: string
          id: string
          month: string
          scores: NonNullable<Json>
          strengths: string
          updated_at: string
          updated_by: string | null
          weaknesses: string
        }
        ComputedFields: never
        Insert: {
          action_plan?: string
          area_id: string
          created_at?: string
          id?: string
          month: string
          scores?: NonNullable<Json>
          strengths?: string
          updated_at?: string
          updated_by?: string | null
          weaknesses?: string
        }
        Update: {
          action_plan?: string
          area_id?: string
          created_at?: string
          id?: string
          month?: string
          scores?: NonNullable<Json>
          strengths?: string
          updated_at?: string
          updated_by?: string | null
          weaknesses?: string
        }
        Relationships: [
          {
            foreignKeyName: "area_maturity_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
        ]
      }
      areas: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          responsibilities: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          responsibilities?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          responsibilities?: NonNullable<Json>
        }
        Relationships: []
      }
      chat_group_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_groups: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      chat_message_flags: {
        Row: {
          created_at: string
          favorite: boolean
          id: string
          message_id: string
          pinned: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          favorite?: boolean
          id?: string
          message_id: string
          pinned?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          favorite?: boolean
          id?: string
          message_id?: string
          pinned?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_flags_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachment_name: string | null
          attachment_type: string | null
          attachment_url: string | null
          content: string
          created_at: string
          forwarded: boolean
          group_id: string | null
          id: string
          reactions: NonNullable<Json>
          read_at: string | null
          recipient_id: string | null
          reply_to: string | null
          sender_id: string
          thread_id: string | null
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          content?: string
          created_at?: string
          forwarded?: boolean
          group_id?: string | null
          id?: string
          reactions?: NonNullable<Json>
          read_at?: string | null
          recipient_id?: string | null
          reply_to?: string | null
          sender_id: string
          thread_id?: string | null
        }
        Update: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          content?: string
          created_at?: string
          forwarded?: boolean
          group_id?: string | null
          id?: string
          reactions?: NonNullable<Json>
          read_at?: string | null
          recipient_id?: string | null
          reply_to?: string | null
          sender_id?: string
          thread_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "chat_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_pins: {
        Row: {
          created_at: string
          group_id: string | null
          id: string
          peer_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id?: string | null
          id?: string
          peer_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string | null
          id?: string
          peer_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_pins_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_threads: {
        Row: {
          created_at: string
          created_by: string
          group_id: string | null
          id: string
          peer_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          group_id?: string | null
          id?: string
          peer_id?: string | null
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          group_id?: string | null
          id?: string
          peer_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_threads_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_data: {
        Row: {
          data: NonNullable<Json>
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          data?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      content_comments: {
        Row: {
          author_id: string
          content: string
          created_at: string
          id: string
          item_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          content: string
          created_at?: string
          id?: string
          item_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          id?: string
          item_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_comments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "content_items"
            referencedColumns: ["id"]
          },
        ]
      }
      content_items: {
        Row: {
          channels: string[]
          checklist: NonNullable<Json>
          created_at: string
          created_by: string
          format: string
          funnel: string
          id: string
          is_idea: boolean
          media_type: string | null
          media_url: string | null
          media_urls: string[]
          objective: string
          pinned: boolean
          publish_date: string | null
          publish_time: string | null
          published_at: string | null
          status: string
          thumb_url: string | null
          title: string
          updated_at: string
          urgency: string
        }
        ComputedFields: never
        Insert: {
          channels?: string[]
          checklist?: NonNullable<Json>
          created_at?: string
          created_by: string
          format?: string
          funnel?: string
          id?: string
          is_idea?: boolean
          media_type?: string | null
          media_url?: string | null
          media_urls?: string[]
          objective?: string
          pinned?: boolean
          publish_date?: string | null
          publish_time?: string | null
          published_at?: string | null
          status?: string
          thumb_url?: string | null
          title: string
          updated_at?: string
          urgency?: string
        }
        Update: {
          channels?: string[]
          checklist?: NonNullable<Json>
          created_at?: string
          created_by?: string
          format?: string
          funnel?: string
          id?: string
          is_idea?: boolean
          media_type?: string | null
          media_url?: string | null
          media_urls?: string[]
          objective?: string
          pinned?: boolean
          publish_date?: string | null
          publish_time?: string | null
          published_at?: string | null
          status?: string
          thumb_url?: string | null
          title?: string
          updated_at?: string
          urgency?: string
        }
        Relationships: []
      }
      content_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          item_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          item_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          item_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_reactions_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "content_items"
            referencedColumns: ["id"]
          },
        ]
      }
      fin_data: {
        Row: {
          data: NonNullable<Json>
          id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          data?: NonNullable<Json>
          id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      google_calendar_sync: {
        Row: {
          google_event_id: string
          id: string
          source_key: string
          source_type: string
          synced_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          google_event_id: string
          id?: string
          source_key: string
          source_type: string
          synced_at?: string
          user_id: string
        }
        Update: {
          google_event_id?: string
          id?: string
          source_key?: string
          source_type?: string
          synced_at?: string
          user_id?: string
        }
        Relationships: []
      }
      kommo_automation_notes: {
        Row: {
          bot_id: number
          created_at: string
          description: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          bot_id: number
          created_at?: string
          description?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bot_id?: number
          created_at?: string
          description?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      kommo_issue_comments: {
        Row: {
          author_id: string
          content: string
          created_at: string
          id: string
          issue_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          content?: string
          created_at?: string
          id?: string
          issue_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          content?: string
          created_at?: string
          id?: string
          issue_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "kommo_issue_comments_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "kommo_issues"
            referencedColumns: ["id"]
          },
        ]
      }
      kommo_issue_occurrences: {
        Row: {
          created_at: string
          description: string
          id: string
          issue_id: string
          occurred_at: string
          reported_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          issue_id: string
          occurred_at?: string
          reported_by: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          issue_id?: string
          occurred_at?: string
          reported_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "kommo_issue_occurrences_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "kommo_issues"
            referencedColumns: ["id"]
          },
        ]
      }
      kommo_issues: {
        Row: {
          assignee_id: string | null
          created_at: string
          created_by: string
          description: string
          id: string
          priority: string
          resolved_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          created_at?: string
          created_by: string
          description?: string
          id?: string
          priority?: string
          resolved_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          priority?: string
          resolved_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      kommo_lead_stage_events: {
        Row: {
          changed_at: string
          created_at: string
          from_status_id: number | null
          id: string
          lead_id: number
          pipeline_id: number | null
          responsible_user_id: number | null
          to_status_id: number
        }
        ComputedFields: never
        Insert: {
          changed_at: string
          created_at?: string
          from_status_id?: number | null
          id?: string
          lead_id: number
          pipeline_id?: number | null
          responsible_user_id?: number | null
          to_status_id: number
        }
        Update: {
          changed_at?: string
          created_at?: string
          from_status_id?: number | null
          id?: string
          lead_id?: number
          pipeline_id?: number | null
          responsible_user_id?: number | null
          to_status_id?: number
        }
        Relationships: []
      }
      kommo_leads: {
        Row: {
          closed_at: string | null
          created_at_kommo: string | null
          destinos: string[] | null
          id: number
          is_lost: boolean
          is_won: boolean
          loss_reason_id: number | null
          name: string
          origem: string | null
          phone: string | null
          pipeline_id: number | null
          price: number
          responsible_user_id: number | null
          sale_date: string | null
          status_id: number | null
          synced_at: string
          uf: string | null
          updated_at_kommo: string | null
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at_kommo?: string | null
          destinos?: string[] | null
          id: number
          is_lost?: boolean
          is_won?: boolean
          loss_reason_id?: number | null
          name?: string
          origem?: string | null
          phone?: string | null
          pipeline_id?: number | null
          price?: number
          responsible_user_id?: number | null
          sale_date?: string | null
          status_id?: number | null
          synced_at?: string
          uf?: string | null
          updated_at_kommo?: string | null
        }
        Update: {
          closed_at?: string | null
          created_at_kommo?: string | null
          destinos?: string[] | null
          id?: number
          is_lost?: boolean
          is_won?: boolean
          loss_reason_id?: number | null
          name?: string
          origem?: string | null
          phone?: string | null
          pipeline_id?: number | null
          price?: number
          responsible_user_id?: number | null
          sale_date?: string | null
          status_id?: number | null
          synced_at?: string
          uf?: string | null
          updated_at_kommo?: string | null
        }
        Relationships: []
      }
      kommo_loss_reasons: {
        Row: {
          id: number
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id: number
          name?: string
          updated_at?: string
        }
        Update: {
          id?: number
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      kommo_negotiation_daily: {
        Row: {
          checked_at: string
          day: string
          pipeline_id: number
          rows: NonNullable<Json>
          stages: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          checked_at: string
          day: string
          pipeline_id: number
          rows: NonNullable<Json>
          stages: NonNullable<Json>
        }
        Update: {
          checked_at?: string
          day?: string
          pipeline_id?: number
          rows?: NonNullable<Json>
          stages?: NonNullable<Json>
        }
        Relationships: []
      }
      kommo_pipelines: {
        Row: {
          id: number
          is_main: boolean
          name: string
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id: number
          is_main?: boolean
          name?: string
          sort?: number
          updated_at?: string
        }
        Update: {
          id?: number
          is_main?: boolean
          name?: string
          sort?: number
          updated_at?: string
        }
        Relationships: []
      }
      kommo_statuses: {
        Row: {
          color: string | null
          id: number
          name: string
          pipeline_id: number
          sort: number
          type: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          id: number
          name?: string
          pipeline_id: number
          sort?: number
          type?: number
          updated_at?: string
        }
        Update: {
          color?: string | null
          id?: number
          name?: string
          pipeline_id?: number
          sort?: number
          type?: number
          updated_at?: string
        }
        Relationships: []
      }
      kommo_sync_config: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          secret: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          endpoint: string
          id: string
          secret: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          secret?: string
        }
        Relationships: []
      }
      kommo_sync_state: {
        Row: {
          cursor_updated_at: number
          events_backfill_done: boolean
          events_count: number
          events_cursor_at: number
          id: string
          last_error: string | null
          last_synced_at: string | null
          leads_count: number
          locked_until: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cursor_updated_at?: number
          events_backfill_done?: boolean
          events_count?: number
          events_cursor_at?: number
          id: string
          last_error?: string | null
          last_synced_at?: string | null
          leads_count?: number
          locked_until?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          cursor_updated_at?: number
          events_backfill_done?: boolean
          events_count?: number
          events_cursor_at?: number
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          leads_count?: number
          locked_until?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      kommo_users: {
        Row: {
          email: string
          id: number
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email?: string
          id: number
          name?: string
          updated_at?: string
        }
        Update: {
          email?: string
          id?: number
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      meeting_participants: {
        Row: {
          created_at: string
          id: string
          invited_by: string | null
          meeting_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invited_by?: string | null
          meeting_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          invited_by?: string | null
          meeting_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meeting_participants_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          created_at: string
          created_by: string
          description: string
          ends_at: string | null
          id: string
          location: string
          starts_at: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string
          ends_at?: string | null
          id?: string
          location?: string
          starts_at: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string
          ends_at?: string | null
          id?: string
          location?: string
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      notes: {
        Row: {
          content: string
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          dedupe_key: string | null
          id: string
          kind: string
          module_key: string | null
          read_at: string | null
          ref_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          kind?: string
          module_key?: string | null
          read_at?: string | null
          ref_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          dedupe_key?: string | null
          id?: string
          kind?: string
          module_key?: string | null
          read_at?: string | null
          ref_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      org_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          area_id: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          area_id?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          area_id?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "areas"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          can_edit: boolean
          can_view: boolean
          id: string
          module_key: string
          role: Database["public"]["Enums"]["app_role"]
        }
        ComputedFields: never
        Insert: {
          can_edit?: boolean
          can_view?: boolean
          id?: string
          module_key: string
          role: Database["public"]["Enums"]["app_role"]
        }
        Update: {
          can_edit?: boolean
          can_view?: boolean
          id?: string
          module_key?: string
          role?: Database["public"]["Enums"]["app_role"]
        }
        Relationships: []
      }
      task_board_members: {
        Row: {
          board_id: string
          created_at: string
          id: string
          invited_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          board_id: string
          created_at?: string
          id?: string
          invited_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          board_id?: string
          created_at?: string
          id?: string
          invited_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_board_members_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "task_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      task_boards: {
        Row: {
          columns: NonNullable<Json>
          created_at: string
          id: string
          name: string
          owner_id: string
          slug: string
          tag_colors: NonNullable<Json>
          tasks: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          columns?: NonNullable<Json>
          created_at?: string
          id?: string
          name: string
          owner_id: string
          slug: string
          tag_colors?: NonNullable<Json>
          tasks?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          columns?: NonNullable<Json>
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          slug?: string
          tag_colors?: NonNullable<Json>
          tasks?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_chat_file: { Args: { _name: string }; Returns: boolean }
      can_access_task_file: { Args: { _name: string }; Returns: boolean }
      chat_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          full_name: string
          id: string
        }[]
      }
      has_module_perm: {
        Args: { _edit: boolean; _module: string; _user: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_member: { Args: { _user: string }; Returns: boolean }
      is_board_member: {
        Args: { _board: string; _user: string }
        Returns: boolean
      }
      is_board_owner: {
        Args: { _board: string; _user: string }
        Returns: boolean
      }
      is_board_related: {
        Args: { _board: string; _user: string }
        Returns: boolean
      }
      is_chat_group_member: {
        Args: { _group: string; _user: string }
        Returns: boolean
      }
      is_chat_group_owner: {
        Args: { _group: string; _user: string }
        Returns: boolean
      }
      is_meeting_owner: {
        Args: { _meeting: string; _user: string }
        Returns: boolean
      }
      is_meeting_participant: {
        Args: { _meeting: string; _user: string }
        Returns: boolean
      }
      kommo_stage_stuck: {
        Args: { _limit?: number; _status: number }
        Returns: {
          days: number
          entered_at: string
          lead_id: number
          lead_name: string
          user_name: string
        }[]
      }
      kommo_stage_times: {
        Args: { _from: string; _pipeline: number; _to: string }
        Returns: {
          avg_hours: number
          from_name: string
          from_status_id: number
          leads: number
          median_hours: number
          pos: number
          to_name: string
          to_status_id: number
        }[]
      }
      kommo_stage_times_by_user: {
        Args: { _a: number; _b: number; _from: string; _to: string }
        Returns: {
          avg_hours: number
          leads: number
          median_hours: number
          user_id: number
          user_name: string
        }[]
      }
      trigger_kommo_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "gestor" | "vendedor" | "super_admin" | "convidado"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "gestor", "vendedor", "super_admin", "convidado"],
    },
  },
} as const
