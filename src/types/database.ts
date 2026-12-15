/*
 * Types for the tables and functions the front end uses, written by hand from
 * supabase/schema.sql and supabase/migrations (same shape as `supabase gen types`).
 * Keep this file in step with the SQL; it does not change the database.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  handle: string;
  cash_balance: number;
  smus_balance: number;
  created_at: string;
};

export type MarketStateRow = {
  id: number;
  pool_sb: number;
  pool_smus: number;
  total_supply: number;
  updated_at: string;
};

export type MarketTickRow = {
  id: number;
  price_sb: number;
  created_at: string;
};

export type TradeSide = 'buy' | 'sell';

export type TradeRow = {
  id: string;
  user_id: string;
  trader_handle: string;
  side: TradeSide;
  smus_amount: number;
  sb_amount: number;
  price_sb: number;
  fee_sb: number;
  created_at: string;
};

export type ListingStatus = 'active' | 'offer_only' | 'sold' | 'withdrawn' | 'traded';

export type ListingRow = {
  id: string;
  asset_id: string;
  seller_id: string;
  seller_handle: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  image_url: string | null;
  image_alt: string;
  price_sb: number;
  allow_trade: boolean;
  file_count: number;
  status: ListingStatus;
  created_at: string;
  updated_at: string;
};

export type ListingInsert = {
  asset_id: string;
  seller_id: string;
  seller_handle: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  image_url: string | null;
  image_alt: string;
  price_sb: number;
  allow_trade: boolean;
  status?: ListingStatus;
};

export type AssetRow = {
  id: string;
  owner_id: string;
  display_name: string;
  created_at: string;
};

export type AssetFileRow = {
  id: string;
  asset_id: string;
  file_name: string;
  storage_path: string;
  content_type: string;
  size_bytes: number;
  created_at: string;
};

export type OfferStatus = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';

export type OfferRow = {
  id: string;
  listing_id: string;
  proposer_id: string;
  recipient_id: string;
  offered_asset_id: string;
  listing_title: string;
  offered_asset_title: string;
  proposer_handle: string;
  recipient_handle: string;
  cash_offer_sb: number;
  message: string;
  status: OfferStatus;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, never, never>;
      market_state: Table<MarketStateRow, never, never>;
      market_ticks: Table<MarketTickRow, never, never>;
      trades: Table<TradeRow, never, never>;
      marketplace_assets: Table<
        AssetRow,
        { owner_id: string; display_name: string },
        { display_name?: string }
      >;
      marketplace_asset_files: Table<AssetFileRow, Omit<AssetFileRow, 'id' | 'created_at'>, never>;
      marketplace_listings: Table<ListingRow, ListingInsert, Partial<ListingInsert>>;
      marketplace_offers: Table<OfferRow, never, never>;
    };
    Views: { [_ in never]: never };
    Functions: {
      ensure_smus_profile: { Args: Record<string, never>; Returns: ProfileRow };
      place_smus_trade: {
        Args: { p_side: TradeSide; p_amount: number; p_min_receive?: number };
        Returns: Json;
      };
      get_smus_leaderboard: {
        Args: { p_limit?: number };
        Returns: { id: string; handle: string; portfolio_value: number; rank: number }[];
      };
      get_smus_market_24h_stats: {
        Args: Record<string, never>;
        Returns: { volume_sb: number; trade_count: number; high_price: number; low_price: number }[];
      };
      purchase_marketplace_listing: {
        Args: { p_listing_id: string; p_idempotency_key: string };
        Returns: Json;
      };
      make_marketplace_offer: {
        Args: {
          p_listing_id: string;
          p_offered_asset_id: string;
          p_cash_offer_sb?: number;
          p_message?: string;
        };
        Returns: Json;
      };
      respond_marketplace_offer: { Args: { p_offer_id: string; p_accept: boolean }; Returns: Json };
      cancel_marketplace_offer: { Args: { p_offer_id: string }; Returns: Json };
      smus_casino_state: { Args: Record<string, never>; Returns: Json };
      smus_casino_action: {
        Args: { p_round: string; p_action: string; p_holds?: number[] };
        Returns: Json;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
