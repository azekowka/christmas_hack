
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
            "ai_requests": {
                  Row: {
                    "created_at": string,"id": number,"kind": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"kind": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assignments": {
                  Row: {
                    "created_at": string,"delivery_note": string | null,"gift_bought_at": string | null,"gift_photo_path": string | null,"gift_received_at": string | null,"gift_sent_at": string | null,"giver_id": string,"group_id": string,"id": string,"leaf_salt": string,"pickup_code": string | null,"receiver_id": string,"recipient_last_read_at": string,"revealed_at": string | null,"santa_last_read_at": string,"thanks_at": string | null,"thanks_message": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delivery_note"?: string | null,"gift_bought_at"?: string | null,"gift_photo_path"?: string | null,"gift_received_at"?: string | null,"gift_sent_at"?: string | null,"giver_id": string,"group_id": string,"id"?: string,"leaf_salt"?: string,"pickup_code"?: string | null,"receiver_id": string,"recipient_last_read_at"?: string,"revealed_at"?: string | null,"santa_last_read_at"?: string,"thanks_at"?: string | null,"thanks_message"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"delivery_note"?: string | null,"gift_bought_at"?: string | null,"gift_photo_path"?: string | null,"gift_received_at"?: string | null,"gift_sent_at"?: string | null,"giver_id"?: string,"group_id"?: string,"id"?: string,"leaf_salt"?: string,"pickup_code"?: string | null,"receiver_id"?: string,"recipient_last_read_at"?: string,"revealed_at"?: string | null,"santa_last_read_at"?: string,"thanks_at"?: string | null,"thanks_message"?: string | null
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
                },"delivery_preferences": {
                  Row: {
                    "details": string | null,"group_id": string,"method": Database["public"]['Enums']["delivery_method"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "details"?: string | null,"group_id": string,"method"?: Database["public"]['Enums']["delivery_method"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "details"?: string | null,"group_id"?: string,"method"?: Database["public"]['Enums']["delivery_method"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "delivery_preferences_group_id_user_id_fkey"
      columns: ["group_id","user_id"]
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
                },"gift_idea_runs": {
                  Row: {
                    "created_at": string,"giver_id": string,"group_id": string,"id": string,"ideas": NonNullable<Json>,"receiver_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"giver_id": string,"group_id": string,"id"?: string,"ideas": NonNullable<Json>,"receiver_id": string
                  }
                  Update: {
                    "created_at"?: string,"giver_id"?: string,"group_id"?: string,"id"?: string,"ideas"?: NonNullable<Json>,"receiver_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gift_idea_runs_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gift_idea_runs_group_id_giver_id_fkey"
      columns: ["group_id","giver_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "gift_idea_runs_group_id_receiver_id_fkey"
      columns: ["group_id","receiver_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    }
                  ]
                },"gift_swipes": {
                  Row: {
                    "card_key": string,"category": string,"created_at": string,"description": string | null,"emoji": string | null,"group_id": string,"id": string,"price_max": number,"price_min": number,"source": string,"title": string,"user_id": string,"verdict": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_key": string,"category": string,"created_at"?: string,"description"?: string | null,"emoji"?: string | null,"group_id": string,"id"?: string,"price_max": number,"price_min": number,"source": string,"title": string,"user_id": string,"verdict": string
                  }
                  Update: {
                    "card_key"?: string,"category"?: string,"created_at"?: string,"description"?: string | null,"emoji"?: string | null,"group_id"?: string,"id"?: string,"price_max"?: number,"price_min"?: number,"source"?: string,"title"?: string,"user_id"?: string,"verdict"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gift_swipes_group_id_user_id_fkey"
      columns: ["group_id","user_id"]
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
                },"group_invites": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"group_id": string,"id": string,"invited_by": string | null,"name": string | null,"send_count": number,"sent_at": string | null,"team": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"group_id": string,"id"?: string,"invited_by"?: string | null,"name"?: string | null,"send_count"?: number,"sent_at"?: string | null,"team"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"group_id"?: string,"id"?: string,"invited_by"?: string | null,"name"?: string | null,"send_count"?: number,"sent_at"?: string | null,"team"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_invites_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invites_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_invites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "group_id": string,"joined_at": string,"role": Database["public"]['Enums']["member_role"],"team": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"joined_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"team"?: string | null,"user_id": string
                  }
                  Update: {
                    "group_id"?: string,"joined_at"?: string,"role"?: Database["public"]['Enums']["member_role"],"team"?: string | null,"user_id"?: string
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
                },"joint_gift_contributions": {
                  Row: {
                    "amount": number,"created_at": string,"gift_id": string,"paid_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"gift_id": string,"paid_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"gift_id"?: string,"paid_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "joint_gift_contributions_gift_id_fkey"
      columns: ["gift_id"]
isOneToOne: false
      referencedRelation: "joint_gifts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "joint_gift_contributions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"joint_gifts": {
                  Row: {
                    "closed_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"for_user_id": string | null,"group_id": string,"id": string,"target_amount": number | null,"title": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"for_user_id"?: string | null,"group_id": string,"id"?: string,"target_amount"?: number | null,"title": string,"url"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"for_user_id"?: string | null,"group_id"?: string,"id"?: string,"target_amount"?: number | null,"title"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "joint_gifts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "joint_gifts_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "joint_gifts_group_id_for_user_id_fkey"
      columns: ["group_id","for_user_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    }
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
                    "created_at": string,"data": NonNullable<Json>,"email_pending": boolean,"emailed_at": string | null,"group_id": string | null,"id": string,"read_at": string | null,"telegram_sent_at": string | null,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"email_pending"?: boolean,"emailed_at"?: string | null,"group_id"?: string | null,"id"?: string,"read_at"?: string | null,"telegram_sent_at"?: string | null,"type": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"email_pending"?: boolean,"emailed_at"?: string | null,"group_id"?: string | null,"id"?: string,"read_at"?: string | null,"telegram_sent_at"?: string | null,"type"?: string,"user_id"?: string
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
                },"telegram_chats": {
                  Row: {
                    "chat_id": number,"notifications": boolean,"telegram_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "chat_id": number,"notifications"?: boolean,"telegram_id": string,"updated_at"?: string
                  }
                  Update: {
                    "chat_id"?: number,"notifications"?: boolean,"telegram_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"marketplace_products": {
                  Row: {
                    "brand": string | null,"currency": string,"external_id": string,"image_url": string | null,"key": string,"marketplace": string,"old_price": number | null,"price": number | null,"rating": number | null,"reviews": number | null,"title": string,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"currency": string,"external_id": string,"image_url"?: string | null,"key": string,"marketplace": string,"old_price"?: number | null,"price"?: number | null,"rating"?: number | null,"reviews"?: number | null,"title": string,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "brand"?: string | null,"currency"?: string,"external_id"?: string,"image_url"?: string | null,"key"?: string,"marketplace"?: string,"old_price"?: number | null,"price"?: number | null,"rating"?: number | null,"reviews"?: number | null,"title"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_queries": {
                  Row: {
                    "error": string | null,"finished_at": string | null,"marketplace": string,"product_keys": string[],"query": string,"run_id": string | null,"started_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"finished_at"?: string | null,"marketplace": string,"product_keys"?: string[],"query": string,"run_id"?: string | null,"started_at"?: string,"status": string
                  }
                  Update: {
                    "error"?: string | null,"finished_at"?: string | null,"marketplace"?: string,"product_keys"?: string[],"query"?: string,"run_id"?: string | null,"started_at"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"santa_product_saves": {
                  Row: {
                    "created_at": string,"giver_id": string,"group_id": string,"product_key": string,"receiver_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"giver_id": string,"group_id": string,"product_key": string,"receiver_id": string
                  }
                  Update: {
                    "created_at"?: string,"giver_id"?: string,"group_id"?: string,"product_key"?: string,"receiver_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "santa_product_saves_group_id_giver_id_fkey"
      columns: ["group_id","giver_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "santa_product_saves_group_id_receiver_id_fkey"
      columns: ["group_id","receiver_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "santa_product_saves_product_key_fkey"
      columns: ["product_key"]
isOneToOne: false
      referencedRelation: "marketplace_products"
      referencedColumns: ["key"]
    }
                  ]
                },"wishlist_items": {
                  Row: {
                    "comment": string | null,"created_at": string,"currency": string | null,"group_id": string,"id": string,"image_url": string | null,"position": number,"price": number | null,"title": string,"url": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string | null,"created_at"?: string,"currency"?: string | null,"group_id": string,"id"?: string,"image_url"?: string | null,"position"?: number,"price"?: number | null,"title": string,"url"?: string | null,"user_id": string
                  }
                  Update: {
                    "comment"?: string | null,"created_at"?: string,"currency"?: string | null,"group_id"?: string,"id"?: string,"image_url"?: string | null,"position"?: number,"price"?: number | null,"title"?: string,"url"?: string | null,"user_id"?: string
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
                    "dont_gift": string | null,"group_id": string,"interests": string | null,"sizes": string | null,"swipe_summary": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dont_gift"?: string | null,"group_id": string,"interests"?: string | null,"sizes"?: string | null,"swipe_summary"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "dont_gift"?: string | null,"group_id"?: string,"interests"?: string | null,"sizes"?: string | null,"swipe_summary"?: string | null,"updated_at"?: string,"user_id"?: string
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
              "data": Json,"display_name": string,"email": string,"email_notifications": boolean,"group_id": string,"locale": string,"notification_id": string,"telegram_chat_id": number,"type": string,"user_id": string
            }[]
                           },
"claim_invites_to_send":
{ Args: { "p_group_id": string,"p_ids"?: (string)[] }; Returns: {
              "email": string,"id": string,"name": string
            }[]
                           },
"commit_draw":
{ Args: { "p_group_id": string,"p_pairs": Json }; Returns: undefined
                           },
"create_group":
{ Args: { "p_budget": number,"p_currency": string,"p_description"?: string,"p_draw_at": string,"p_exchange_date": string,"p_name": string,"p_timezone"?: string }; Returns: string
                           },
"create_joint_gift":
{ Args: { "p_description"?: string,"p_for_user_id"?: string,"p_group_id": string,"p_target_amount"?: number,"p_title": string,"p_url"?: string }; Returns: string
                           },
"delete_group":
{ Args: { "p_group_id": string }; Returns: undefined
                           },
"exclude_within_teams":
{ Args: { "p_group_id": string }; Returns: number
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
              "gift_photo_path": string,"giver_id": string,"receiver_id": string,"revealed_at": string,"thanks_message": string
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
"import_invites":
{ Args: { "p_group_id": string,"p_rows": Json }; Returns: Json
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
"mark_gift_sent":
{ Args: { "p_group_id": string,"p_note"?: string,"p_sent": boolean }; Returns: undefined
                           },
"mark_thread_read":
{ Args: { "p_as": Database["public"]['Enums']["chat_side"],"p_group_id": string }; Returns: undefined
                           },
"prepare_account_deletion":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"purge_expired_personal_data":
{ Args: Record<PropertyKey, never>; Returns: Json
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
"send_thanks":
{ Args: { "p_group_id": string,"p_message": string,"p_photo_path": string }; Returns: undefined
                           },
"set_contribution_paid":
{ Args: { "p_gift_id": string,"p_paid": boolean,"p_user_id": string }; Returns: undefined
                           },
"set_member_team":
{ Args: { "p_group_id": string,"p_team": string,"p_user_id": string }; Returns: undefined
                           },
"claim_product_query":
{ Args: { "p_marketplace": string,"p_query": string,"p_stale_after"?: unknown }; Returns: boolean
                           },
"take_ai_slot":
{ Args: { "p_kind": string }; Returns: boolean
                           },
"telegram_user":
{ Args: { "p_telegram_id": string }; Returns: {
              "display_name": string,"locale": string,"user_id": string
            }[]
                           },
"update_group":
{ Args: { "p_budget": number,"p_currency": string,"p_description"?: string,"p_draw_at": string,"p_exchange_date": string,"p_group_id": string,"p_name": string }; Returns: undefined
                           }
          }
          Enums: {
            "chat_side": "santa"|"recipient","delivery_method": "in_person"|"office"|"pickup_point"|"address","group_status": "open"|"drawn","member_role": "organizer"|"member"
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
            "chat_side": ["santa", "recipient"],"delivery_method": ["in_person", "office", "pickup_point", "address"],"group_status": ["open", "drawn"],"member_role": ["organizer", "member"]
          }
        }
} as const
