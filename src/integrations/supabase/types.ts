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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      categories: {
        Row: {
          created_at: string | null
          id: number
          parent_id: number | null
          title_ar: string
          title_en: string
          title_fr: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: number
          parent_id?: number | null
          title_ar: string
          title_en: string
          title_fr: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: number
          parent_id?: number | null
          title_ar?: string
          title_en?: string
          title_fr?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          color: Json | null
          created_at: string
          id: number
          image_url: string | null
          order_id: number
          product_code: string
          product_id: number | null
          quantity: number
          quantity_box: number
          title_ar: string
          title_en: string
          title_fr: string
          unit_price: number | null
        }
        Insert: {
          color?: Json | null
          created_at?: string
          id?: never
          image_url?: string | null
          order_id: number
          product_code: string
          product_id?: number | null
          quantity: number
          quantity_box: number
          title_ar: string
          title_en: string
          title_fr: string
          unit_price?: number | null
        }
        Update: {
          color?: Json | null
          created_at?: string
          id?: never
          image_url?: string | null
          order_id?: number
          product_code?: string
          product_id?: number | null
          quantity?: number
          quantity_box?: number
          title_ar?: string
          title_en?: string
          title_fr?: string
          unit_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_settings: {
        Row: {
          id: boolean
          owner_phone: string | null
          updated_at: string
        }
        Insert: {
          id?: boolean
          owner_phone?: string | null
          updated_at?: string
        }
        Update: {
          id?: boolean
          owner_phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      order_notifications: {
        Row: {
          actor_name: string | null
          attempts: number
          claimed_at: string | null
          created_at: string
          error: string | null
          id: number
          order_id: number
          order_status: Database["public"]["Enums"]["order_status"]
          phone: string
          placed: boolean
          provider_id: string | null
          recipient: string
          send_after: string
          state: string
          updated_at: string
        }
        Insert: {
          actor_name?: string | null
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          error?: string | null
          id?: never
          order_id: number
          order_status: Database["public"]["Enums"]["order_status"]
          phone: string
          placed: boolean
          provider_id?: string | null
          recipient: string
          send_after?: string
          state?: string
          updated_at?: string
        }
        Update: {
          actor_name?: string | null
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          error?: string | null
          id?: never
          order_id?: number
          order_status?: Database["public"]["Enums"]["order_status"]
          phone?: string
          placed?: boolean
          provider_id?: string | null
          recipient?: string
          send_after?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_notifications_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: string
          cancelled_from: Database["public"]["Enums"]["order_status"] | null
          created_at: string
          customer_name: string
          id: number
          locale: string
          notes: string | null
          phone: string
          status: Database["public"]["Enums"]["order_status"]
          total: number | null
          updated_at: string
          user_id: string | null
        }
        Insert: {
          address: string
          cancelled_from?: Database["public"]["Enums"]["order_status"] | null
          created_at?: string
          customer_name: string
          id?: never
          locale?: string
          notes?: string | null
          phone: string
          status?: Database["public"]["Enums"]["order_status"]
          total?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address?: string
          cancelled_from?: Database["public"]["Enums"]["order_status"] | null
          created_at?: string
          customer_name?: string
          id?: never
          locale?: string
          notes?: string | null
          phone?: string
          status?: Database["public"]["Enums"]["order_status"]
          total?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      products: {
        Row: {
          additional_colors: number | null
          category_id: number
          code: string
          colors: Json | null
          created_at: string | null
          diameter: number | null
          id: number
          images: string[] | null
          is_featured: boolean | null
          length: number | null
          material_ar: string
          material_en: string
          material_fr: string
          price: number | null
          primary_image_url: string | null
          quantity_bag: number
          quantity_box: number
          title_ar: string
          title_en: string
          title_fr: string
          top_products: boolean | null
          updated_at: string | null
          weight: number | null
        }
        Insert: {
          additional_colors?: number | null
          category_id: number
          code: string
          colors?: Json | null
          created_at?: string | null
          diameter?: number | null
          id?: number
          images?: string[] | null
          is_featured?: boolean | null
          length?: number | null
          material_ar: string
          material_en: string
          material_fr: string
          price?: number | null
          primary_image_url?: string | null
          quantity_bag: number
          quantity_box: number
          title_ar: string
          title_en: string
          title_fr: string
          top_products?: boolean | null
          updated_at?: string | null
          weight?: number | null
        }
        Update: {
          additional_colors?: number | null
          category_id?: number
          code?: string
          colors?: Json | null
          created_at?: string | null
          diameter?: number | null
          id?: number
          images?: string[] | null
          is_featured?: boolean | null
          length?: number | null
          material_ar?: string
          material_en?: string
          material_fr?: string
          price?: number | null
          primary_image_url?: string | null
          quantity_bag?: number
          quantity_box?: number
          title_ar?: string
          title_en?: string
          title_fr?: string
          top_products?: boolean | null
          updated_at?: string | null
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: string | null
          city: string | null
          country: string | null
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          nickname: string | null
          phone: string | null
          shipping_company_name: string | null
          shipping_company_phone: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id: string
          last_name?: string
          nickname?: string | null
          phone?: string | null
          shipping_company_name?: string | null
          shipping_company_phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          email?: string | null
          first_name?: string
          id?: string
          last_name?: string
          nickname?: string | null
          phone?: string | null
          shipping_company_name?: string | null
          shipping_company_phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      website_settings: {
        Row: {
          id: boolean
          show_prices: boolean
          updated_at: string
        }
        Insert: {
          id?: boolean
          show_prices?: boolean
          updated_at?: string
        }
        Update: {
          id?: boolean
          show_prices?: boolean
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_add_order_item: {
        Args: {
          p_color?: string
          p_order_id: number
          p_product_id: number
          p_quantity: number
        }
        Returns: number
      }
      admin_delete_user: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      admin_list_admins: {
        Args: Record<PropertyKey, never>
        Returns: {
          active: boolean
          created_at: string
          email: string | null
          first_name: string
          id: string
          is_super_admin: boolean
          last_name: string
          last_sign_in_at: string | null
        }[]
      }
      admin_list_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          address: string | null
          banned: boolean
          created_at: string
          email: string | null
          first_name: string
          id: string
          last_name: string
          last_sign_in_at: string | null
          phone: string | null
          providers: string[]
        }[]
      }
      admin_remove_order_item: {
        Args: { p_item_id: number }
        Returns: undefined
      }
      admin_set_order_item_color: {
        Args: { p_color: string; p_item_id: number }
        Returns: undefined
      }
      admin_set_order_item_quantity: {
        Args: { p_item_id: number; p_quantity: number }
        Returns: undefined
      }
      admin_set_order_item_price: {
        Args: { p_item_id: number; p_price: number }
        Returns: undefined
      }
      admin_set_order_status: {
        Args: {
          p_order_id: number
          p_status: Database["public"]["Enums"]["order_status"]
        }
        Returns: undefined
      }
      admin_restore_order: {
        Args: { p_order_id: number }
        Returns: Database["public"]["Enums"]["order_status"]
      }
      admin_revert_order_status: {
        Args: {
          p_from: Database["public"]["Enums"]["order_status"]
          p_order_id: number
        }
        Returns: Database["public"]["Enums"]["order_status"]
      }
      admin_revoke_sessions: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      admin_set_admin_active: {
        Args: { active: boolean; target_user_id: string }
        Returns: undefined
      }
      admin_set_user_banned: {
        Args: { banned: boolean; target_user_id: string }
        Returns: undefined
      }
      is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_super_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      place_order: {
        Args: {
          p_address: string
          p_items: Json
          p_locale?: string
          p_notes?: string
        }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin"
      order_status:
        | "new"
        | "confirmed"
        | "processing"
        | "delivering"
        | "completed"
        | "cancelled"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["admin"],
      order_status: [
        "new",
        "confirmed",
        "processing",
        "delivering",
        "completed",
        "cancelled",
      ],
    },
  },
} as const
