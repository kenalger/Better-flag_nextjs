export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      accessories: {
        Row: {
          created_at: string;
          details: string | null;
          discount: string | null;
          discounted_price: string | null;
          id: string;
          image_url: string | null;
          name: string;
          price: string | null;
          sku_code: string | null;
          slug: string;
          updated_at: string;
          webflow_id: string | null;
          weight_grams: number | null;
        };
        Insert: {
          created_at?: string;
          details?: string | null;
          discount?: string | null;
          discounted_price?: string | null;
          id?: string;
          image_url?: string | null;
          name: string;
          price?: string | null;
          sku_code?: string | null;
          slug: string;
          updated_at?: string;
          webflow_id?: string | null;
          weight_grams?: number | null;
        };
        Update: Partial<Database["public"]["Tables"]["accessories"]["Insert"]>;
        Relationships: [];
      };
      categories: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          slug: string;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          slug: string;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["categories"]["Insert"]>;
        Relationships: [];
      };
      custom_flag_accessory_options: {
        Row: { accessory_id: string; custom_flag_id: string };
        Insert: { accessory_id: string; custom_flag_id: string };
        Update: { accessory_id?: string; custom_flag_id?: string };
        Relationships: [];
      };
      custom_flag_configuration_options: {
        Row: { configuration_id: string; custom_flag_id: string };
        Insert: { configuration_id: string; custom_flag_id: string };
        Update: { configuration_id?: string; custom_flag_id?: string };
        Relationships: [];
      };
      custom_flag_configurations: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          image_url: string | null;
          name: string;
          price: string | null;
          slug: string;
          title: string | null;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          name: string;
          price?: string | null;
          slug: string;
          title?: string | null;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["custom_flag_configurations"]["Insert"]
        >;
        Relationships: [];
      };
      custom_flag_model_options: {
        Row: { custom_flag_id: string; model_id: string };
        Insert: { custom_flag_id: string; model_id: string };
        Update: { custom_flag_id?: string; model_id?: string };
        Relationships: [];
      };
      custom_flag_models: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          image_url: string | null;
          name: string;
          slug: string;
          title: string | null;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          name: string;
          slug: string;
          title?: string | null;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["custom_flag_models"]["Insert"]
        >;
        Relationships: [];
      };
      custom_flag_pricing_options: {
        Row: { custom_flag_id: string; pricing_id: string };
        Insert: { custom_flag_id: string; pricing_id: string };
        Update: { custom_flag_id?: string; pricing_id?: string };
        Relationships: [];
      };
      custom_flag_quantity_pricings: {
        Row: {
          created_at: string;
          discount: string | null;
          id: string;
          name: string;
          price: string | null;
          quantity: string | null;
          slug: string;
          tag_image_url: string | null;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          created_at?: string;
          discount?: string | null;
          id?: string;
          name: string;
          price?: string | null;
          quantity?: string | null;
          slug: string;
          tag_image_url?: string | null;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["custom_flag_quantity_pricings"]["Insert"]
        >;
        Relationships: [];
      };
      custom_flag_size_options: {
        Row: { custom_flag_id: string; size_id: string };
        Insert: { custom_flag_id: string; size_id: string };
        Update: { custom_flag_id?: string; size_id?: string };
        Relationships: [];
      };
      custom_flag_sizes: {
        Row: {
          created_at: string;
          id: string;
          mini_label: string | null;
          name: string;
          size_image_url: string | null;
          slug: string;
          updated_at: string;
          webflow_id: string | null;
          weight_grams: number | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          mini_label?: string | null;
          name: string;
          size_image_url?: string | null;
          slug: string;
          updated_at?: string;
          webflow_id?: string | null;
          weight_grams?: number | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["custom_flag_sizes"]["Insert"]
        >;
        Relationships: [];
      };
      custom_flags: {
        Row: {
          banner_url: string | null;
          category: Database["public"]["Enums"]["custom_flag_category"] | null;
          created_at: string;
          details_html: string | null;
          excerpt: string | null;
          id: string;
          is_featured: boolean;
          main_image_urls: string[];
          more_image_urls: string[];
          name: string;
          product_features_html: string | null;
          slug: string;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          banner_url?: string | null;
          category?: Database["public"]["Enums"]["custom_flag_category"] | null;
          created_at?: string;
          details_html?: string | null;
          excerpt?: string | null;
          id?: string;
          is_featured?: boolean;
          main_image_urls?: string[];
          more_image_urls?: string[];
          name: string;
          product_features_html?: string | null;
          slug: string;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["custom_flags"]["Insert"]>;
        Relationships: [];
      };
      product_categories: {
        Row: { category_id: string; product_id: string };
        Insert: { category_id: string; product_id: string };
        Update: { category_id?: string; product_id?: string };
        Relationships: [];
      };
      products: {
        Row: {
          created_at: string;
          default_sku_id: string | null;
          description: string | null;
          id: string;
          name: string;
          product_features_html: string | null;
          product_type: string | null;
          requires_shipping: boolean;
          sku_properties: Json | null;
          slug: string;
          tax_category: string | null;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          created_at?: string;
          default_sku_id?: string | null;
          description?: string | null;
          id?: string;
          name: string;
          product_features_html?: string | null;
          product_type?: string | null;
          requires_shipping?: boolean;
          sku_properties?: Json | null;
          slug: string;
          tax_category?: string | null;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["products"]["Insert"]>;
        Relationships: [];
      };
      resource_categories: {
        Row: {
          created_at: string;
          filter_value: string | null;
          id: string;
          initial_state: string | null;
          name: string;
          slug: string;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          created_at?: string;
          filter_value?: string | null;
          id?: string;
          initial_state?: string | null;
          name: string;
          slug: string;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["resource_categories"]["Insert"]
        >;
        Relationships: [];
      };
      resources: {
        Row: {
          category_id: string | null;
          contents_html: string | null;
          created_at: string;
          excerpt: string | null;
          id: string;
          name: string;
          published_at: string | null;
          seo_description: string | null;
          slug: string;
          sort_priority: number | null;
          thumbnail_url: string | null;
          time_to_read: string | null;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          category_id?: string | null;
          contents_html?: string | null;
          created_at?: string;
          excerpt?: string | null;
          id?: string;
          name: string;
          published_at?: string | null;
          seo_description?: string | null;
          slug: string;
          sort_priority?: number | null;
          thumbnail_url?: string | null;
          time_to_read?: string | null;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["resources"]["Insert"]>;
        Relationships: [];
      };
      intervlag_orders: {
        Row: {
          created_at: string;
          customer_company: string | null;
          customer_email: string;
          customer_name: string;
          customer_phone: string;
          delivery_choice: string;
          flag_name: string;
          flag_slug: string;
          id: string;
          reference: string;
          selections: Json;
          status: string;
          totals: Json;
          updated_at: string;
          xml_content: string;
        };
        Insert: {
          created_at?: string;
          customer_company?: string | null;
          customer_email: string;
          customer_name: string;
          customer_phone: string;
          delivery_choice: string;
          flag_name: string;
          flag_slug: string;
          id?: string;
          reference: string;
          selections: Json;
          status?: string;
          totals: Json;
          updated_at?: string;
          xml_content: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["intervlag_orders"]["Insert"]
        >;
        Relationships: [];
      };
      stripe_orders: {
        Row: {
          amount_total_cents: number;
          created_at: string;
          currency: string;
          customer_email: string | null;
          customer_name: string | null;
          id: string;
          items: Json;
          reference: string;
          status: string;
          stripe_payment_intent_id: string | null;
          stripe_session_id: string | null;
          updated_at: string;
          // B2B / VAT / invoice (migration 0005)
          is_business: boolean;
          company_name: string | null;
          vat_number: string | null;
          vat_validated: boolean | null;
          vat_rate_bp: number | null;
          vat_amount_cents: number | null;
          billing_address: Json | null;
          payment_method: string | null;
          financial_status: string | null;
          terms_accepted_at: string | null;
          invoice_number: string | null;
          due_at: string | null;
          paid_at: string | null;
          invoice_pdf_url: string | null;
        };
        Insert: {
          amount_total_cents: number;
          created_at?: string;
          currency?: string;
          customer_email?: string | null;
          customer_name?: string | null;
          id?: string;
          items: Json;
          reference: string;
          status?: string;
          stripe_payment_intent_id?: string | null;
          stripe_session_id?: string | null;
          updated_at?: string;
          // B2B / VAT / invoice (migration 0005)
          is_business?: boolean;
          company_name?: string | null;
          vat_number?: string | null;
          vat_validated?: boolean | null;
          vat_rate_bp?: number | null;
          vat_amount_cents?: number | null;
          billing_address?: Json | null;
          payment_method?: string | null;
          financial_status?: string | null;
          terms_accepted_at?: string | null;
          invoice_number?: string | null;
          due_at?: string | null;
          paid_at?: string | null;
          invoice_pdf_url?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["stripe_orders"]["Insert"]>;
        Relationships: [];
      };
      ready_to_buy_items: {
        Row: {
          created_at: string;
          id: string;
          meta_description: string | null;
          name: string;
          product_code_html: string | null;
          product_external_id: string | null;
          product_main_description_html: string | null;
          product_main_image_url: string | null;
          product_price: string | null;
          product_title: string | null;
          slug: string;
          updated_at: string;
          webflow_id: string | null;
        };
        Insert: {
          created_at?: string;
          id?: string;
          meta_description?: string | null;
          name: string;
          product_code_html?: string | null;
          product_external_id?: string | null;
          product_main_description_html?: string | null;
          product_main_image_url?: string | null;
          product_price?: string | null;
          product_title?: string | null;
          slug: string;
          updated_at?: string;
          webflow_id?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["ready_to_buy_items"]["Insert"]
        >;
        Relationships: [];
      };
      skus: {
        Row: {
          billing_method: string | null;
          compare_at_price_currency: string | null;
          compare_at_price_value: number | null;
          created_at: string;
          height: number | null;
          id: string;
          length: number | null;
          main_image_url: string | null;
          more_image_urls: string[];
          name: string;
          price_currency: string | null;
          price_value: number | null;
          product_id: string;
          sku_code: string | null;
          sku_values: Json | null;
          slug: string;
          updated_at: string;
          webflow_id: string | null;
          weight: number | null;
          weight_grams: number | null;
          width: number | null;
        };
        Insert: {
          billing_method?: string | null;
          compare_at_price_currency?: string | null;
          compare_at_price_value?: number | null;
          created_at?: string;
          height?: number | null;
          id?: string;
          length?: number | null;
          main_image_url?: string | null;
          more_image_urls?: string[];
          name: string;
          price_currency?: string | null;
          price_value?: number | null;
          product_id: string;
          sku_code?: string | null;
          sku_values?: Json | null;
          slug: string;
          updated_at?: string;
          webflow_id?: string | null;
          weight?: number | null;
          weight_grams?: number | null;
          width?: number | null;
        };
        Update: Partial<Database["public"]["Tables"]["skus"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      custom_flag_category: "flags" | "banners" | "accessories";
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
