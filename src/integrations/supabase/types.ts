export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      bookings: {
        Row: {
          confirmation_code: string;
          created_at: string;
          end_date: string | null;
          id: string;
          kind: string;
          notes: string;
          price: number | null;
          provider: string;
          start_date: string | null;
          status: string;
          title: string;
          trip_id: string | null;
          updated_at: string;
          url: string;
          user_id: string;
        };
        Insert: {
          confirmation_code?: string;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          kind: string;
          notes?: string;
          price?: number | null;
          provider?: string;
          start_date?: string | null;
          status?: string;
          title: string;
          trip_id?: string | null;
          updated_at?: string;
          url?: string;
          user_id?: string;
        };
        Update: {
          confirmation_code?: string;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          kind?: string;
          notes?: string;
          price?: number | null;
          provider?: string;
          start_date?: string | null;
          status?: string;
          title?: string;
          trip_id?: string | null;
          updated_at?: string;
          url?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      trip_invites: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          created_by: string;
          expires_at: string;
          id: string;
          revoked_at: string | null;
          role: string;
          token_hash: string;
          trip_id: string;
        };
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          created_by: string;
          expires_at: string;
          id?: string;
          revoked_at?: string | null;
          role: string;
          token_hash: string;
          trip_id: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          created_by?: string;
          expires_at?: string;
          id?: string;
          revoked_at?: string | null;
          role?: string;
          token_hash?: string;
          trip_id?: string;
        };
        Relationships: [];
      };
      trip_members: {
        Row: {
          created_at: string;
          nickname: string;
          role: string;
          trip_id: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          nickname?: string;
          role: string;
          trip_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          nickname?: string;
          role?: string;
          trip_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      traveler_preferences: {
        Row: {
          accessibility: string[];
          created_at: string;
          dietary: string[];
          home_airport: string;
          home_city: string;
          interests: string[];
          memberships: string[];
          transport_mode: string;
          travel_style: string;
          travelers: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          accessibility?: string[];
          created_at?: string;
          dietary?: string[];
          home_airport?: string;
          home_city?: string;
          interests?: string[];
          memberships?: string[];
          transport_mode?: string;
          travel_style?: string;
          travelers?: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          accessibility?: string[];
          created_at?: string;
          dietary?: string[];
          home_airport?: string;
          home_city?: string;
          interests?: string[];
          memberships?: string[];
          transport_mode?: string;
          travel_style?: string;
          travelers?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      trips: {
        Row: {
          created_at: string;
          data: Json;
          deleted_at: string | null;
          id: string;
          name: string;
          revision: number;
          schema_version: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          data: Json;
          deleted_at?: string | null;
          id?: string;
          name: string;
          revision?: number;
          schema_version?: number;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          data?: Json;
          deleted_at?: string | null;
          id?: string;
          name?: string;
          revision?: number;
          schema_version?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_contact_message: {
        Args: { p_topic: string; p_name: string; p_email: string; p_message: string };
        Returns: string;
      };
      accept_trip_invite: { Args: { p_token: string; p_nickname?: string }; Returns: string };
      create_trip_invite: { Args: { p_trip_id: string; p_role?: string }; Returns: string };
      get_shared_trip: { Args: { p_trip_id: string }; Returns: Json };
      list_my_shared_trips: {
        Args: Record<PropertyKey, never>;
        Returns: { trip_id: string; name: string; role: string; updated_at: string }[];
      };
      count_usage: {
        Args: { p_user: string; p_network: string | null; p_feature: string; p_units?: number };
        Returns: string;
      };
      revoke_trip_invite: { Args: { p_invite_id: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
