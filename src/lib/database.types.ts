
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "assignments": {
                  Row: {
                    "created_at": string,"gift_bought_at": string | null,"gift_received_at": string | null,"giver_id": string,"group_id": string,"id": string,"leaf_salt": string,"receiver_id": string,"recipient_last_read_at": string,"revealed_at": string | null,"santa_last_read_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"gift_bought_at"?: string | null,"gift_received_at"?: string | null,"giver_id": string,"group_id": string,"id"?: string,"leaf_salt"?: string,"receiver_id": string,"recipient_last_read_at"?: string,"revealed_at"?: string | null,"santa_last_read_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"gift_bought_at"?: string | null,"gift_received_at"?: string | null,"giver_id"?: string,"group_id"?: string,"id"?: string,"leaf_salt"?: string,"receiver_id"?: string,"recipient_last_read_at"?: string,"revealed_at"?: string | null,"santa_last_read_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_group_id_giver_id_fkey"
      columns: ["group_id","giver_id"]
isOneToOne: true
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "assignments_group_id_receiver_id_fkey"
      columns: ["group_id","receiver_id"]
isOneToOne: true
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    }
                  ]
                },"draw_proofs": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"leaves": (string)[],"ots": string | null,"root": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"leaves": (string)[],"ots"?: string | null,"root": string,"version": number
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"leaves"?: (string)[],"ots"?: string | null,"root"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "draw_proofs_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"exclusions": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"user_a": string,"user_b": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"user_a": string,"user_b": string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"user_a"?: string,"user_b"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "exclusions_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exclusions_group_id_user_a_fkey"
      columns: ["group_id","user_a"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "exclusions_group_id_user_b_fkey"
      columns: ["group_id","user_b"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    }
                  ]
                },"grinch_games": {
                  Row: {
                    "blocked_gift": string | null,"current_player": string | null,"group_id": string,"players": (string)[],"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_gift"?: string | null,"current_player"?: string | null,"group_id": string,"players"?: (string)[],"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "blocked_gift"?: string | null,"current_player"?: string | null,"group_id"?: string,"players"?: (string)[],"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "grinch_games_group_id_fkey"
      columns: ["group_id"]
isOneToOne: true
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"grinch_gifts": {
                  Row: {
                    "added_by": string,"group_id": string,"holder_id": string | null,"id": string,"opened_at": string | null,"steals": number,"title": string,"wrapping": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by": string,"group_id": string,"holder_id"?: string | null,"id"?: string,"opened_at"?: string | null,"steals"?: number,"title": string,"wrapping": string
                  }
                  Update: {
                    "added_by"?: string,"group_id"?: string,"holder_id"?: string | null,"id"?: string,"opened_at"?: string | null,"steals"?: number,"title"?: string,"wrapping"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "grinch_gifts_group_id_added_by_fkey"
      columns: ["group_id","added_by"]
isOneToOne: true
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "grinch_gifts_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "grinch_games"
      referencedColumns: ["group_id"]
    },{
      foreignKeyName: "grinch_gifts_holder_id_fkey"
      columns: ["holder_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "group_id": string,"joined_at": string,"role": Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"joined_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id": string
                  }
                  Update: {
                    "group_id"?: string,"joined_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "budget": number,"created_at": string,"created_by": string | null,"currency": string,"description": string | null,"draw_at": string,"draw_error": string | null,"drawn_at": string | null,"exchange_date": string,"id": string,"invite_code": string,"name": string,"status": Database["public"]['Enums']["group_status"],"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "budget": number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"draw_at": string,"draw_error"?: string | null,"drawn_at"?: string | null,"exchange_date": string,"id"?: string,"invite_code"?: string,"name": string,"status"?: Database["public"]['Enums']["group_status"],"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "budget"?: number,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"description"?: string | null,"draw_at"?: string,"draw_error"?: string | null,"drawn_at"?: string | null,"exchange_date"?: string,"id"?: string,"invite_code"?: string,"name"?: string,"status"?: Database["public"]['Enums']["group_status"],"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"messages": {
                  Row: {
                    "assignment_id": string,"body": string,"created_at": string,"id": string,"sender_side": Database["public"]['Enums']["chat_side"]
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"body": string,"created_at"?: string,"id"?: string,"sender_side": Database["public"]['Enums']["chat_side"]
                  }
                  Update: {
                    "assignment_id"?: string,"body"?: string,"created_at"?: string,"id"?: string,"sender_side"?: Database["public"]['Enums']["chat_side"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: false
      referencedRelation: "assignments"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"email_pending": boolean,"emailed_at": string | null,"group_id": string | null,"id": string,"read_at": string | null,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"email_pending"?: boolean,"emailed_at"?: string | null,"group_id"?: string | null,"id"?: string,"read_at"?: string | null,"type": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"email_pending"?: boolean,"emailed_at"?: string | null,"group_id"?: string | null,"id"?: string,"read_at"?: string | null,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"display_name": string,"email_notifications": boolean,"id": string,"locale": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name": string,"email_notifications"?: boolean,"id": string,"locale"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name"?: string,"email_notifications"?: boolean,"id"?: string,"locale"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"wishlist_items": {
                  Row: {
                    "comment": string | null,"created_at": string,"group_id": string,"id": string,"position": number,"title": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"group_id": string,"id"?: string,"position"?: number,"title": string,"url"?: string | null,"user_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"group_id"?: string,"id"?: string,"position"?: number,"title"?: string,"url"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlist_items_group_id_user_id_fkey"
      columns: ["group_id","user_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    }
                  ]
                },"wishlists": {
                  Row: {
                    "dont_gift": string | null,"group_id": string,"interests": string | null,"sizes": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dont_gift"?: string | null,"group_id": string,"interests"?: string | null,"sizes"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "dont_gift"?: string | null,"group_id"?: string,"interests"?: string | null,"sizes"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlists_group_id_user_id_fkey"
      columns: ["group_id","user_id"]
isOneToOne: true
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "claim_email_batch":
{ Args: { "p_limit"?: number }; Returns: {
              "data": Json,"display_name": string,"email": string,"email_notifications": boolean,"group_id": string,"locale": string,"notification_id": string,"type": string,"user_id": string
            }[]
                           },
"commit_draw":
{ Args: { "p_group_id": string,"p_pairs": Json }; Returns: undefined
                           },
"create_group":
{ Args: { "p_budget": number,"p_currency": string,"p_description"?: string,"p_draw_at": string,"p_exchange_date": string,"p_name": string,"p_timezone"?: string }; Returns: string
                           },
"delete_group":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"get_group_progress":
{ Args: { "p_group_id": string }; Returns: Json
                           },
"get_invite_preview":
{ Args: { "p_code": string }; Returns: {
              "budget": number,"currency": string,"exchange_date": string,"group_id": string,"is_member": boolean,"member_count": number,"name": string,"organizer_name": string,"status": Database["public"]['Enums']["group_status"]
            }[]
                           },
"get_members_overview":
{ Args: { "p_group_id": string }; Returns: {
              "has_wishlist": boolean,"user_id": string
            }[]
                           },
"get_my_exchange":
{ Args: { "p_group_id": string }; Returns: Json
                           },
"get_reveals":
{ Args: { "p_group_id": string }; Returns: {
              "giver_id": string,"receiver_id": string,"revealed_at": string
            }[]
                           },
"grinch_add_gift":
{ Args: { "p_group_id": string,"p_title": string,"p_wrapping": string }; Returns: undefined
                           },
"grinch_finish":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"grinch_open_gift":
{ Args: { "p_gift_id": string,"p_group_id": string }; Returns: undefined
                           },
"grinch_open_round":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"grinch_remove_gift":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"grinch_start":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"grinch_state":
{ Args: { "p_group_id": string }; Returns: Json
                           },
"grinch_steal":
{ Args: { "p_gift_id": string,"p_group_id": string }; Returns: undefined
                           },
"join_group":
{ Args: { "p_code": string }; Returns: string
                           },
"leave_group":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"mark_gift_bought":
{ Args: { "p_group_id": string,"p_value": boolean }; Returns: undefined
                           },
"mark_gift_received":
{ Args: { "p_group_id": string,"p_value": boolean }; Returns: undefined
                           },
"mark_thread_read":
{ Args: { "p_as": Database["public"]['Enums']["chat_side"],"p_group_id": string }; Returns: undefined
                           },
"prepare_account_deletion":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"queue_exchange_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"record_draw_failure":
{ Args: { "p_group_id": string,"p_reason": string }; Returns: undefined
                           },
"regenerate_invite_code":
{ Args: { "p_group_id": string }; Returns: string
                           },
"remove_member":
{ Args: { "p_group_id": string,"p_user_id": string }; Returns: undefined
                           },
"reveal_myself":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"send_message":
{ Args: { "p_as": Database["public"]['Enums']["chat_side"],"p_body": string,"p_group_id": string }; Returns: {
              "assignment_id": string,
"body": string,
"created_at": string,
"id": string,
"sender_side": Database["public"]['Enums']["chat_side"]
            }
                          SetofOptions: {
        from: "*"
        to: "messages"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_group":
{ Args: { "p_budget": number,"p_currency": string,"p_description"?: string,"p_draw_at": string,"p_exchange_date": string,"p_group_id": string,"p_name": string }; Returns: undefined
                           }
          }
          Enums: {
            "chat_side": "santa"|"recipient","group_status": "open"|"drawn","member_role": "organizer"|"member"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "chat_side": ["santa", "recipient"],"group_status": ["open", "drawn"],"member_role": ["organizer", "member"]
          }
        }
} as const
