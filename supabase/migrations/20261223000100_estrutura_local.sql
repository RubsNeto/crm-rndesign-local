

SET LOCAL check_function_bodies = false;

SET LOCAL search_path = public, extensions, pg_catalog;

CREATE EXTENSION IF NOT EXISTS "btree_gist" WITH SCHEMA "public";

CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";

CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "public";

CREATE SCHEMA IF NOT EXISTS "drizzle" AUTHORIZATION postgres;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

CREATE TYPE "public"."activity_type" AS ENUM ('call', 'email', 'meeting', 'note', 'task', 'stage_change');

CREATE TYPE "public"."app_role" AS ENUM ('admin', 'member');

CREATE TYPE "public"."contact_status" AS ENUM ('lead', 'prospect', 'customer', 'churned');

CREATE TYPE "public"."conversation_status" AS ENUM ('ai_active', 'human_takeover', 'closed');

CREATE TYPE "public"."crm_role" AS ENUM ('diretor', 'gerente', 'agente');

CREATE TYPE "public"."deal_status" AS ENUM ('open', 'won', 'lost');

CREATE TYPE "public"."distribution_mode" AS ENUM ('open_queue', 'round_robin', 'ai_directed');

CREATE TYPE "public"."messaging_provider" AS ENUM ('evolution', 'meta_official', 'zernio');

CREATE SEQUENCE "drizzle"."__drizzle_migrations_id_seq" AS integer INCREMENT 1 MINVALUE 1 MAXVALUE 2147483647 START 1 CACHE 1 NO CYCLE;

CREATE TABLE "drizzle"."__drizzle_migrations" (
  "id" integer NOT NULL,
  "hash" text NOT NULL,
  "created_at" bigint
);

CREATE TABLE "public"."activities" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "type" activity_type NOT NULL,
  "title" text NOT NULL,
  "body" text,
  "contact_id" uuid,
  "deal_id" uuid,
  "company_id" uuid,
  "user_id" uuid,
  "due_date" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "import_id" uuid,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."agent_action_runs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "conversation_id" uuid,
  "contact_id" uuid,
  "source_message_id" uuid,
  "action_key" text NOT NULL,
  "idempotency_key" text NOT NULL,
  "input" jsonb NOT NULL,
  "output" jsonb,
  "status" text NOT NULL,
  "error_code" text,
  "started_at" timestamp with time zone NOT NULL,
  "finished_at" timestamp with time zone
);

CREATE TABLE "public"."ai_knowledge_faqs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "question" text NOT NULL,
  "answer" text NOT NULL,
  "order" integer NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "from_template_id" uuid,
  "fts" tsvector GENERATED ALWAYS AS (to_tsvector('portuguese'::regconfig, (question || ' '::text) || answer)) STORED
);

CREATE TABLE "public"."ai_knowledge_objections" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "objection" text NOT NULL,
  "response" text NOT NULL,
  "order" integer NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "from_template_id" uuid,
  "fts" tsvector GENERATED ALWAYS AS (to_tsvector('portuguese'::regconfig, (objection || ' '::text) || response)) STORED
);

CREATE TABLE "public"."ai_messaging_config" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "is_active" boolean NOT NULL,
  "agent_name" text NOT NULL,
  "agent_tone" text NOT NULL,
  "agent_objective" text NOT NULL,
  "system_prompt" text NOT NULL,
  "prompt_version" integer NOT NULL,
  "fallback_message" text NOT NULL,
  "context_window_size" integer NOT NULL,
  "response_delay_ms" integer NOT NULL,
  "cooldown_ms" integer NOT NULL,
  "max_ai_turns_before_human" integer NOT NULL,
  "working_hours" jsonb NOT NULL,
  "human_trigger_rules" jsonb NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "voice_enabled" boolean NOT NULL,
  "voice_id" text,
  "voice_response_mode" text NOT NULL,
  "funnel_actions" jsonb NOT NULL,
  "outreach" jsonb NOT NULL,
  "analysis" jsonb NOT NULL,
  "retomada_desde" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."ai_prompt_versions" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "version" integer NOT NULL,
  "system_prompt" text NOT NULL,
  "notes" text,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."ai_source_profiles" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "source" text NOT NULL,
  "label" text,
  "instruction" text NOT NULL,
  "outreach_instruction" text NOT NULL,
  "outreach_template_name" text,
  "funnel_mode" text NOT NULL,
  "initial_stage_id" uuid,
  "is_active" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "outreach_template_language" text,
  "outreach_template_variables" jsonb
);

CREATE TABLE "public"."api_keys" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "key_hash" text NOT NULL,
  "key_prefix" text NOT NULL,
  "created_by" uuid,
  "last_used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "scopes" text[] NOT NULL,
  "rate_limit_per_minute" integer NOT NULL
);

CREATE TABLE "public"."api_keys_registry" (
  "id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "service_name" text NOT NULL,
  "vault_secret_id" uuid NOT NULL,
  "label" text,
  "is_active" boolean,
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone,
  "org_id" uuid
);

CREATE TABLE "public"."api_rate_limits" (
  "key_id" uuid NOT NULL,
  "window_start" timestamp with time zone NOT NULL,
  "count" integer NOT NULL
);

CREATE TABLE "public"."api_request_logs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "key_id" uuid,
  "method" text NOT NULL,
  "path" text NOT NULL,
  "status" integer NOT NULL,
  "duration_ms" integer,
  "error" text,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."appointments" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "contact_id" uuid,
  "deal_id" uuid,
  "owner_id" uuid,
  "conversation_id" uuid,
  "title" text NOT NULL,
  "description" text,
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone NOT NULL,
  "timezone" text NOT NULL,
  "location" text,
  "meeting_url" text,
  "status" text NOT NULL,
  "source" text NOT NULL,
  "external_event_id" text,
  "calendar_sync_status" text NOT NULL,
  "calendar_sync_error" text,
  "reminder_sent_at" timestamp with time zone,
  "confirmed_at" timestamp with time zone,
  "no_show_marked_at" timestamp with time zone,
  "cancel_reason" text,
  "activity_id" uuid,
  "metadata" jsonb NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."assistente_conversas" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "titulo" text NOT NULL,
  "mensagens" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."assistente_propostas" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "autor_id" uuid NOT NULL,
  "tipo" text NOT NULL,
  "status" text NOT NULL,
  "pedido" text NOT NULL,
  "versao_base" integer NOT NULL,
  "prompt_base" text NOT NULL,
  "conteudo" text,
  "resumo" text,
  "mudancas" jsonb NOT NULL,
  "sugestoes" jsonb NOT NULL,
  "perguntas" jsonb NOT NULL,
  "o_que_testar" jsonb NOT NULL,
  "modelo" text,
  "erro" text,
  "versao_aplicada" integer,
  "editada" boolean NOT NULL,
  "criada_em" timestamp with time zone NOT NULL,
  "pronta_em" timestamp with time zone,
  "decidida_em" timestamp with time zone,
  "decidida_por" uuid
);

CREATE TABLE "public"."assistente_uso" (
  "user_id" uuid NOT NULL,
  "janela" timestamp with time zone NOT NULL,
  "usos" integer NOT NULL
);

CREATE TABLE "public"."audit_logs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid,
  "action" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" uuid,
  "meta" jsonb NOT NULL,
  "ip_address" text,
  "session_id" text,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."automation_logs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "automation_id" uuid NOT NULL,
  "status" text NOT NULL,
  "trigger_data" jsonb,
  "result" jsonb,
  "error_msg" text,
  "ran_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."automations" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "is_active" boolean NOT NULL,
  "trigger" jsonb NOT NULL,
  "conditions" jsonb NOT NULL,
  "actions" jsonb NOT NULL,
  "created_by" uuid,
  "run_count" integer NOT NULL,
  "error_count" integer NOT NULL,
  "last_run_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "from_template_id" uuid,
  "is_demo" boolean NOT NULL
);

CREATE TABLE "public"."calendar_integrations" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "grant_id" text NOT NULL,
  "grant_provider" text,
  "account_email" text,
  "calendar_id" text NOT NULL,
  "status" text NOT NULL,
  "sync_enabled" boolean NOT NULL,
  "create_meet" boolean NOT NULL,
  "api_base" text,
  "last_synced_at" timestamp with time zone,
  "last_error" text,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."calendar_oauth_states" (
  "state" text NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "app_origin" text,
  "api_base" text,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."calls" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "contact_id" uuid,
  "deal_id" uuid,
  "phone_number_id" uuid,
  "campaign_id" uuid,
  "direction" text NOT NULL,
  "status" text NOT NULL,
  "from_number" text,
  "to_number" text,
  "provider_call_sid" text,
  "elevenlabs_conversation_id" text,
  "purpose" text NOT NULL,
  "started_at" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "duration_seconds" integer,
  "recording_path" text,
  "transcript" jsonb NOT NULL,
  "summary" text,
  "classification" jsonb,
  "activity_id" uuid,
  "metadata" jsonb NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."campaign_recipients" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "campaign_id" uuid NOT NULL,
  "contact_id" uuid,
  "phone_number" text NOT NULL,
  "status" text NOT NULL,
  "sent_at" timestamp with time zone,
  "error_msg" text,
  "channel_contact_id" text,
  "sent_content" text,
  "provider_message_id" text,
  "channel_account_id" uuid,
  "conversation_id" uuid,
  "delivered_at" timestamp with time zone,
  "read_at" timestamp with time zone
);

CREATE TABLE "public"."campaigns" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "status" text NOT NULL,
  "message_template" text NOT NULL,
  "variables" jsonb NOT NULL,
  "audience_type" text NOT NULL,
  "audience_config" jsonb NOT NULL,
  "source_tag_id" uuid,
  "scheduled_at" timestamp with time zone,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "total_recipients" integer NOT NULL,
  "sent_count" integer NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "provider" text NOT NULL,
  "template_name" text,
  "template_language" text,
  "channel" text NOT NULL,
  "rodada_em" timestamp with time zone,
  "motivo_da_pausa" text,
  "channel_account_id" uuid
);

CREATE TABLE "public"."capture_forms" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "fields" jsonb NOT NULL,
  "target_pipeline_id" uuid,
  "target_stage_id" uuid,
  "automation_id" uuid,
  "is_active" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "source_default" text NOT NULL,
  "success_message" text,
  "redirect_url" text,
  "consent_text" text,
  "theme" jsonb NOT NULL,
  "submissions_count" integer NOT NULL,
  "last_submission_at" timestamp with time zone
);

CREATE TABLE "public"."channel_accounts" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "provider" messaging_provider NOT NULL,
  "channel" text NOT NULL,
  "evolution_config_id" uuid,
  "meta_config_id" uuid,
  "zernio_account_id" text,
  "label" text NOT NULL,
  "role" text NOT NULL,
  "ai_enabled" boolean NOT NULL,
  "ai_instruction" text NOT NULL,
  "ai_funnel_mode" text NOT NULL,
  "notifications_default" boolean NOT NULL,
  "is_active" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "provider_status" text,
  "provider_status_detail" text,
  "provider_checked_at" timestamp with time zone,
  "provider_down_since" timestamp with time zone,
  "provider_failures" integer NOT NULL
);

CREATE TABLE "public"."channel_distribution_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "channel" text NOT NULL,
  "distribution_mode" distribution_mode NOT NULL,
  "offline_timeout_minutes" integer NOT NULL,
  "max_conversations_per_agent" integer,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."companies" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "domain" text,
  "industry" text,
  "size" text,
  "website" text,
  "owner_id" uuid,
  "custom_fields" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "import_id" uuid
);

CREATE TABLE "public"."conexao_oauth_estados" (
  "state" text NOT NULL,
  "org_id" uuid NOT NULL,
  "ferramenta_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "app_origin" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."contact_group_members" (
  "group_id" uuid NOT NULL,
  "contact_id" uuid NOT NULL
);

CREATE TABLE "public"."contact_groups" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "type" text NOT NULL,
  "criteria" jsonb NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."contact_merges" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "primary_contact_id" uuid NOT NULL,
  "merged_contact_id" uuid NOT NULL,
  "merged_by" uuid,
  "merged_at" timestamp with time zone
);

CREATE TABLE "public"."contact_tags" (
  "contact_id" uuid NOT NULL,
  "tag_id" uuid NOT NULL
);

CREATE TABLE "public"."contacts" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "first_name" text NOT NULL,
  "last_name" text,
  "email" text,
  "phone" text,
  "whatsapp_phone" text,
  "title" text,
  "status" contact_status NOT NULL,
  "lead_score" integer NOT NULL,
  "owner_id" uuid,
  "company_id" uuid,
  "source" text,
  "custom_fields" jsonb NOT NULL,
  "merged_into_id" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "is_active" boolean,
  "avatar_url" text,
  "avatar_synced_at" timestamp with time zone,
  "client_memory" jsonb NOT NULL,
  "import_id" uuid
);

CREATE TABLE "public"."conversation_imports" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "source_platform" text NOT NULL,
  "file_name" text,
  "total_conversations" integer,
  "total_messages" integer,
  "status" text NOT NULL,
  "error_msg" text,
  "imported_by" uuid,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone
);

CREATE TABLE "public"."conversation_messages" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "provider_message_id" text,
  "direction" text NOT NULL,
  "type" text NOT NULL,
  "content" text,
  "media_url" text,
  "is_from_ai" boolean NOT NULL,
  "is_internal_note" boolean NOT NULL,
  "sent_by" uuid,
  "status" text NOT NULL,
  "sent_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "scheduled_message_id" uuid,
  "origem" text,
  "erro_do_envio" text,
  "anuncio" jsonb
);

CREATE TABLE "public"."conversations" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "contact_id" uuid,
  "deal_id" uuid,
  "phone_number" text NOT NULL,
  "status" conversation_status NOT NULL,
  "assigned_to" uuid,
  "team_id" uuid,
  "provider" messaging_provider NOT NULL,
  "provider_conversation_id" text,
  "last_message_at" timestamp with time zone,
  "last_message_preview" text,
  "unread_count" integer NOT NULL,
  "tags" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "channel" text NOT NULL,
  "channel_contact_id" text,
  "channel_contact_name" text,
  "is_demo" boolean NOT NULL,
  "first_response_at" timestamp with time zone,
  "first_response_minutes" integer,
  "sla_breached" boolean,
  "resolved_at" timestamp with time zone,
  "import_id" uuid,
  "imported_at" timestamp with time zone,
  "channel_account_id" uuid,
  "aguardando_desde" timestamp with time zone,
  "ia_desde" timestamp with time zone,
  "nps_em" timestamp with time zone
);

CREATE TABLE "public"."convites" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "email" text NOT NULL,
  "papel" app_role NOT NULL,
  "crm_role" crm_role,
  "manager_id" uuid,
  "convidado_por" uuid,
  "criado_em" timestamp with time zone NOT NULL,
  "expira_em" timestamp with time zone NOT NULL,
  "aceito_em" timestamp with time zone,
  "aceito_por" uuid,
  "cancelado_em" timestamp with time zone
);

CREATE TABLE "public"."crm_connections" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "auth_type" text NOT NULL,
  "label" text,
  "vault_secret_id" uuid,
  "account_domain" text,
  "api_base" text,
  "status" text NOT NULL,
  "structure" jsonb NOT NULL,
  "stage_map" jsonb NOT NULL,
  "last_sync_at" timestamp with time zone,
  "last_error" text,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."crm_oauth_states" (
  "state" text NOT NULL,
  "org_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "user_id" uuid,
  "app_origin" text,
  "created_at" timestamp with time zone NOT NULL,
  "login_base" text
);

CREATE TABLE "public"."custom_field_definitions" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "entity_type" text NOT NULL,
  "field_key" text NOT NULL,
  "field_label" text NOT NULL,
  "field_type" text NOT NULL,
  "options" jsonb NOT NULL,
  "is_required" boolean NOT NULL,
  "field_order" integer NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."deal_products" (
  "id" uuid NOT NULL,
  "deal_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "quantity" numeric NOT NULL,
  "unit_price" numeric NOT NULL,
  "total_price" numeric GENERATED ALWAYS AS (quantity * unit_price) STORED,
  "billing" text NOT NULL
);

CREATE TABLE "public"."deal_tags" (
  "deal_id" uuid NOT NULL,
  "tag_id" uuid NOT NULL
);

CREATE TABLE "public"."deals" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "title" text NOT NULL,
  "value" numeric NOT NULL,
  "currency" text NOT NULL,
  "stage_id" uuid,
  "contact_id" uuid,
  "company_id" uuid,
  "owner_id" uuid,
  "close_date" date,
  "probability" numeric NOT NULL,
  "status" deal_status NOT NULL,
  "loss_reason_id" uuid,
  "qualification" jsonb NOT NULL,
  "custom_fields" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "ai_close_probability" numeric,
  "ai_close_probability_updated_at" timestamp with time zone,
  "ai_close_factors" jsonb,
  "import_id" uuid,
  "closed_at" timestamp with time zone
);

CREATE TABLE "public"."distribuicao" (
  "id" boolean NOT NULL,
  "contrato" integer NOT NULL,
  "projeto" uuid NOT NULL,
  "ref" text NOT NULL,
  "canal" text NOT NULL,
  "versao" integer NOT NULL,
  "pedido" uuid NOT NULL,
  "vez" integer NOT NULL
);

CREATE TABLE "public"."email_connections" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "email" text NOT NULL,
  "access_token" text,
  "refresh_token" text,
  "token_expiry" timestamp with time zone,
  "is_active" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."email_sequence_enrollments" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "sequence_id" uuid NOT NULL,
  "contact_id" uuid NOT NULL,
  "status" text NOT NULL,
  "current_step" integer NOT NULL,
  "enrolled_at" timestamp with time zone NOT NULL,
  "completed_at" timestamp with time zone,
  "last_sent_at" timestamp with time zone,
  "falhas" integer NOT NULL,
  "tentar_em" timestamp with time zone,
  "motivo" text
);

CREATE TABLE "public"."email_sequence_steps" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "sequence_id" uuid NOT NULL,
  "template_id" uuid,
  "delay_days" integer NOT NULL,
  "order" integer NOT NULL
);

CREATE TABLE "public"."email_sequences" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "is_active" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "from_template_id" uuid
);

CREATE TABLE "public"."email_settings" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "from_name" text,
  "from_email" text,
  "reply_to" text,
  "domain_verified" boolean NOT NULL,
  "api_base" text,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."email_templates" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "subject" text NOT NULL,
  "body_html" text NOT NULL,
  "variables" jsonb NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "from_template_id" uuid
);

CREATE TABLE "public"."emails" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid,
  "contact_id" uuid,
  "deal_id" uuid,
  "direction" text NOT NULL,
  "subject" text,
  "body_html" text,
  "from_email" text,
  "to_emails" jsonb NOT NULL,
  "status" text NOT NULL,
  "thread_id" text,
  "open_count" integer NOT NULL,
  "sent_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "provider" text NOT NULL
);

CREATE TABLE "public"."envios_do_crm" (
  "provider_message_id" text NOT NULL,
  "org_id" uuid NOT NULL,
  "enviado_em" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."erp_integration_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "outbound_url" text,
  "outbound_auth_type" text,
  "outbound_auth_config" jsonb,
  "outbound_events" text[],
  "outbound_field_mappings" jsonb,
  "inbound_token" text NOT NULL,
  "inbound_event_handlers" jsonb,
  "is_active" boolean,
  "last_outbound_at" timestamp with time zone,
  "last_inbound_at" timestamp with time zone,
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone
);

CREATE TABLE "public"."erp_webhook_logs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "direction" text NOT NULL,
  "event_type" text NOT NULL,
  "payload" jsonb,
  "status" text NOT NULL,
  "error_msg" text,
  "created_at" timestamp with time zone
);

CREATE TABLE "public"."evolution_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "instance_name" text NOT NULL,
  "display_name" text NOT NULL,
  "server_url" text NOT NULL,
  "api_key" text NOT NULL,
  "status" text NOT NULL,
  "phone_number" text,
  "qr_code" text,
  "is_active" boolean NOT NULL,
  "connected_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "webhook_token" text NOT NULL
);

CREATE TABLE "public"."ferramentas_da_empresa" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "nome" text,
  "nome_normalizado" text GENERATED ALWAYS AS (lower(btrim(regexp_replace(nome, '[[:space:]]+'::text, ' '::text, 'g'::text)))) STORED,
  "tipo" text NOT NULL,
  "sistema" text,
  "origem" text NOT NULL,
  "status" text NOT NULL,
  "webhook_endpoint_id" uuid,
  "segredo" text,
  "liberacoes" jsonb NOT NULL,
  "jornada" jsonb NOT NULL,
  "conferencia" jsonb,
  "conferida_em" timestamp with time zone,
  "sincronizada_em" timestamp with time zone,
  "sincronizando_ate" timestamp with time zone,
  "sincronizando_por" uuid,
  "sync_estado" jsonb NOT NULL,
  "ultimo_erro" text,
  "primeira_venda_avisada_em" timestamp with time zone,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."followup_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "is_active" boolean NOT NULL,
  "max_attempts" integer NOT NULL,
  "on_limit_reached" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "from_template_id" uuid,
  "is_demo" boolean NOT NULL,
  "ativada_em" timestamp with time zone
);

CREATE TABLE "public"."followup_executions" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "step_order" integer NOT NULL,
  "attempts" integer NOT NULL,
  "status" text NOT NULL,
  "next_attempt_at" timestamp with time zone,
  "cancelled_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "motivo" text,
  "situacao_anterior" contact_status
);

CREATE TABLE "public"."followup_steps" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "order" integer NOT NULL,
  "delay_hours" integer NOT NULL,
  "message_template" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "media_path" text,
  "media_url" text,
  "media_type" text,
  "media_filename" text,
  "is_demo" boolean NOT NULL,
  "template_name" text,
  "template_language" text,
  "template_variables" jsonb NOT NULL
);

CREATE TABLE "public"."google_oauth_tokens" (
  "id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "access_token" text NOT NULL,
  "refresh_token" text,
  "token_expiry" timestamp with time zone,
  "scopes" text[],
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."import_rows" (
  "id" uuid NOT NULL,
  "import_id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "row_number" integer NOT NULL,
  "raw" jsonb NOT NULL,
  "status" text NOT NULL,
  "entity_type" text,
  "entity_id" uuid,
  "error" text,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."imports" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "source" text NOT NULL,
  "file_name" text,
  "status" text NOT NULL,
  "mapping" jsonb NOT NULL,
  "stats" jsonb NOT NULL,
  "error_report" text,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "completed_at" timestamp with time zone,
  "undone_at" timestamp with time zone,
  "connection_id" uuid
);

CREATE TABLE "public"."integration_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "config" jsonb NOT NULL,
  "is_active" boolean NOT NULL,
  "connected_at" timestamp with time zone NOT NULL,
  "connected_by" uuid
);

CREATE TABLE "public"."integration_sandbox_captures" (
  "id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "method" text NOT NULL,
  "path" text NOT NULL,
  "query" jsonb NOT NULL,
  "headers" jsonb NOT NULL,
  "body" jsonb,
  "raw_body" text,
  "response_status" integer NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."integration_sandbox_sessions" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "token" text NOT NULL,
  "label" text,
  "response_status" integer NOT NULL,
  "webhook_url" text,
  "webhook_events" jsonb,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."knowledge_chunks" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "document_id" uuid NOT NULL,
  "chunk_index" integer NOT NULL,
  "content" text NOT NULL,
  "fts" tsvector GENERATED ALWAYS AS (to_tsvector('portuguese'::regconfig, content)) STORED,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."knowledge_documents" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "title" text NOT NULL,
  "content" text NOT NULL,
  "doc_type" text NOT NULL,
  "source_url" text,
  "file_name" text,
  "fingerprint" text,
  "status" text NOT NULL,
  "is_active" boolean NOT NULL,
  "ingestion_report" jsonb NOT NULL,
  "error_message" text,
  "chunk_count" integer NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."knowledge_facts" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "title" text NOT NULL,
  "category" text NOT NULL,
  "question" text,
  "fact" text NOT NULL,
  "source" text,
  "status" text NOT NULL,
  "is_active" boolean NOT NULL,
  "always_include" boolean NOT NULL,
  "valid_from" timestamp with time zone NOT NULL,
  "expires_at" timestamp with time zone,
  "confirmed_by" uuid,
  "confirmed_at" timestamp with time zone,
  "fts" tsvector GENERATED ALWAYS AS (to_tsvector('portuguese'::regconfig, (((COALESCE(title, ''::text) || ' '::text) || COALESCE(question, ''::text)) || ' '::text) || fact)) STORED,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."lead_score_history" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "contact_id" uuid NOT NULL,
  "points" integer NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "channel" text
);

CREATE TABLE "public"."lead_scoring_rules" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "event_type" text NOT NULL,
  "label" text NOT NULL,
  "points" integer NOT NULL,
  "is_active" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "channel" text
);

CREATE TABLE "public"."library_templates" (
  "id" uuid NOT NULL,
  "category" text NOT NULL,
  "subcategory" text NOT NULL,
  "title" text NOT NULL,
  "description" text NOT NULL,
  "preview" text,
  "content" jsonb NOT NULL,
  "tags" text[],
  "is_active" boolean,
  "sort_order" integer,
  "created_at" timestamp with time zone
);

CREATE TABLE "public"."loss_reasons" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "label" text NOT NULL,
  "order" integer NOT NULL
);

CREATE TABLE "public"."messaging_config" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "provider" messaging_provider NOT NULL,
  "distribution_mode" distribution_mode NOT NULL,
  "offline_timeout_minutes" integer NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."meta_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "display_name" text NOT NULL,
  "phone_number_id" text NOT NULL,
  "business_account_id" text NOT NULL,
  "access_token" text NOT NULL,
  "phone_number" text,
  "status" text NOT NULL,
  "is_active" boolean NOT NULL,
  "settings" jsonb NOT NULL,
  "webhook_verified" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "app_secret" text,
  "webhook_verify_token" text NOT NULL
);

CREATE TABLE "public"."notification_deliveries" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "notification_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "channel" text NOT NULL,
  "status" text NOT NULL,
  "attempts" integer NOT NULL,
  "last_error" text,
  "scheduled_at" timestamp with time zone NOT NULL,
  "sent_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."notification_preferences" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "event_type" text NOT NULL,
  "channel_in_app" boolean NOT NULL,
  "channel_whatsapp" boolean NOT NULL,
  "channel_email" boolean NOT NULL
);

CREATE TABLE "public"."notification_templates" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "event_type" text NOT NULL,
  "title_template" text NOT NULL,
  "body_template" text NOT NULL,
  "email_subject" text NOT NULL,
  "email_html" text NOT NULL,
  "whatsapp_text" text NOT NULL,
  "whatsapp_template_name" text,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."notifications" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "type" text NOT NULL,
  "title" text NOT NULL,
  "body" text,
  "entity_type" text,
  "entity_id" uuid,
  "is_read" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."nps_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "is_active" boolean,
  "message" text NOT NULL,
  "thank_you_message" text NOT NULL,
  "delay_minutes" integer NOT NULL,
  "active_channels" text[],
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone,
  "is_demo" boolean NOT NULL,
  "ativada_em" timestamp with time zone
);

CREATE TABLE "public"."nps_responses" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "contact_id" uuid,
  "agent_id" uuid,
  "score" integer,
  "comment" text,
  "channel" text,
  "responded_at" timestamp with time zone,
  "sent_at" timestamp with time zone,
  "thanked_at" timestamp with time zone,
  "is_demo" boolean NOT NULL
);

CREATE TABLE "public"."onboarding_progress" (
  "id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "completed_steps" jsonb,
  "is_completed" boolean,
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone
);

CREATE TABLE "public"."organizations" (
  "id" uuid NOT NULL,
  "name" text NOT NULL,
  "logo_url" text,
  "timezone" text NOT NULL,
  "currency" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "business_sector" text,
  "business_description" text,
  "target_audience" text,
  "main_problem_solved" text,
  "brand_tone" text,
  "ai_prohibitions" text,
  "good_response_example" text,
  "setup_completed" boolean,
  "setup_completed_at" timestamp with time zone,
  "company_size" text,
  "auto_create_deal_on_conversation" boolean NOT NULL,
  "history_settings" jsonb NOT NULL,
  "business_model" text NOT NULL,
  "sells" text NOT NULL,
  "starter_kit_applied_at" timestamp with time zone,
  "crm_model" jsonb,
  "ajuda" jsonb,
  "carteira_dos_vendedores" text NOT NULL,
  "distribuicao_leads" text NOT NULL
);

CREATE TABLE "public"."pedidos_de_token" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "chave" text NOT NULL,
  "criado_em" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."phone_numbers" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "e164" text NOT NULL,
  "label" text,
  "provider" text NOT NULL,
  "twilio_sid" text,
  "elevenlabs_phone_number_id" text,
  "inbound_behavior" text NOT NULL,
  "forward_to" text,
  "outbound_enabled" boolean NOT NULL,
  "status" text NOT NULL,
  "capabilities" jsonb NOT NULL,
  "metadata" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."pipeline_stages" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "pipeline_id" uuid NOT NULL,
  "name" text NOT NULL,
  "order" integer NOT NULL,
  "color" text NOT NULL,
  "win_probability" numeric NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "auto_message_template" text,
  "auto_message_delay_hours" integer,
  "required_fields" jsonb,
  "move_on_reply" boolean NOT NULL,
  "move_on_reply_from_stage_id" uuid,
  "ai_trigger_criteria" text
);

CREATE TABLE "public"."pipelines" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "currency" text NOT NULL,
  "is_default" boolean NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."products" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "price" numeric NOT NULL,
  "currency" text NOT NULL,
  "is_active" boolean NOT NULL,
  "custom_fields" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "stock_quantity" integer,
  "stock_minimum_alert" integer,
  "track_stock" boolean,
  "kind" text NOT NULL,
  "billing" text NOT NULL,
  "unit" text,
  "duration_minutes" integer,
  "setup_fee" numeric NOT NULL
);

CREATE TABLE "public"."profiles" (
  "id" uuid NOT NULL,
  "full_name" text NOT NULL,
  "email" text NOT NULL,
  "avatar_url" text,
  "status" text,
  "is_active" boolean NOT NULL,
  "is_approved" boolean NOT NULL,
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone,
  "phone" text,
  "company" text,
  "org_id" uuid,
  "crm_role" crm_role,
  "manager_id" uuid,
  "assigned_channels" text[] NOT NULL
);

CREATE TABLE "public"."project_config" (
  "key" text NOT NULL,
  "value" text NOT NULL,
  "updated_at" timestamp with time zone
);

CREATE TABLE "public"."quick_replies" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "shortcut" text NOT NULL,
  "title" text NOT NULL,
  "message" text NOT NULL,
  "category" text,
  "is_active" boolean,
  "created_by" uuid,
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone,
  "is_demo" boolean NOT NULL
);

CREATE TABLE "public"."rodizio_de_leads_vez" (
  "user_id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "ultima_em" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."sales_goals" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "goal_type" text NOT NULL,
  "target_value" numeric NOT NULL,
  "current_value" numeric NOT NULL,
  "period_month" integer NOT NULL,
  "period_year" integer NOT NULL,
  "assign_type" text NOT NULL,
  "user_id" uuid,
  "team_id" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "is_demo" boolean NOT NULL,
  "goal_subtype" text,
  "criteria" jsonb,
  "name" text,
  "period_kind" text NOT NULL,
  "period_start" date NOT NULL,
  "period_end" date NOT NULL,
  "filters" jsonb NOT NULL
);

CREATE TABLE "public"."scheduled_messages" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "contact_id" uuid NOT NULL,
  "conversation_id" uuid,
  "deal_id" uuid,
  "message" text NOT NULL,
  "channel" text,
  "scheduled_at" timestamp with time zone NOT NULL,
  "status" text NOT NULL,
  "sent_at" timestamp with time zone,
  "error_msg" text,
  "created_by" uuid,
  "pipeline_stage_id" uuid,
  "created_at" timestamp with time zone
);

CREATE TABLE "public"."scheduling_policies" (
  "org_id" uuid NOT NULL,
  "ai_enabled" boolean NOT NULL,
  "default_duration_minutes" integer NOT NULL,
  "buffer_minutes" integer NOT NULL,
  "min_notice_minutes" integer NOT NULL,
  "max_days_ahead" integer NOT NULL,
  "weekdays" integer[] NOT NULL,
  "start_time" time without time zone NOT NULL,
  "end_time" time without time zone NOT NULL,
  "require_literal_confirmation" boolean NOT NULL,
  "default_owner_id" uuid,
  "reminder_minutes_before" integer NOT NULL,
  "reminder_text" text NOT NULL,
  "reminder_template_name" text,
  "no_show_after_minutes" integer NOT NULL,
  "no_show_text" text NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."setup_progress" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "completed_steps" text[],
  "current_step" text,
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone
);

CREATE TABLE "public"."sla_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "first_response_minutes" integer NOT NULL,
  "resolution_hours" integer NOT NULL,
  "alert_threshold_percent" integer NOT NULL,
  "active_channels" text[],
  "is_active" boolean,
  "created_at" timestamp with time zone,
  "updated_at" timestamp with time zone
);

CREATE TABLE "public"."subido_feed_settings" (
  "org_id" uuid NOT NULL,
  "api_key_hash" text,
  "api_key_last4" text,
  "updated_at" timestamp with time zone NOT NULL,
  "updated_by" uuid,
  "last_read_at" timestamp with time zone
);

CREATE TABLE "public"."tags" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "color" text NOT NULL
);

CREATE TABLE "public"."team_members" (
  "team_id" uuid NOT NULL,
  "user_id" uuid NOT NULL
);

CREATE TABLE "public"."teams" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "manager_id" uuid,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."tracking_events" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "contact_id" uuid,
  "visitor_id" text,
  "event_type" text NOT NULL,
  "page_url" text,
  "meta" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."unanswered_questions" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "conversation_id" uuid,
  "contact_id" uuid,
  "question" text NOT NULL,
  "context" text,
  "status" text NOT NULL,
  "kind" text NOT NULL,
  "metadata" jsonb NOT NULL,
  "resolved_fact_id" uuid,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."user_roles" (
  "id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" app_role NOT NULL,
  "created_at" timestamp with time zone
);

CREATE TABLE "public"."voice_agents" (
  "org_id" uuid NOT NULL,
  "elevenlabs_agent_id" text,
  "voice_id" text,
  "first_message" text NOT NULL,
  "language" text NOT NULL,
  "max_duration_seconds" integer NOT NULL,
  "prompt_extra" text,
  "webhook_secret" text NOT NULL,
  "api_base" text,
  "synced_at" timestamp with time zone,
  "last_error" text,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."voice_campaign_contacts" (
  "id" uuid NOT NULL,
  "campaign_id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "contact_id" uuid NOT NULL,
  "status" text NOT NULL,
  "call_id" uuid,
  "attempts" integer NOT NULL,
  "dispatch_after" timestamp with time zone NOT NULL,
  "last_error" text
);

CREATE TABLE "public"."voice_campaigns" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "phone_number_id" uuid,
  "purpose" text NOT NULL,
  "instruction" text,
  "status" text NOT NULL,
  "max_concurrent" integer NOT NULL,
  "total" integer NOT NULL,
  "placed" integer NOT NULL,
  "completed" integer NOT NULL,
  "failed" integer NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."webhook_deliveries" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "endpoint_id" uuid NOT NULL,
  "event_id" uuid NOT NULL,
  "event" text NOT NULL,
  "payload" jsonb NOT NULL,
  "status" text NOT NULL,
  "attempts" integer NOT NULL,
  "next_attempt_at" timestamp with time zone NOT NULL,
  "last_status_code" integer,
  "last_response" text,
  "last_error" text,
  "delivered_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "trace" jsonb,
  "recipe_hash" text
);

CREATE TABLE "public"."webhook_endpoints" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "url" text NOT NULL,
  "events" text[] NOT NULL,
  "secret" text NOT NULL,
  "headers" jsonb NOT NULL,
  "is_active" boolean NOT NULL,
  "last_success_at" timestamp with time zone,
  "last_failure_at" timestamp with time zone,
  "consecutive_failures" integer NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL,
  "format" text NOT NULL,
  "recipe" jsonb
);

CREATE TABLE "public"."webhook_inbound_keys" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "key_prefix" text NOT NULL,
  "key_hash" text NOT NULL,
  "is_active" boolean NOT NULL,
  "last_used_at" timestamp with time zone,
  "created_by" uuid,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."webhook_inbound_logs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "key_id" uuid,
  "idempotency_key" text,
  "action" text,
  "status" text NOT NULL,
  "http_status" integer NOT NULL,
  "request" jsonb,
  "response" jsonb,
  "error" text,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."webhook_recipe_versions" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "endpoint_id" uuid NOT NULL,
  "hash" text NOT NULL,
  "recipe" jsonb NOT NULL,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."whatsapp_inbound_queue" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "conversation_id" uuid NOT NULL,
  "message_id" uuid NOT NULL,
  "reason" text NOT NULL,
  "status" text NOT NULL,
  "process_after" timestamp with time zone NOT NULL,
  "processed_at" timestamp with time zone,
  "attempts" integer NOT NULL,
  "last_error" text,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."whatsapp_template_drafts" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "name" text NOT NULL,
  "category" text NOT NULL,
  "language" text NOT NULL,
  "body_text" text NOT NULL,
  "example_params" jsonb NOT NULL,
  "status" text NOT NULL,
  "error" text,
  "submitted_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL
);

CREATE TABLE "public"."zernio_configs" (
  "id" uuid NOT NULL,
  "org_id" uuid NOT NULL,
  "api_key" text NOT NULL,
  "profile_id" text NOT NULL,
  "webhook_secret" text,
  "active_channels" text[] NOT NULL,
  "status" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL,
  "updated_at" timestamp with time zone NOT NULL
);

CREATE TEMP TABLE restore_seen_routines (oid oid PRIMARY KEY) ON COMMIT DROP;

INSERT INTO restore_seen_routines SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public';

CREATE OR REPLACE FUNCTION public._flowcrm_com_dados()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare
  tabela regclass;
  ocupada boolean;
begin
  foreach tabela in array array[to_regclass('public.contacts'), to_regclass('public.deals'), to_regclass('public.conversations')] loop
    if tabela is not null then
      execute format('select exists(select from %s t where to_jsonb(t)->>''is_demo'' is distinct from ''true'')', tabela) into ocupada;
      if ocupada then return true; end if;
    end if;
  end loop;
  return false;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_com_dados'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public._flowcrm_contas()
 RETURNS TABLE(id uuid, desde timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
  select u.id, coalesce(u.email_confirmed_at,u.last_sign_in_at) from auth.users u
   where u.is_anonymous is not true and u.deleted_at is null and nullif(btrim(u.email),'') is not null
     and coalesce(u.email_confirmed_at,u.last_sign_in_at) is not null
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_contas'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public._flowcrm_guardas_presentes()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select not exists (
    select from unnest(public._flowcrm_tabelas()) as alvo(oid)
    where not exists(select from pg_trigger t where t.tgrelid=alvo.oid and t.tgname='flowcrm_trava_escrita'
       and t.tgfoid='public._flowcrm_travar_escrita()'::regprocedure and t.tgtype=62 and t.tgenabled='O'
       and not t.tgisinternal and t.tgqual is null and t.tgnargs=0))
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_guardas_presentes'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public._flowcrm_instalada()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
begin
  if exists(select from public._flowcrm_contas()) or exists(select from public.profiles) then return true; end if;
  return public._flowcrm_com_dados();
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_instalada'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public._flowcrm_rotinas()
 RETURNS oid[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select array_agg(p.oid) from pg_catalog.pg_proc p where p.pronamespace='public'::regnamespace
     and (p.proname in ('agendar_dispatcher','chamar_function','create_secret','garantir_infra_do_projeto',
                        'registrar_app_url','registrar_url_do_projeto') or p.proname like '%\_update\_secret')
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_rotinas'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public._flowcrm_tabelas()
 RETURNS regclass[]
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select array_agg(c.oid::regclass order by n.ordem) from unnest(array[
    'public.activities',
    'public.agent_action_runs',
    'public.ai_knowledge_faqs',
    'public.ai_knowledge_objections',
    'public.ai_messaging_config',
    'public.ai_prompt_versions',
    'public.ai_source_profiles',
    'public.api_keys',
    'public.api_keys_registry',
    'public.api_rate_limits',
    'public.api_request_logs',
    'public.appointments',
    'public.assistente_conversas',
    'public.assistente_propostas',
    'public.assistente_uso',
    'public.audit_logs',
    'public.automation_logs',
    'public.automations',
    'public.calendar_integrations',
    'public.calendar_oauth_states',
    'public.calls',
    'public.campaign_recipients',
    'public.campaigns',
    'public.capture_forms',
    'public.channel_accounts',
    'public.channel_distribution_configs',
    'public.companies',
    'public.conexao_oauth_estados',
    'public.contact_group_members',
    'public.contact_groups',
    'public.contact_merges',
    'public.contact_tags',
    'public.contacts',
    'public.conversation_imports',
    'public.conversation_messages',
    'public.conversations',
    'public.convites',
    'public.crm_connections',
    'public.crm_oauth_states',
    'public.custom_field_definitions',
    'public.deal_products',
    'public.deal_tags',
    'public.deals',
    'public.email_connections',
    'public.email_sequence_enrollments',
    'public.email_sequence_steps',
    'public.email_sequences',
    'public.email_settings',
    'public.email_templates',
    'public.emails',
    'public.envios_do_crm',
    'public.erp_integration_configs',
    'public.erp_webhook_logs',
    'public.evolution_configs',
    'public.ferramentas_da_empresa',
    'public.followup_configs',
    'public.followup_executions',
    'public.followup_steps',
    'public.google_oauth_tokens',
    'public.import_rows',
    'public.imports',
    'public.integration_configs',
    'public.integration_sandbox_captures',
    'public.integration_sandbox_sessions',
    'public.knowledge_chunks',
    'public.knowledge_documents',
    'public.knowledge_facts',
    'public.lead_score_history',
    'public.lead_scoring_rules',
    'public.library_templates',
    'public.loss_reasons',
    'public.messaging_config',
    'public.meta_configs',
    'public.notification_deliveries',
    'public.notification_preferences',
    'public.notification_templates',
    'public.notifications',
    'public.nps_configs',
    'public.nps_responses',
    'public.onboarding_progress',
    'public.organizations',
    'public.pedidos_de_token',
    'public.phone_numbers',
    'public.pipeline_stages',
    'public.pipelines',
    'public.products',
    'public.profiles',
    'public.project_config',
    'public.quick_replies',
    'public.rodizio_de_leads_vez',
    'public.sales_goals',
    'public.scheduled_messages',
    'public.scheduling_policies',
    'public.setup_progress',
    'public.sla_configs',
    'public.subido_feed_settings',
    'public.tags',
    'public.team_members',
    'public.teams',
    'public.tracking_events',
    'public.unanswered_questions',
    'public.user_roles',
    'public.voice_agents',
    'public.voice_campaign_contacts',
    'public.voice_campaigns',
    'public.webhook_deliveries',
    'public.webhook_endpoints',
    'public.webhook_inbound_keys',
    'public.webhook_inbound_logs',
    'public.webhook_recipe_versions',
    'public.whatsapp_inbound_queue',
    'public.whatsapp_template_drafts',
    'public.zernio_configs'
  ]) with ordinality n(nome,ordem) join pg_class c on c.oid=to_regclass(n.nome) and c.relkind='r'
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_tabelas'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public._flowcrm_travar_escrita()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
begin
  perform public.exigir_instalacao();
  return null;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_travar_escrita'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public._flowcrm_vazio()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare
  tabelas regclass[] := public._flowcrm_tabelas();
  tabela regclass;
  ocupada boolean;
begin
  if coalesce(cardinality(tabelas),0)<>113
     or exists(select from auth.users) or exists(select from auth.identities)
     or exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where c.relkind in ('r','p','m','f') and n.nspname !~ '^pg_' and case
            when n.nspname='public' then c.relkind<>'r' or not c.relrowsecurity or c.relowner<>'postgres'::regrole
              or (c.oid<>all(tabelas) and c.oid<>'public.distribuicao'::regclass)
            when n.nspname in ('auth','storage','realtime','supabase_migrations','drizzle','information_schema') then false
            else c.relowner='postgres'::regrole and not exists(select from pg_depend d
              where d.classid='pg_class'::regclass and d.objid=c.oid and d.deptype='e') end)
  then return false; end if;
  foreach tabela in array tabelas loop
    execute format('select exists(select from %s)',tabela) into ocupada;
    if ocupada then return false; end if;
  end loop;
  return true;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='_flowcrm_vazio'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.aceitar_convite(p_convite uuid, p_user uuid, p_email text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v public.convites;
  v_perfil record;
BEGIN
  SELECT * INTO v FROM public.convites c
   WHERE c.id = p_convite AND c.aceito_em IS NULL AND c.cancelado_em IS NULL AND c.expira_em > now()
     AND c.email = lower(btrim(p_email))
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  SELECT p.is_active, p.is_approved, p.crm_role INTO v_perfil FROM public.profiles p WHERE p.id = p_user FOR UPDATE;
  -- Conta recusada ou desativada só volta pela mão do administrador.
  IF NOT FOUND OR NOT v_perfil.is_active THEN
    RETURN false;
  END IF;

  UPDATE public.convites SET aceito_em = now(), aceito_por = p_user WHERE id = v.id;
  -- Já estava dentro, com papel: o convite se encerra e o papel de hoje fica. Com a aprovação
  -- desligada, a conta nova entra aprovada e sem papel: aí vale o do convite.
  IF v_perfil.is_approved AND (v_perfil.crm_role IS NOT NULL OR public.has_role(p_user, 'admin'::public.app_role)) THEN
    RETURN false;
  END IF;
  UPDATE public.profiles
     SET is_approved = true, org_id = v.org_id, crm_role = v.crm_role,
         manager_id = (SELECT g.id FROM public.profiles g WHERE g.id = v.manager_id AND g.is_active),
         updated_at = now()
   WHERE id = p_user;
  DELETE FROM public.user_roles WHERE user_id = p_user;
  INSERT INTO public.user_roles (user_id, role) VALUES (p_user, v.papel);
  RETURN true;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='aceitar_convite'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.achar_contato_pelo_telefone(p_org uuid, p_telefone text, p_adotar boolean DEFAULT false)
 RETURNS TABLE(id uuid, avatar_synced_at timestamp with time zone)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
DECLARE
  v_chave text := public.telefone_chave(p_telefone);
  v_id uuid;
  v_foto timestamptz;
  v_whatsapp text;
BEGIN
  IF v_chave IS NULL THEN
    RETURN;
  END IF;

  SELECT c.id, c.avatar_synced_at, c.whatsapp_phone INTO v_id, v_foto, v_whatsapp
    FROM public.contacts c
   WHERE c.org_id = p_org AND c.merged_into_id IS NULL
     AND public.telefone_chave(c.whatsapp_phone) = v_chave
   ORDER BY (c.whatsapp_phone = p_telefone) DESC, c.updated_at DESC, c.id
   LIMIT 1;

  IF v_id IS NULL AND NOT (
    v_chave ~ '^[1-9]{2}[2-5][0-9]{7}$'
    AND (SELECT count(*) FROM public.contacts c
          WHERE c.org_id = p_org AND c.merged_into_id IS NULL AND public.telefone_chave(c.phone) = v_chave) > 1
  ) THEN
    SELECT c.id, c.avatar_synced_at, c.whatsapp_phone INTO v_id, v_foto, v_whatsapp
      FROM public.contacts c
     WHERE c.org_id = p_org AND c.merged_into_id IS NULL
       AND public.telefone_chave(c.phone) = v_chave
     ORDER BY c.updated_at DESC, c.id
     LIMIT 1;
  END IF;

  IF v_id IS NULL THEN
    RETURN;
  END IF;

  IF p_adotar AND NULLIF(btrim(v_whatsapp), '') IS NULL THEN
    BEGIN
      UPDATE public.contacts SET whatsapp_phone = p_telefone WHERE contacts.id = v_id;
    EXCEPTION WHEN unique_violation THEN
      NULL; -- outra mensagem da mesma rajada chegou primeiro
    END;
  END IF;

  RETURN QUERY SELECT v_id, v_foto;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='achar_contato_pelo_telefone'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.adjust_product_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r          record;
  v_delta    integer;
  v_novo     integer;
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'won' THEN
    v_delta := -1;
  ELSIF OLD.status = 'won' THEN
    v_delta := 1;
  ELSE
    RETURN NEW;
  END IF;

  FOR r IN
    SELECT dp.product_id, COALESCE(dp.quantity, 1) AS quantity,
           p.stock_quantity, p.stock_minimum_alert, p.name
      FROM deal_products dp
      JOIN products p ON p.id = dp.product_id
     WHERE dp.deal_id = NEW.id
       AND p.track_stock
       AND p.stock_quantity IS NOT NULL
  LOOP
    v_novo := GREATEST(0, r.stock_quantity + v_delta * r.quantity);

    UPDATE products
       SET stock_quantity = v_novo,
           updated_at = now()
     WHERE id = r.product_id;

    IF v_delta = -1
       AND r.stock_minimum_alert IS NOT NULL
       AND v_novo < r.stock_minimum_alert
       AND r.stock_quantity >= r.stock_minimum_alert THEN
      PERFORM notify_org_admins(
        NEW.org_id,
        'estoque_baixo',
        'Estoque baixo',
        format('%s ficou com %s unidade(s) em estoque (mínimo: %s).', r.name, v_novo, r.stock_minimum_alert),
        'product',
        r.product_id
      );
    END IF;
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='adjust_product_stock'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.admin_ativo_da_org(_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select auth.uid() is not null
    and _org is not null
    and exists (
      select 1
        from public.profiles p
       where p.id = auth.uid()
         and p.org_id = _org
         and p.is_active is true
         and p.is_approved is true
    )
    and coalesce(public.has_role(_user_id => auth.uid(), _role => 'admin'::public.app_role), false);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='admin_ativo_da_org'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.agendar_dispatcher(p_job text, p_schedule text, p_function text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.exigir_instalacao();
  PERFORM cron.unschedule(p_job) WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = p_job);
  IF p_function IS NULL THEN RETURN; END IF;
  PERFORM cron.schedule(p_job, p_schedule, format('SELECT public.chamar_function(%L)', p_function));
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='agendar_dispatcher'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.apagar_segredo_conexao_crm()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
BEGIN
  IF OLD.vault_secret_id IS NOT NULL THEN DELETE FROM vault.secrets WHERE id = OLD.vault_secret_id; END IF;
  RETURN OLD;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='apagar_segredo_conexao_crm'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.aplicar_proposta_assistente(_proposta uuid, _prompt text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_p public.assistente_propostas%rowtype;
  v_cfg record;
  v_editada boolean;
  v_texto text;
  v_versao int;
begin
  if auth.uid() is null then
    raise exception 'aplicar_proposta_assistente: precisa de login.' using errcode = '42501';
  end if;

  select * into v_p from public.assistente_propostas where id = _proposta for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrada');
  end if;
  if not public.admin_ativo_da_org(v_p.org_id) then
    -- Para quem é de outra empresa, a proposta não existe.
    return jsonb_build_object('ok', false, 'motivo', case when public.eh_da_org(v_p.org_id) then 'sem_permissao' else 'nao_encontrada' end);
  end if;
  if v_p.status = 'aplicada' then
    return jsonb_build_object('ok', false, 'motivo', 'ja_aplicada', 'versao', v_p.versao_aplicada);
  end if;
  if v_p.status <> 'pendente' then
    return jsonb_build_object('ok', false, 'motivo', v_p.status);
  end if;

  -- "Editar antes de aplicar" manda o texto editado; sem ele, vale o proposto.
  -- Editado e deixado em branco é vazia: nunca aplica o proposto no lugar.
  v_editada := _prompt is not null and _prompt is distinct from v_p.conteudo;
  v_texto := coalesce(_prompt, v_p.conteudo);
  if v_texto is null or btrim(v_texto, E' \t\r\n') = '' then
    return jsonb_build_object('ok', false, 'motivo', 'vazia');
  end if;
  if char_length(v_texto) > 60000 then
    return jsonb_build_object('ok', false, 'motivo', 'grande');
  end if;

  select prompt_version, system_prompt
    into v_cfg
    from public.ai_messaging_config
   where org_id = v_p.org_id
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'sem_config');
  end if;
  -- O prompt mudou depois da proposta (na tela de IA, por outra proposta ou
  -- por outra pessoa): avisa e não sobrescreve.
  if coalesce(v_cfg.prompt_version, 0) <> v_p.versao_base
     or v_cfg.system_prompt is distinct from v_p.prompt_base then
    return jsonb_build_object('ok', false, 'motivo', 'prompt_mudou');
  end if;
  -- Diferença só de espaço ou quebra de linha nas pontas não é mudança (a
  -- mesma regra do card).
  if btrim(v_texto, E' \t\r\n') = btrim(coalesce(v_cfg.system_prompt, ''), E' \t\r\n') then
    return jsonb_build_object('ok', false, 'motivo', 'sem_mudanca');
  end if;

  -- O mesmo que a tela de IA faz ao salvar um prompt diferente
  -- (useUpsertAIConfig): versão +1 e uma linha nova na aba Versões.
  v_versao := coalesce(v_cfg.prompt_version, 0) + 1;
  -- A versão de antes precisa estar na aba Versões para dar para voltar. Ela
  -- falta quando o prompt é de antes do histórico ou foi gravado fora da tela.
  insert into public.ai_prompt_versions (org_id, version, system_prompt, notes, created_by)
  select v_p.org_id, v_p.versao_base, v_p.prompt_base, 'Antes do assistente', null
   where not exists (
     select 1 from public.ai_prompt_versions
      where org_id = v_p.org_id and version = v_p.versao_base
   );
  update public.ai_messaging_config
     set system_prompt = v_texto,
         prompt_version = v_versao,
         updated_at = now()
   where org_id = v_p.org_id;
  insert into public.ai_prompt_versions (org_id, version, system_prompt, notes, created_by)
  values (
    v_p.org_id,
    v_versao,
    v_texto,
    'Assistente: ' || left(coalesce(nullif(btrim(v_p.resumo, E' \t\r\n'), ''), 'proposta aplicada'), 250)
      || case when v_editada then ' (editada antes de aplicar)' else '' end,
    auth.uid()
  );
  update public.assistente_propostas
     set status = 'aplicada',
         versao_aplicada = v_versao,
         editada = v_editada,
         decidida_em = now(),
         decidida_por = auth.uid()
   where id = v_p.id;

  return jsonb_build_object('ok', true, 'versao', v_versao);
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='aplicar_proposta_assistente'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.app_url()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'app_url' LIMIT 1
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='app_url'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.apply_lead_score(p_org uuid, p_contact uuid, p_event text, p_channel text DEFAULT NULL::text, p_reason text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_points integer;
BEGIN
  IF p_contact IS NULL THEN RETURN 0; END IF;

  v_points := public.pick_lead_scoring_rule(p_org, p_event, p_channel);
  IF v_points IS NULL OR v_points = 0 THEN RETURN 0; END IF;

  INSERT INTO public.lead_score_history (org_id, contact_id, points, reason, channel)
  VALUES (p_org, p_contact, v_points, COALESCE(p_reason, p_event), p_channel);

  UPDATE public.contacts
  SET lead_score = COALESCE(lead_score, 0) + v_points, updated_at = now()
  WHERE id = p_contact AND org_id = p_org;

  RETURN v_points;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='apply_lead_score'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.aprovar_pessoa(p_org uuid, p_user uuid, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_convite uuid;
BEGIN
  UPDATE public.profiles SET is_active = true, updated_at = now()
   WHERE id = p_user AND org_id = p_org;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não achei essa pessoa na sua empresa.' USING ERRCODE = 'P0001';
  END IF;
  SELECT c.id INTO v_convite FROM public.convites c
   WHERE c.org_id = p_org AND c.email = lower(btrim(p_email)) AND c.aceito_em IS NULL AND c.cancelado_em IS NULL;
  IF v_convite IS NULL OR NOT public.aceitar_convite(v_convite, p_user, p_email) THEN
    UPDATE public.profiles SET is_approved = true WHERE id = p_user;
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='aprovar_pessoa'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.assign_default_org()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _org_id UUID;
BEGIN
  IF NEW.org_id IS NOT NULL THEN RETURN NEW; END IF;
  LOCK TABLE public.organizations IN SHARE ROW EXCLUSIVE MODE;
  SELECT id INTO _org_id FROM public.organizations ORDER BY created_at LIMIT 1;
  IF _org_id IS NULL THEN
    INSERT INTO public.organizations DEFAULT VALUES RETURNING id INTO _org_id;
  END IF;
  UPDATE public.profiles SET org_id = _org_id WHERE id = NEW.id;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='assign_default_org'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.ativar_distribuicao(p_projeto uuid, p_ref text, p_canal text, p_versao integer, p_pedido uuid, p_vez integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
 SET row_security TO 'off'
 SET lock_timeout TO '2s'
AS $function$
declare tabela regclass;
begin
  if current_user <> 'postgres' or current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'distribuicao_exige_aplicador_read_committed';
  end if;
  if p_canal is distinct from 'via' then
    raise exception 'distribuicao_nao_confirmada';
  end if;
  perform pg_advisory_xact_lock(191206, 1);
  -- As travas evitam conferir como vazia uma tabela com escrita em andamento.
  if not exists (select from public.distribuicao) then
    lock table auth.users in share row exclusive mode nowait;
    lock table auth.identities in share mode nowait;
    foreach tabela in array public._flowcrm_tabelas() loop
      execute format('lock table %s in share mode nowait', tabela);
    end loop;
    create trigger recusar_conta_modelo before insert on auth.users
      for each row execute function public.tg_recusar_conta_modelo();
    lock table public.distribuicao in share mode nowait;
    insert into public.distribuicao (contrato, projeto, ref, canal, versao, pedido, vez)
      values (1, p_projeto, p_ref, p_canal, p_versao, p_pedido, p_vez);
  end if;
  if public.conferir_distribuicao(p_projeto,p_ref,p_canal,p_versao,p_pedido,p_vez) is not true then
    raise exception 'distribuicao_nao_confirmada';
  end if;
  return true;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ativar_distribuicao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.avisar_agendada_que_falhou()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_nome text;
  v_responsavel uuid;
BEGIN
  SELECT NULLIF(btrim(concat_ws(' ', k.first_name, k.last_name)), ''), k.owner_id INTO v_nome, v_responsavel
    FROM contacts k WHERE k.id = NEW.contact_id;
  PERFORM create_notification(NEW.org_id, COALESCE(NEW.created_by, v_responsavel), 'agendada_falhou', 'Mensagem agendada não saiu',
    concat_ws(' ', format('A mensagem agendada para %s não foi enviada.', COALESCE(v_nome, 'um contato')), NEW.error_msg),
    CASE WHEN NEW.conversation_id IS NULL THEN 'contact' ELSE 'conversation' END, COALESCE(NEW.conversation_id, NEW.contact_id));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'avisar_agendada_que_falhou falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='avisar_agendada_que_falhou'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.buscar_conhecimento(p_org uuid, p_consulta text, p_limite integer DEFAULT 6)
 RETURNS TABLE(source_type text, source_id uuid, title text, content text, rank real)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_texto TEXT := left(coalesce(p_consulta, ''), 300);
  v_and TSQUERY;
  v_or TSQUERY;
BEGIN
  IF auth.uid() IS NOT NULL AND p_org IS DISTINCT FROM public.current_org_id() THEN
    RAISE EXCEPTION 'Sem permissão para buscar nesta organização' USING ERRCODE = '42501';
  END IF;
  v_and := websearch_to_tsquery('portuguese', v_texto);
  SELECT to_tsquery('portuguese', string_agg(w, ' | '))
    INTO v_or
    FROM regexp_split_to_table(regexp_replace(v_texto, '[^[:alnum:][:space:]]', ' ', 'g'), '\s+') AS w
   WHERE length(w) > 2;
  IF v_or IS NULL THEN v_or := v_and; END IF;
  RETURN QUERY
  WITH fatos AS (
    SELECT 'fact'::TEXT, f.id, f.title, f.fact,
           (coalesce(ts_rank(f.fts, v_and), 0) * 3.0 + coalesce(ts_rank(f.fts, v_or), 0) * 1.5
            + word_similarity(v_texto, coalesce(f.title, '') || ' ' || coalesce(f.question, '') || ' ' || f.fact) * 1.5)::REAL
    FROM public.knowledge_facts f
    WHERE f.org_id = p_org AND f.status = 'confirmed' AND f.is_active
      AND f.valid_from <= now() AND (f.expires_at IS NULL OR f.expires_at > now())
      AND (f.fts @@ v_or OR word_similarity(v_texto, coalesce(f.title, '') || ' ' || coalesce(f.question, '') || ' ' || f.fact) > 0.3)
  ),
  chunks AS (
    SELECT 'chunk'::TEXT, c.id, d.title, c.content,
           (coalesce(ts_rank(c.fts, v_and), 0) * 2.0 + coalesce(ts_rank(c.fts, v_or), 0) + word_similarity(v_texto, c.content))::REAL
    FROM public.knowledge_chunks c
    JOIN public.knowledge_documents d ON d.id = c.document_id AND d.status = 'approved' AND d.is_active
    WHERE c.org_id = p_org AND (c.fts @@ v_or OR word_similarity(v_texto, c.content) > 0.3)
  ),
  faqs AS (
    SELECT 'faq'::TEXT, f.id, f.question, f.answer,
           (coalesce(ts_rank(f.fts, v_and), 0) * 2.5 + coalesce(ts_rank(f.fts, v_or), 0) * 1.2 + word_similarity(v_texto, f.question || ' ' || f.answer) * 1.2)::REAL
    FROM public.ai_knowledge_faqs f
    WHERE f.org_id = p_org AND (f.fts @@ v_or OR word_similarity(v_texto, f.question || ' ' || f.answer) > 0.3)
  ),
  objecoes AS (
    SELECT 'objection'::TEXT, o.id, o.objection, o.response,
           (coalesce(ts_rank(o.fts, v_and), 0) * 2.5 + coalesce(ts_rank(o.fts, v_or), 0) * 1.2 + word_similarity(v_texto, o.objection || ' ' || o.response) * 1.2)::REAL
    FROM public.ai_knowledge_objections o
    WHERE o.org_id = p_org AND (o.fts @@ v_or OR word_similarity(v_texto, o.objection || ' ' || o.response) > 0.3)
  )
  SELECT * FROM (
    SELECT * FROM fatos UNION ALL SELECT * FROM chunks UNION ALL SELECT * FROM faqs UNION ALL SELECT * FROM objecoes
  ) hits(source_type, source_id, title, content, rank)
  ORDER BY hits.rank DESC
  LIMIT least(greatest(coalesce(p_limite, 6), 1), 50);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='buscar_conhecimento'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.buscar_contatos(p_busca text DEFAULT NULL::text, p_status contact_status DEFAULT NULL::contact_status, p_responsavel uuid DEFAULT NULL::uuid, p_sem_responsavel boolean DEFAULT false, p_com_email boolean DEFAULT false)
 RETURNS SETOF contacts
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT c.*
    FROM public.contacts c
   CROSS JOIN public.palavras_da_busca(p_busca) AS pedido
    LEFT JOIN public.companies e ON e.id = c.company_id
   WHERE c.org_id = (SELECT public.current_org_id())
     AND c.merged_into_id IS NULL
     AND (p_status IS NULL OR c.status = p_status)
     AND (p_responsavel IS NULL OR c.owner_id = p_responsavel)
     AND (NOT COALESCE(p_sem_responsavel, false) OR c.owner_id IS NULL)
     AND (NOT COALESCE(p_com_email, false) OR c.email IS NOT NULL)
     AND (pedido.palavras = '{}' OR
          translate(
            lower(concat_ws(' ', c.first_name, c.last_name, c.email, c.phone, c.whatsapp_phone, e.name,
                            regexp_replace(COALESCE(c.phone, ''), '[^0-9]', '', 'g'),
                            regexp_replace(COALESCE(c.whatsapp_phone, ''), '[^0-9]', '', 'g'),
                            CASE WHEN pedido.tem_telefone THEN public.telefone_chave(c.phone) END,
                            CASE WHEN pedido.tem_telefone THEN public.telefone_chave(c.whatsapp_phone) END)),
            'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') LIKE ALL (pedido.palavras));
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='buscar_contatos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.buscar_conversas(p_busca text DEFAULT NULL::text, p_conta uuid DEFAULT NULL::uuid, p_sem_conta boolean DEFAULT false, p_canal text DEFAULT NULL::text, p_minhas boolean DEFAULT false)
 RETURNS SETOF conversations
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT v.*
    FROM public.conversations v
   CROSS JOIN public.palavras_da_busca(p_busca) AS pedido
    LEFT JOIN public.contacts c ON c.id = v.contact_id AND pedido.palavras <> '{}'
   WHERE v.org_id = (SELECT public.current_org_id())
     AND (p_conta IS NULL OR v.channel_account_id = p_conta)
     AND (NOT COALESCE(p_sem_conta, false) OR v.channel_account_id IS NULL)
     AND (p_canal IS NULL OR v.channel = p_canal)
     AND (NOT COALESCE(p_minhas, false) OR v.assigned_to = (SELECT auth.uid()))
     AND (pedido.palavras = '{}' OR
          translate(
            lower(concat_ws(' ', c.first_name, c.last_name, v.channel_contact_name, v.phone_number, v.last_message_preview,
                            CASE WHEN pedido.tem_telefone THEN public.telefone_chave(v.phone_number) END)),
            'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') LIKE ALL (pedido.palavras));
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='buscar_conversas'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.capture_nps_response()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pesquisa uuid;
BEGIN
  IF NEW.direction <> 'inbound' OR COALESCE(NEW.is_internal_note, false) OR NEW.content IS NULL THEN
    RETURN NEW;
  END IF;
  -- Depois de três dias a conversa já é outra.
  SELECT id INTO v_pesquisa FROM nps_responses
   WHERE conversation_id = NEW.conversation_id AND score IS NULL AND sent_at > now() - interval '3 days'
   ORDER BY sent_at DESC LIMIT 1;
  IF v_pesquisa IS NULL THEN RETURN NEW; END IF;

  UPDATE nps_responses r SET score = n.nota, comment = n.comentario, responded_at = now()
    FROM nota_da_pesquisa(NEW.content) n
   WHERE r.id = v_pesquisa;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'capture_nps_response falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='capture_nps_response'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.chamar_function(p_function text, p_timeout_ms integer DEFAULT 5000)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_base text := public.url_do_projeto();
BEGIN
  PERFORM public.exigir_instalacao();
  IF p_function = 'agendamentos' THEN PERFORM public.rodar_agendamentos(); RETURN NULL; END IF;
  IF v_base IS NULL THEN
    RAISE WARNING 'chamar_function(%): URL do projeto ainda não registrada (faça login no app uma vez)', p_function;
    RETURN NULL;
  END IF;
  RETURN net.http_post(
    url := v_base || '/functions/v1/' || p_function,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.internal_cron_secret()),
    body := '{}'::jsonb,
    timeout_milliseconds := p_timeout_ms
  );
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='chamar_function'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.channel_accounts_touch()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$ BEGIN NEW.updated_at := now(); RETURN NEW; END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='channel_accounts_touch'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.chaves_da_origem()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT ARRAY[
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid', 'referrer', 'landing_page',
    'ctwa_clid', 'anuncio_url', 'anuncio_id', 'anuncio_campanha_id', 'anuncio_conjunto_id', 'anuncio_formulario_id', 'anuncio_plataforma'
  ];
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='chaves_da_origem'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.check_email_domain()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _restrict boolean;
  _domains text;
  _email_domain text := lower(split_part(NEW.email, '@', 2));
  _allowed_domain text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles) THEN RETURN NEW; END IF;
  SELECT (value = 'true') INTO _restrict FROM public.project_config WHERE key = 'restrict_signup_by_domain';
  IF NOT COALESCE(_restrict, false) THEN RETURN NEW; END IF;
  IF EXISTS (
    SELECT 1 FROM public.convites c
     WHERE c.email = lower(NEW.email) AND c.aceito_em IS NULL AND c.cancelado_em IS NULL AND c.expira_em > now()
  ) THEN RETURN NEW; END IF;
  SELECT value INTO _domains FROM public.project_config WHERE key = 'allowed_email_domains';
  FOR _allowed_domain IN SELECT lower(trim(unnest(string_to_array(_domains, ','))))
  LOOP
    IF _allowed_domain <> '' AND (_email_domain = _allowed_domain OR _email_domain LIKE '%.' || _allowed_domain) THEN
      RETURN NEW;
    END IF;
  END LOOP;
  RAISE EXCEPTION 'Domínio de email não permitido: %', _email_domain;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='check_email_domain'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.cliente_fica_com_quem_atende()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_quem uuid := (to_jsonb(NEW) ->> TG_ARGV[0])::uuid;
  v_antes text := current_setting('app.carteira_sem_avisos', true);
BEGIN
  IF v_quem IS NULL OR NEW.contact_id IS NULL OR COALESCE(NEW.is_demo, false) THEN
    RETURN NEW;
  END IF;
  -- O aviso da conversa ou do negócio já chega: o do cliente seria o segundo.
  PERFORM set_config('app.carteira_sem_avisos', '1', true);
  UPDATE public.contacts SET owner_id = v_quem, updated_at = now()
   WHERE id = NEW.contact_id AND owner_id IS NULL;
  PERFORM set_config('app.carteira_sem_avisos', COALESCE(v_antes, ''), true);
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='cliente_fica_com_quem_atende'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.com_quem_esta(p_email text, p_whatsapp text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(p.full_name, '')
    FROM public.contacts c LEFT JOIN public.profiles p ON p.id = c.owner_id
   WHERE c.org_id = public.current_org_id() AND c.merged_into_id IS NULL
     AND ((NULLIF(btrim(p_email), '') IS NOT NULL AND lower(c.email) = lower(btrim(p_email)))
          OR (NULLIF(btrim(p_whatsapp), '') IS NOT NULL AND c.whatsapp_phone = btrim(p_whatsapp)))
   LIMIT 1;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='com_quem_esta'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conexao_caiu(p_conta uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.channel_accounts a WHERE a.id = p_conta AND a.provider_status = 'desconectada');
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conexao_caiu'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conferir_distribuicao(p_projeto uuid, p_ref text, p_canal text, p_versao integer, p_pedido uuid, p_vez integer)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
begin
  if current_user <> 'postgres' or p_canal is distinct from 'via'
     or (select count(*) from public.distribuicao) <> 1
     or not exists (select from public.distribuicao d
                     where d.id and d.contrato = 1 and d.projeto = p_projeto and d.ref = p_ref
                       and d.canal = p_canal and d.versao = p_versao
                       and d.pedido = p_pedido and d.vez = p_vez) then
    return false;
  end if;

  if exists(select from pg_proc p, unnest(array['anon','authenticated','service_role']) r(papel)
       where p.pronamespace='public'::regnamespace and starts_with(p.proname,'_flowcrm_')
          and (p.proowner<>'postgres'::regrole or has_function_privilege(r.papel,p.oid,'execute')))
     or not public._flowcrm_vazio() or not public._flowcrm_guardas_presentes()
     or has_function_privilege('anon','public.criar_dono(uuid,text)','execute')
     or has_function_privilege('authenticated','public.criar_dono(uuid,text)','execute')
     or cardinality(public._flowcrm_rotinas()) is distinct from 7
     or exists(select from unnest(public._flowcrm_rotinas()) r(oid)
          where position('exigir_instalacao()' in pg_get_functiondef(r.oid)) = 0)
  then return false; end if;

  if not exists (select from pg_catalog.pg_trigger t
                  where t.tgrelid = 'auth.users'::regclass and t.tgname = 'recusar_conta_modelo'
                    and t.tgfoid = 'public.tg_recusar_conta_modelo()'::regprocedure
                    and t.tgtype = 7 and t.tgenabled = 'O' and not t.tgisinternal
                    and t.tgqual is null and t.tgnargs = 0)
     or not exists (select from pg_catalog.pg_class c where c.oid = 'public.distribuicao'::regclass
                     and c.relowner = current_user::regrole and c.relrowsecurity)
     or exists (select from pg_catalog.pg_policy where polrelid = 'public.distribuicao'::regclass)
     or exists (select from pg_catalog.pg_trigger where tgrelid = 'public.distribuicao'::regclass and not tgisinternal)
     or exists (select from pg_catalog.pg_rewrite where ev_class = 'public.distribuicao'::regclass)
     or exists (select from (values ('anon'), ('authenticated'), ('service_role')) r(papel)
                 where has_table_privilege(r.papel, 'public.distribuicao',
                                           'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
                    or has_any_column_privilege(r.papel, 'public.distribuicao', 'SELECT,INSERT,UPDATE,REFERENCES'))
     or exists (select from pg_catalog.pg_attribute c, aclexplode(c.attacl) a
                 where c.attrelid = 'public.distribuicao'::regclass and a.grantee <> current_user::regrole) then
    return false;
  end if;

  -- Além do dono, aceitar somente o par gerenciado do Cloud, se vier dos
  -- defaults do próprio schema, sem delegação nem vínculo com a aplicação.
  if not (select count(*) = 0 or (
            count(*) = 2 and count(distinct a.grantee) = 1
            and count(distinct a.privilege_type) = 2
            and bool_and(a.grantee <> 0 and a.grantor = c.relowner and not a.is_grantable
              and a.privilege_type in ('SELECT','INSERT')
              and not exists (select from (values ('anon'), ('authenticated'), ('service_role')) r(papel)
                               where pg_has_role(r.papel, a.grantee, 'MEMBER'))
              and exists (select from pg_catalog.pg_default_acl d, aclexplode(d.defaclacl) b
                           where d.defaclrole = c.relowner and d.defaclnamespace = c.relnamespace
                             and d.defaclobjtype = 'r' and b.grantor = c.relowner and b.grantee = a.grantee
                             and b.privilege_type = a.privilege_type and not b.is_grantable)))
          from pg_catalog.pg_class c, aclexplode(c.relacl) a
         where c.oid = 'public.distribuicao'::regclass and a.grantee <> c.relowner) then
    return false;
  end if;

  -- Nem o serviço pode ativar ou conferir. Detectar também grants inesperados
  -- restaurados no remix e uma função de gatilho substituída por outra vazia.
  return not exists (
    select from (values
      ('tg_recusar_conta_modelo()', true, false),
      ('exigir_instalacao()', false, false),
      ('modo_distribuicao(text,text)', true, true),
      ('ativar_distribuicao(uuid,text,text,integer,uuid,integer)', false, false),
      ('conferir_distribuicao(uuid,text,text,integer,uuid,integer)', false, false)
    ) e(nome, definidor, leitura)
    left join pg_catalog.pg_proc p on p.oid = to_regprocedure('public.' || e.nome)
    where p.oid is null or p.proowner <> current_user::regrole or p.prosecdef <> e.definidor
       or p.proconfig[1] is distinct from 'search_path=""' or p.proconfig[2] is distinct from 'row_security=off'
       or (p.proname = 'tg_recusar_conta_modelo' and md5(replace(p.prosrc, E'\r\n', E'\n')) <> 'db3122e266a7d6b9e84b7b3dffaedb00')
       or exists (select from (values ('anon'), ('authenticated'), ('service_role')) r(papel)
                   where has_function_privilege(r.papel, p.oid, 'EXECUTE') <> e.leitura)
       or exists (select from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
                   where a.grantee <> p.proowner and (a.is_grantable or not e.leitura
                      or a.grantee not in ('anon'::regrole,'authenticated'::regrole,'service_role'::regrole)))
  );
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conferir_distribuicao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conferir_dominio_do_cadastro()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_dominio text := lower(btrim(split_part(COALESCE(NEW.email, ''), '@', 2)));
BEGIN
  IF NEW.is_approved
     AND EXISTS (SELECT 1 FROM project_config WHERE key = 'restrict_signup_by_domain' AND value = 'true')
     AND EXISTS (SELECT 1 FROM profiles)
     AND NOT EXISTS (
       SELECT 1
       FROM project_config c, regexp_split_to_table(c.value, ',') AS d
       WHERE c.key = 'allowed_email_domains'
         AND btrim(d) <> ''
         AND (v_dominio = lower(btrim(d)) OR right(v_dominio, length(btrim(d)) + 1) = '.' || lower(btrim(d)))
     )
  THEN
    NEW.is_approved := false;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conferir_dominio_do_cadastro'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conferir_troca_de_responsavel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_coluna constant text := TG_ARGV[0];
  v_novo   uuid := (to_jsonb(NEW) ->> v_coluna)::uuid;
  v_antes  uuid := (to_jsonb(OLD) ->> v_coluna)::uuid;
BEGIN
  -- pg_trigger_depth() > 1: o próprio banco levando os negócios com o cliente.
  IF auth.uid() IS NULL OR v_novo IS NOT DISTINCT FROM v_antes OR pg_trigger_depth() > 1 THEN
    RETURN NEW;
  END IF;
  IF v_novo IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles p
     WHERE p.id = v_novo AND p.org_id = NEW.org_id AND p.is_active AND p.is_approved
  ) THEN
    RAISE EXCEPTION 'Escolha uma pessoa ativa da equipe.' USING ERRCODE = 'P0001';
  END IF;
  IF v_antes IS NULL OR public.ve_a_empresa_toda() OR v_antes = ANY (public.equipe_que_vejo()) THEN
    RETURN NEW;
  END IF;
  -- O cliente é meu, mas a conversa estava com um colega: posso retomá-la.
  IF TG_TABLE_NAME = 'conversations' AND EXISTS (
    SELECT 1 FROM public.contacts c
     WHERE c.id = (to_jsonb(NEW) ->> 'contact_id')::uuid AND c.owner_id = ANY (public.equipe_que_vejo())
  ) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Só quem é responsável, o gerente ou um administrador passa isso para outra pessoa.' USING ERRCODE = '42501';
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conferir_troca_de_responsavel'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conferir_vinculos_da_carteira()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_novo  jsonb := to_jsonb(NEW);
  v_antes jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
BEGIN
  IF auth.uid() IS NULL OR public.ve_a_empresa_toda() THEN
    RETURN NEW;
  END IF;
  IF v_novo ->> 'contact_id' IS NOT NULL
     AND v_novo ->> 'contact_id' IS DISTINCT FROM v_antes ->> 'contact_id'
     AND NOT EXISTS (SELECT 1 FROM public.contacts WHERE id = (v_novo ->> 'contact_id')::uuid) THEN
    RAISE EXCEPTION 'Esse contato está com outra pessoa da equipe.' USING ERRCODE = '42501';
  END IF;
  IF v_novo ->> 'deal_id' IS NOT NULL
     AND v_novo ->> 'deal_id' IS DISTINCT FROM v_antes ->> 'deal_id'
     AND NOT EXISTS (SELECT 1 FROM public.deals WHERE id = (v_novo ->> 'deal_id')::uuid) THEN
    RAISE EXCEPTION 'Esse negócio está com outra pessoa da equipe.' USING ERRCODE = '42501';
  END IF;
  IF v_novo ->> 'conversation_id' IS NOT NULL
     AND v_novo ->> 'conversation_id' IS DISTINCT FROM v_antes ->> 'conversation_id'
     AND NOT EXISTS (SELECT 1 FROM public.conversations WHERE id = (v_novo ->> 'conversation_id')::uuid) THEN
    RAISE EXCEPTION 'Essa conversa está com outra pessoa da equipe.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conferir_vinculos_da_carteira'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.confirmar_campo_memoria(p_contact uuid, p_campo text, p_valor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_novo JSONB; v_valor TEXT := nullif(trim(coalesce(p_valor, '')), '');
BEGIN
  IF p_campo NOT IN ('company', 'role', 'primary_pain', 'desired_outcome', 'urgency', 'budget', 'decision_timeline', 'offering_interest', 'next_best_action') THEN
    RAISE EXCEPTION 'Campo inválido' USING ERRCODE = '22023';
  END IF;
  v_novo := CASE WHEN v_valor IS NULL THEN jsonb_build_object('value', NULL, 'status', 'unknown')
    ELSE jsonb_build_object('value', left(v_valor, 200), 'status', 'confirmed', 'source', 'equipe', 'updated_at', now()) END;
  UPDATE public.contacts
     SET client_memory = jsonb_set(jsonb_set(coalesce(client_memory, '{}'::jsonb), '{lead_state}', coalesce(client_memory->'lead_state', '{}'::jsonb), true), ARRAY['lead_state', p_campo], v_novo, true),
         updated_at = now()
   WHERE id = p_contact RETURNING client_memory INTO v_novo;
  IF v_novo IS NULL THEN RAISE EXCEPTION 'Contato não encontrado' USING ERRCODE = 'P0002'; END IF;
  RETURN v_novo;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='confirmar_campo_memoria'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.consumir_cota_api(p_key uuid, p_limite integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_janela TIMESTAMPTZ := date_trunc('minute', now()); v_total INTEGER;
BEGIN
  INSERT INTO api_rate_limits (key_id, window_start, count) VALUES (p_key, v_janela, 1)
  ON CONFLICT (key_id, window_start) DO UPDATE SET count = api_rate_limits.count + 1 RETURNING count INTO v_total;
  DELETE FROM api_rate_limits WHERE key_id = p_key AND window_start < v_janela - interval '10 minutes';
  RETURN v_total <= p_limite;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='consumir_cota_api'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.consumir_cota_assistente(p_limite integer DEFAULT 60)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_janela TIMESTAMPTZ := date_trunc('hour', now());
  v_usos INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RETURN false; END IF;
  INSERT INTO assistente_uso (user_id, janela, usos) VALUES (auth.uid(), v_janela, 1)
  ON CONFLICT (user_id, janela) DO UPDATE SET usos = assistente_uso.usos + 1
  RETURNING usos INTO v_usos;
  DELETE FROM assistente_uso WHERE user_id = auth.uid() AND janela < now() - interval '2 days';
  RETURN v_usos <= least(greatest(coalesce(p_limite, 60), 1), 200);
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='consumir_cota_assistente'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conta_canal_config_mesma_org()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _org uuid;
BEGIN
  IF NEW.evolution_config_id IS NOT NULL THEN
    SELECT org_id INTO _org FROM public.evolution_configs WHERE id = NEW.evolution_config_id;
    IF _org IS NULL OR _org <> NEW.org_id THEN RAISE EXCEPTION 'A instância Evolution não pertence a esta organização' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  IF NEW.meta_config_id IS NOT NULL THEN
    SELECT org_id INTO _org FROM public.meta_configs WHERE id = NEW.meta_config_id;
    IF _org IS NULL OR _org <> NEW.org_id THEN RAISE EXCEPTION 'O número da Meta não pertence a esta organização' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conta_canal_config_mesma_org'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.contar_contatos(p_responsavel uuid DEFAULT NULL::uuid, p_sem_responsavel boolean DEFAULT false)
 RETURNS TABLE(status contact_status, total bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT c.status, count(*)
    FROM public.contacts c
   WHERE c.org_id = (SELECT public.current_org_id())
     AND c.merged_into_id IS NULL
     AND (p_responsavel IS NULL OR c.owner_id = p_responsavel)
     AND (NOT COALESCE(p_sem_responsavel, false) OR c.owner_id IS NULL)
   GROUP BY c.status;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='contar_contatos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.contar_conversas()
 RETURNS TABLE(conta uuid, canal text, total bigint, abertas bigint, minhas bigint, esperando_por_mim bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT v.channel_account_id, v.channel, count(*),
         count(*) FILTER (WHERE v.status <> 'closed'),
         count(*) FILTER (WHERE v.assigned_to = (SELECT auth.uid())),
         count(*) FILTER (WHERE v.assigned_to = (SELECT auth.uid())
                            AND v.status = 'human_takeover' AND v.aguardando_desde IS NOT NULL)
    FROM public.conversations v
   WHERE v.org_id = (SELECT public.current_org_id())
   GROUP BY v.channel_account_id, v.channel;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='contar_conversas'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.contar_grupos()
 RETURNS TABLE(grupo uuid, total bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT g.id, count(c.id)
    FROM public.contact_groups g
    LEFT JOIN public.contacts c
      ON c.org_id = g.org_id
     AND c.merged_into_id IS NULL
     AND (jsonb_typeof(g.criteria -> 'status') IS DISTINCT FROM 'array'
          OR g.criteria -> 'status' = '[]'::jsonb
          OR g.criteria -> 'status' ? c.status::text)
     AND (jsonb_typeof(g.criteria -> 'tagIds') IS DISTINCT FROM 'array'
          OR NOT EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(g.criteria -> 'tagIds') AS t(id)
             WHERE NOT EXISTS (SELECT 1 FROM public.contact_tags ct WHERE ct.contact_id = c.id AND ct.tag_id::text = t.id)))
     AND (jsonb_typeof(g.criteria -> 'minScore') IS DISTINCT FROM 'number'
          OR c.lead_score >= (g.criteria ->> 'minScore')::numeric)
     AND (jsonb_typeof(g.criteria -> 'inactiveDays') IS DISTINCT FROM 'number'
          OR (g.criteria ->> 'inactiveDays')::numeric <= 0
          OR c.updated_at <= now() - make_interval(days => (g.criteria ->> 'inactiveDays')::numeric::integer))
   WHERE g.org_id = (SELECT public.current_org_id()) AND g.type = 'dynamic'
   GROUP BY g.id;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='contar_grupos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.contas_de_canal()
 RETURNS TABLE(id uuid, provider messaging_provider, channel text, label text, role text, ai_enabled boolean, ai_instruction text, ai_funnel_mode text, notifications_default boolean, is_active boolean, created_at timestamp with time zone, evolution_config_id uuid, meta_config_id uuid, zernio_account_id text, estado text, detalhe text, motivo text, caiu_em timestamp with time zone, conferida_em timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    ca.id, ca.provider, ca.channel, ca.label, ca.role, ca.ai_enabled, ca.ai_instruction, ca.ai_funnel_mode,
    ca.notifications_default, ca.is_active, ca.created_at, ca.evolution_config_id, ca.meta_config_id, ca.zernio_account_id,
    CASE
      WHEN NOT ca.is_active THEN 'desligada'
      -- Lendo o QR Code de novo: ainda não é queda, é pareamento.
      WHEN ca.provider = 'evolution' AND COALESCE(e.status, '') NOT IN ('connected', 'disconnected') THEN 'aguardando'
      WHEN ca.provider = 'evolution' AND e.status = 'disconnected' THEN 'desconectada'
      WHEN ca.provider = 'meta_official' AND NOT (COALESCE(m.webhook_verified, false) AND COALESCE(m.is_active, false)) THEN 'aguardando'
      WHEN ca.provider = 'zernio' AND COALESCE(z.status, '') NOT IN ('connected', 'active') THEN 'aguardando'
      WHEN ca.provider_status = 'desconectada' THEN 'desconectada'
      ELSE 'conectada'
    END AS estado,
    CASE ca.provider
      WHEN 'evolution' THEN COALESCE(NULLIF(e.phone_number, ''), e.instance_name)
      WHEN 'meta_official' THEN COALESCE(NULLIF(m.phone_number, ''), m.phone_number_id)
      ELSE COALESCE(ca.zernio_account_id, z.profile_id)
    END AS detalhe,
    ca.provider_status_detail, ca.provider_down_since, ca.provider_checked_at
  FROM public.channel_accounts ca
  LEFT JOIN public.evolution_configs e ON e.id = ca.evolution_config_id
  LEFT JOIN public.meta_configs m ON m.id = ca.meta_config_id
  LEFT JOIN public.zernio_configs z ON z.org_id = ca.org_id AND ca.provider = 'zernio'
  WHERE ca.org_id = public.current_org_id()
  ORDER BY ca.created_at DESC;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='contas_de_canal'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.contatos_com_o_telefone(p_telefones text[], p_org uuid DEFAULT NULL::uuid)
 RETURNS SETOF contacts
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT c.*
    FROM public.contacts c
   WHERE c.org_id = COALESCE(p_org, (SELECT public.current_org_id()))
     AND c.merged_into_id IS NULL
     AND (public.telefone_chave(c.whatsapp_phone) = ANY ((SELECT array_agg(public.telefone_chave(t)) FROM unnest(p_telefones) AS t)::text[])
          OR public.telefone_chave(c.phone) = ANY ((SELECT array_agg(public.telefone_chave(t)) FROM unnest(p_telefones) AS t)::text[]));
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='contatos_com_o_telefone'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.contatos_que_ja_existem(p_emails text[], p_telefones text[])
 RETURNS TABLE(tipo text, valor text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH base AS MATERIALIZED (
    SELECT lower(btrim(c.email)) AS email,
           public.telefone_chave(c.phone) AS telefone,
           public.telefone_chave(c.whatsapp_phone) AS whatsapp
      FROM public.contacts c
     WHERE c.org_id = (SELECT public.current_org_id()) AND c.merged_into_id IS NULL
  )
  SELECT DISTINCT 'email', v
    FROM unnest(p_emails) AS v
    JOIN base b ON b.email = lower(btrim(v))
   WHERE btrim(v) <> ''
  UNION
  SELECT DISTINCT 'telefone', v
    FROM unnest(p_telefones) AS v
    JOIN (SELECT telefone AS chave FROM base WHERE telefone IS NOT NULL
          UNION SELECT whatsapp FROM base WHERE whatsapp IS NOT NULL) b ON b.chave = public.telefone_chave(v);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='contatos_que_ja_existem'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.contatos_que_vejo()
 RETURNS SETOF uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER ROWS 2000
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org    uuid    := public.current_org_id();
  v_equipe uuid[]  := public.equipe_que_vejo();
  v_fila   boolean := public.ve_sem_responsavel();
BEGIN
  IF v_org IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT c.id FROM public.contacts c
     WHERE c.org_id = v_org AND c.owner_id = ANY (v_equipe)
    UNION
    SELECT c.id FROM public.contacts c
     WHERE v_fila AND c.org_id = v_org AND c.owner_id IS NULL
    UNION
    -- Trabalho em aberto com o cliente de outra pessoa: precisa ver o cliente.
    SELECT v.contact_id FROM public.conversations v
     WHERE v.org_id = v_org AND v.assigned_to = ANY (v_equipe) AND v.contact_id IS NOT NULL
    UNION
    SELECT d.contact_id FROM public.deals d
     WHERE d.org_id = v_org AND d.owner_id = ANY (v_equipe) AND d.status = 'open' AND d.contact_id IS NOT NULL
    UNION
    SELECT a.contact_id FROM public.activities a
     WHERE a.org_id = v_org AND a.user_id = ANY (v_equipe) AND a.type = 'task' AND a.completed_at IS NULL AND a.contact_id IS NOT NULL
    UNION
    SELECT r.contact_id FROM public.appointments r
     WHERE r.org_id = v_org AND r.owner_id = ANY (v_equipe) AND r.status IN ('scheduled', 'confirmed') AND r.contact_id IS NOT NULL;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='contatos_que_vejo'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conversa_com_o_responsavel()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dono uuid;
BEGIN
  IF NEW.contact_id IS NULL OR COALESCE(NEW.is_demo, false) OR NEW.import_id IS NOT NULL
     OR (NEW.assigned_to IS NOT NULL AND auth.uid() IS NOT NULL) THEN
    RETURN NEW;
  END IF;
  SELECT c.owner_id INTO v_dono
    FROM public.contacts c
    JOIN public.profiles p ON p.id = c.owner_id AND p.is_active AND p.is_approved
   WHERE c.id = NEW.contact_id;
  IF v_dono IS NOT NULL THEN
    NEW.assigned_to := v_dono;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conversa_com_o_responsavel'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conversa_conta_mesma_org()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _org uuid;
BEGIN
  IF NEW.channel_account_id IS NULL THEN RETURN NEW; END IF;
  SELECT org_id INTO _org FROM public.channel_accounts WHERE id = NEW.channel_account_id;
  IF _org IS NULL OR _org <> NEW.org_id THEN
    RAISE EXCEPTION 'A conta de canal não pertence a esta organização' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conversa_conta_mesma_org'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conversa_fica_com_quem_responde()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM set_config('flow.respondida_por_fora', 'sim', true);
  UPDATE public.conversations v SET status = 'human_takeover'
   WHERE v.id = NEW.conversation_id AND v.status = 'ai_active';
  PERFORM set_config('flow.respondida_por_fora', '', true);

  UPDATE public.conversations v SET assigned_to = NEW.sent_by
   WHERE v.id = NEW.conversation_id AND v.assigned_to IS NULL AND NOT COALESCE(v.is_demo, false)
     AND EXISTS (
       SELECT 1 FROM public.profiles p
        WHERE p.id = NEW.sent_by AND p.is_active AND p.is_approved
          AND COALESCE(p.crm_role::text, 'agente') = 'agente'
          AND (p.crm_role IS NOT NULL OR NOT public.has_role(p.id, 'admin'::public.app_role)));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- A mensagem já saiu: o registro dela nunca se perde por causa disto.
  RAISE WARNING 'conversa_fica_com_quem_responde falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conversa_fica_com_quem_responde'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conversas_para_a_pesquisa(p_limite integer DEFAULT 100)
 RETURNS TABLE(conversa uuid, empresa uuid, encerrada_em timestamp with time zone, alcancavel boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT c.id, c.org_id, c.resolved_at,
         c.provider = 'evolution' OR recebida.ultima > now() - interval '23 hours 30 minutes'
    FROM public.nps_configs g
    JOIN public.conversations c ON c.org_id = g.org_id AND c.status = 'closed' AND c.nps_em IS NULL
   CROSS JOIN LATERAL (
      SELECT max(m.sent_at) AS ultima FROM public.conversation_messages m
       WHERE m.conversation_id = c.id AND m.direction = 'inbound') recebida
   WHERE g.is_active AND NOT COALESCE(c.is_demo, false) AND c.import_id IS NULL
     AND c.channel = ANY (COALESCE(g.active_channels, ARRAY['whatsapp']))
     AND c.resolved_at >= GREATEST(g.ativada_em, now() - interval '72 hours')
     AND c.resolved_at <= now() - make_interval(mins => GREATEST(g.delay_minutes, 0))
     -- Quem nunca escreveu não foi atendido: não há o que avaliar.
     AND recebida.ultima IS NOT NULL
     AND NOT public.conexao_caiu(c.channel_account_id)
   ORDER BY c.resolved_at
   LIMIT p_limite;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conversas_para_a_pesquisa'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.conversas_que_vejo()
 RETURNS SETOF uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER ROWS 2000
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org    uuid    := public.current_org_id();
  v_equipe uuid[]  := public.equipe_que_vejo();
  v_fila   boolean := public.ve_sem_responsavel();
BEGIN
  IF v_org IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT v.id FROM public.conversations v
     WHERE v.org_id = v_org
       AND (v.assigned_to = ANY (v_equipe)
            OR v.contact_id IN (SELECT public.contatos_que_vejo())
            OR (v_fila AND v.assigned_to IS NULL AND v.contact_id IS NULL));
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='conversas_que_vejo'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.create_notification(p_org uuid, p_user uuid, p_event_type text, p_title text, p_body text, p_entity_type text, p_entity_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pref RECORD;
  v_tpl RECORD;
  v_vars JSONB;
  v_titulo TEXT := p_title;
  v_corpo TEXT := p_body;
  v_id UUID;
  v_tem_pref BOOLEAN := false;
BEGIN
  IF p_user IS NULL OR p_org IS NULL THEN
    RETURN;
  END IF;
  IF p_user = auth.uid() AND p_event_type IN (
    'novo_lead', 'lead_atribuido', 'negocio_atribuido', 'conversa_atribuida', 'deal_ganho', 'deal_perdido', 'tarefa_atribuida', 'reuniao_agendada'
  ) THEN
    RETURN;
  END IF;

  SELECT channel_in_app, channel_email, channel_whatsapp INTO v_pref
  FROM notification_preferences
  WHERE user_id = p_user AND org_id = p_org AND event_type = p_event_type;
  v_tem_pref := FOUND;

  -- Sem preferência: só no app (o mesmo padrão de sempre).
  IF v_tem_pref AND v_pref.channel_in_app = false AND NOT COALESCE(v_pref.channel_email, false) AND NOT COALESCE(v_pref.channel_whatsapp, false) THEN
    RETURN;
  END IF;

  SELECT t.title_template, t.body_template INTO v_tpl
  FROM notification_templates t WHERE t.org_id = p_org AND t.event_type = p_event_type;
  IF FOUND THEN
    v_vars := jsonb_build_object(
      'title', COALESCE(p_title, ''),
      'body', COALESCE(p_body, ''),
      'user.first_name', COALESCE((SELECT split_part(full_name, ' ', 1) FROM profiles WHERE id = p_user), '')
    );
    v_titulo := NULLIF(renderizar_modelo(v_tpl.title_template, v_vars), '');
    v_corpo := NULLIF(renderizar_modelo(v_tpl.body_template, v_vars), '');
  END IF;

  IF NOT v_tem_pref OR v_pref.channel_in_app THEN
    INSERT INTO notifications (org_id, user_id, type, title, body, entity_type, entity_id)
    VALUES (p_org, p_user, p_event_type, COALESCE(v_titulo, p_title), v_corpo, p_entity_type, p_entity_id)
    RETURNING id INTO v_id;
  ELSE
    -- Preferência só de canal externo: a notificação existe (é a base da entrega) mas nasce lida.
    INSERT INTO notifications (org_id, user_id, type, title, body, entity_type, entity_id, is_read)
    VALUES (p_org, p_user, p_event_type, COALESCE(v_titulo, p_title), v_corpo, p_entity_type, p_entity_id, true)
    RETURNING id INTO v_id;
  END IF;

  IF v_tem_pref AND v_pref.channel_email THEN
    INSERT INTO notification_deliveries (org_id, notification_id, user_id, channel) VALUES (p_org, v_id, p_user, 'email');
  END IF;
  IF v_tem_pref AND v_pref.channel_whatsapp THEN
    INSERT INTO notification_deliveries (org_id, notification_id, user_id, channel) VALUES (p_org, v_id, p_user, 'whatsapp');
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='create_notification'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.create_secret(new_secret text, new_name text, new_description text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  sid uuid;
BEGIN
  PERFORM public.exigir_instalacao();
  SELECT id INTO sid FROM vault.secrets WHERE name = new_name;
  IF sid IS NOT NULL THEN
    PERFORM vault.update_secret(sid, new_secret, new_name, new_description);
    RETURN sid;
  END IF;
  RETURN vault.create_secret(new_secret, new_name, new_description);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='create_secret'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.criar_campanha(p_nome text, p_mensagem text, p_canal text, p_provedor text, p_tag uuid DEFAULT NULL::uuid, p_quando timestamp with time zone DEFAULT NULL::timestamp with time zone, p_modelo text DEFAULT NULL::text, p_idioma text DEFAULT NULL::text, p_variaveis jsonb DEFAULT '[]'::jsonb, p_conta uuid DEFAULT NULL::uuid)
 RETURNS TABLE(campanha uuid, total integer)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_org uuid := current_org_id();
BEGIN
  INSERT INTO campaigns (org_id, name, message_template, audience_type, source_tag_id, scheduled_at, status, channel, provider,
                         template_name, template_language, variables, channel_account_id, created_by)
  VALUES (v_org, btrim(p_nome), p_mensagem, CASE WHEN p_tag IS NULL THEN 'all' ELSE 'tag' END, p_tag, p_quando,
          CASE WHEN p_quando IS NULL THEN 'draft' ELSE 'scheduled' END, p_canal, p_provedor,
          p_modelo, p_idioma, COALESCE(p_variaveis, '[]'::jsonb), p_conta, auth.uid())
  RETURNING id INTO campanha;
  -- phone_number é obrigatório: nos canais sem telefone vai o identificador da pessoa.
  INSERT INTO campaign_recipients (org_id, campaign_id, contact_id, phone_number, channel_contact_id)
  SELECT v_org, campanha, p.contato, p.destino, CASE WHEN p_canal <> 'whatsapp' THEN p.destino END
    FROM publico_da_campanha(p_canal, p_tag) p;
  GET DIAGNOSTICS total = ROW_COUNT;
  IF total = 0 THEN
    RAISE EXCEPTION 'Nenhum contato deste público pode receber mensagem neste canal.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE campaigns SET total_recipients = total WHERE id = campanha;
  RETURN NEXT;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='criar_campanha'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.criar_chave_api(p_name text, p_scopes text[], p_rate_limit integer DEFAULT 120)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_org UUID;
  v_chave TEXT;
  v_id UUID;
  v_escopo TEXT;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Apenas administradores' USING ERRCODE = '42501';
  END IF;
  SELECT org_id INTO v_org FROM profiles WHERE id = auth.uid();
  IF v_org IS NULL THEN RAISE EXCEPTION 'Organização não encontrada'; END IF;
  IF coalesce(trim(p_name), '') = '' THEN RAISE EXCEPTION 'Dê um nome para a chave (ex.: a ferramenta que vai usar)'; END IF;
  IF p_scopes IS NULL OR array_length(p_scopes, 1) IS NULL THEN RAISE EXCEPTION 'Escolha ao menos um escopo'; END IF;
  FOREACH v_escopo IN ARRAY p_scopes LOOP
    IF v_escopo NOT IN ('contacts:read','contacts:write','deals:read','deals:write','conversations:read','conversations:write',
                        'pipelines:read','activities:write','products:read','products:write','knowledge:read') THEN
      RAISE EXCEPTION 'Escopo desconhecido: %', v_escopo;
    END IF;
  END LOOP;

  v_chave := 'fcrm_live_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO api_keys (org_id, name, key_prefix, key_hash, scopes, rate_limit_per_minute, created_by)
  VALUES (v_org, trim(p_name), left(v_chave, 18), encode(digest(v_chave, 'sha256'), 'hex'), p_scopes,
          GREATEST(10, LEAST(coalesce(p_rate_limit, 120), 3000)), auth.uid())
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'key', v_chave);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='criar_chave_api'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.criar_chave_webhook(p_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_org uuid;
  v_chave text;
  v_id uuid;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Apenas administradores' USING ERRCODE = '42501';
  END IF;
  SELECT org_id INTO v_org FROM profiles WHERE id = auth.uid();
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Organização não encontrada';
  END IF;
  IF coalesce(trim(p_name), '') = '' THEN
    RAISE EXCEPTION 'Dê um nome para a chave (ex.: a solução que vai usar)';
  END IF;
  v_chave := 'fcrm_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  INSERT INTO webhook_inbound_keys (org_id, name, key_prefix, key_hash, created_by)
  VALUES (v_org, trim(p_name), left(v_chave, 13), encode(digest(v_chave, 'sha256'), 'hex'), auth.uid())
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'key', v_chave);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='criar_chave_webhook'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.criar_convite(p_org uuid, p_por uuid, p_email text, p_papel app_role, p_crm_role crm_role, p_gerente uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_email text := lower(btrim(p_email));
  v_perfil record;
  v_id uuid;
BEGIN
  SELECT p.is_active, p.is_approved INTO v_perfil
    FROM public.profiles p WHERE p.org_id = p_org AND lower(p.email) = v_email LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '%', CASE
      WHEN NOT v_perfil.is_active THEN 'Essa pessoa já tem uma conta, que está desativada. Reative na lista da equipe.'
      WHEN NOT v_perfil.is_approved THEN 'Essa pessoa já criou a conta e espera a sua aprovação. Aprove na lista da equipe.'
      ELSE 'Essa pessoa já está na equipe.' END USING ERRCODE = 'P0001';
  END IF;
  IF p_gerente IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_gerente AND p.org_id = p_org AND p.is_active AND p.is_approved
  ) THEN
    RAISE EXCEPTION 'Escolha um gerente ativo da equipe.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.convites SET cancelado_em = now()
   WHERE org_id = p_org AND email = v_email AND aceito_em IS NULL AND cancelado_em IS NULL;
  INSERT INTO public.convites (org_id, email, papel, crm_role, manager_id, convidado_por)
  VALUES (p_org, v_email, p_papel, p_crm_role, p_gerente, p_por)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='criar_convite'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.criar_dono(p_user uuid, p_nome text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
begin
  perform public.exigir_instalacao();
  if not exists (select from public.user_roles where role = 'admin') then
    -- Uma conta por vez: duas pessoas não passam juntas pela mesma vaga. Quem esperou confere de novo.
    lock table public.profiles in share row exclusive mode;
    if p_user = (select c.id from public._flowcrm_contas() c order by c.desde, c.id limit 1)
       and not exists (select from public.user_roles where role = 'admin')
       and not exists (select from public.profiles where is_approved and id <> p_user)
       and not public._flowcrm_com_dados()
    then
      insert into public.profiles (id, email, full_name, avatar_url, status, is_active, is_approved)
        select u.id, u.email, coalesce(nullif(btrim(p_nome),''),'Usuário'), u.raw_user_meta_data->>'avatar_url', 'offline', true, true
          from auth.users u where u.id = p_user
      on conflict (id) do update set is_active = true, is_approved = true;
      delete from public.user_roles where user_id = p_user and role <> 'admin';
      insert into public.user_roles (user_id, role) values (p_user, 'admin') on conflict (user_id, role) do nothing;
    end if;
  end if;
  -- Quem confirma o e-mail fica com duas abas abertas, e as duas chamam juntas: a segunda acha a vaga ocupada por
  -- ela mesma. Se ouvisse "não", ganharia também o papel de membro e perderia as telas de administrador.
  return exists (select from public.user_roles r join public.profiles p on p.id = r.user_id
                  where r.user_id = p_user and r.role = 'admin' and p.is_active and p.is_approved);
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='criar_dono'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.criar_proposta_assistente(_org uuid, _pedido text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  -- Propostas por empresa por dia (dia de Brasília). Mudar exige migration.
  v_limite constant int := 10;
  -- Tentativas por dia, contando as que falharam: cada uma é uma chamada paga
  -- à IA, e falha que se repete não pode virar gasto sem teto.
  v_teto_de_tentativas constant int := 20;
  -- O otimizador devolve o prompt inteiro: acima disto (uns 6 mil tokens), a
  -- resposta não cabe no prazo da function e sairia sempre cortada e paga.
  v_maior_prompt constant int := 20000;
  v_pedido text := btrim(coalesce(_pedido, ''), E' \t\r\n');
  v_inicio_do_dia timestamptz :=
    date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_cfg record;
  v_em_andamento uuid;
  v_usadas int;
  v_tentativas int;
  v_nova uuid;
begin
  if auth.uid() is null then
    raise exception 'criar_proposta_assistente: precisa de login.' using errcode = '42501';
  end if;
  if char_length(v_pedido) < 1 or char_length(v_pedido) > 4000 then
    raise exception 'criar_proposta_assistente: _pedido precisa ter de 1 a 4000 caracteres.' using errcode = '22023';
  end if;
  if not public.admin_ativo_da_org(_org) then
    return jsonb_build_object('ok', false, 'motivo', 'sem_permissao');
  end if;

  -- Uma criação por vez por empresa até o fim da transação: dois pedidos
  -- juntos nunca passam do limite nem geram duas propostas ao mesmo tempo.
  perform pg_advisory_xact_lock(hashtext('criar_proposta_assistente'), hashtext(_org::text));

  -- Geração que não terminou em 3 minutos não volta mais: o otimizador desiste
  -- antes disso, então a function caiu.
  update public.assistente_propostas
     set status = 'falhou', erro = 'A geração não terminou a tempo.'
   where org_id = _org
     and status = 'gerando'
     and criada_em < now() - interval '3 minutes';

  select id
    into v_em_andamento
    from public.assistente_propostas
   where org_id = _org
     and status = 'gerando'
   order by criada_em desc
   limit 1;
  if v_em_andamento is not null then
    return jsonb_build_object('ok', false, 'motivo', 'em_andamento', 'id', v_em_andamento);
  end if;

  select prompt_version, system_prompt
    into v_cfg
    from public.ai_messaging_config
   where org_id = _org;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'sem_config');
  end if;
  if v_cfg.system_prompt is null or char_length(btrim(v_cfg.system_prompt, E' \t\r\n')) = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sem_prompt');
  end if;
  if char_length(v_cfg.system_prompt) > v_maior_prompt then
    return jsonb_build_object('ok', false, 'motivo', 'prompt_grande');
  end if;

  -- No limite, falhou não conta: o erro não foi de quem pediu. No teto de
  -- tentativas, conta.
  select count(*) filter (where status in ('pendente', 'aplicada', 'descartada'))::int,
         count(*)::int
    into v_usadas, v_tentativas
    from public.assistente_propostas
   where org_id = _org
     and criada_em >= v_inicio_do_dia;
  if v_usadas >= v_limite or v_tentativas >= v_teto_de_tentativas then
    return jsonb_build_object('ok', false, 'motivo', 'limite', 'limite', v_limite);
  end if;

  insert into public.assistente_propostas (org_id, autor_id, pedido, versao_base, prompt_base)
  values (_org, auth.uid(), v_pedido, coalesce(v_cfg.prompt_version, 0), v_cfg.system_prompt)
  returning id into v_nova;

  return jsonb_build_object(
    'ok', true,
    'id', v_nova,
    'versao_base', coalesce(v_cfg.prompt_version, 0),
    'prompt_base', v_cfg.system_prompt
  );
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='criar_proposta_assistente'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.current_org_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT org_id FROM public.profiles
  WHERE id = auth.uid() AND is_approved AND is_active;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='current_org_id'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.definir_conta_de_notificacoes(p_conta uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_org uuid := public.current_org_id();
BEGIN
  IF v_org IS NULL OR NOT public.org_admin(v_org) THEN
    RAISE EXCEPTION 'Só o administrador escolhe o número que envia os avisos.';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('conta_de_notificacoes:' || v_org::text));
  IF p_conta IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.channel_accounts
    WHERE id = p_conta AND org_id = v_org AND is_active AND channel = 'whatsapp'
  ) THEN
    RAISE EXCEPTION 'Conta de WhatsApp não encontrada nesta organização.';
  END IF;
  UPDATE public.channel_accounts SET notifications_default = false
  WHERE org_id = v_org AND notifications_default;
  IF p_conta IS NOT NULL THEN
    UPDATE public.channel_accounts SET notifications_default = true WHERE id = p_conta;
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='definir_conta_de_notificacoes'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.definir_papel(p_org uuid, p_user uuid, p_papel app_role, p_crm_role crm_role)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('equipe:' || p_org::text, 0));
  UPDATE public.profiles SET crm_role = p_crm_role, updated_at = now() WHERE id = p_user AND org_id = p_org;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não achei essa pessoa na sua empresa.' USING ERRCODE = 'P0001';
  END IF;
  DELETE FROM public.user_roles WHERE user_id = p_user AND role <> p_papel;
  INSERT INTO public.user_roles (user_id, role) VALUES (p_user, p_papel) ON CONFLICT (user_id, role) DO NOTHING;
  IF p_crm_role IS DISTINCT FROM 'gerente' THEN
    UPDATE public.profiles SET manager_id = NULL, updated_at = now() WHERE org_id = p_org AND manager_id = p_user;
  END IF;
  IF p_papel <> 'admin' THEN
    UPDATE public.convites SET cancelado_em = now()
     WHERE org_id = p_org AND convidado_por = p_user AND aceito_em IS NULL AND cancelado_em IS NULL;
    PERFORM public.exigir_um_administrador(p_org);
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='definir_papel'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.definir_responsavel_do_contato()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.owner_id IS NOT NULL OR COALESCE(NEW.is_demo, false) OR NEW.import_id IS NOT NULL
     OR NEW.source = 'sincronizacao' OR public.escrita_da_sincronizacao() THEN
    RETURN NEW;
  END IF;
  IF auth.uid() IS NOT NULL THEN
    IF public.sou_vendedor() THEN
      NEW.owner_id := auth.uid();
    END IF;
  ELSIF EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = NEW.org_id AND o.distribuicao_leads = 'rodizio') THEN
    NEW.owner_id := public.proximo_do_rodizio(
      NEW.org_id,
      COALESCE(NEW.custom_fields ->> 'channel', CASE WHEN NEW.source = 'whatsapp' THEN 'whatsapp' END));
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='definir_responsavel_do_contato'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.definir_responsavel_do_negocio()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.owner_id IS NOT NULL OR COALESCE(NEW.is_demo, false) OR NEW.import_id IS NOT NULL
     OR public.escrita_da_sincronizacao() THEN
    RETURN NEW;
  END IF;
  IF NEW.contact_id IS NOT NULL THEN
    SELECT c.owner_id INTO NEW.owner_id
      FROM public.contacts c
      JOIN public.profiles p ON p.id = c.owner_id AND p.is_active
     WHERE c.id = NEW.contact_id;
  END IF;
  IF NEW.owner_id IS NULL AND auth.uid() IS NOT NULL AND public.sou_vendedor() THEN
    NEW.owner_id := auth.uid();
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='definir_responsavel_do_negocio'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.descartar_proposta_assistente(_proposta uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_p public.assistente_propostas%rowtype;
begin
  if auth.uid() is null then
    raise exception 'descartar_proposta_assistente: precisa de login.' using errcode = '42501';
  end if;

  select * into v_p from public.assistente_propostas where id = _proposta for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrada');
  end if;
  if not public.admin_ativo_da_org(v_p.org_id) then
    return jsonb_build_object('ok', false, 'motivo', case when public.eh_da_org(v_p.org_id) then 'sem_permissao' else 'nao_encontrada' end);
  end if;
  if v_p.status = 'aplicada' then
    return jsonb_build_object('ok', false, 'motivo', 'ja_aplicada', 'versao', v_p.versao_aplicada);
  end if;
  if v_p.status <> 'pendente' then
    return jsonb_build_object('ok', false, 'motivo', v_p.status);
  end if;

  update public.assistente_propostas
     set status = 'descartada',
         decidida_em = now(),
         decidida_por = auth.uid()
   where id = v_p.id;

  return jsonb_build_object('ok', true);
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='descartar_proposta_assistente'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.desfazer_importacao(p_import uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_org UUID; v_status TEXT; v_atividades INTEGER := 0; v_negocios INTEGER := 0; v_contatos INTEGER := 0; v_empresas INTEGER := 0;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'Apenas administradores' USING ERRCODE = '42501'; END IF;
  SELECT org_id, status INTO v_org, v_status FROM imports WHERE id = p_import;
  IF v_org IS NULL OR v_org <> public.current_org_id() THEN RAISE EXCEPTION 'Importação não encontrada'; END IF;
  IF v_status = 'undone' THEN RAISE EXCEPTION 'Esta importação já foi desfeita'; END IF;
  WITH alvo AS (SELECT entity_id FROM import_rows WHERE import_id = p_import AND status = 'created' AND entity_type = 'activity')
  DELETE FROM activities WHERE id IN (SELECT entity_id FROM alvo);
  GET DIAGNOSTICS v_atividades = ROW_COUNT;
  WITH alvo AS (SELECT entity_id FROM import_rows WHERE import_id = p_import AND status = 'created' AND entity_type = 'deal')
  DELETE FROM deals WHERE id IN (SELECT entity_id FROM alvo);
  GET DIAGNOSTICS v_negocios = ROW_COUNT;
  WITH alvo AS (SELECT entity_id FROM import_rows WHERE import_id = p_import AND status = 'created' AND entity_type = 'contact')
  DELETE FROM contacts WHERE id IN (SELECT entity_id FROM alvo);
  GET DIAGNOSTICS v_contatos = ROW_COUNT;
  WITH alvo AS (SELECT entity_id FROM import_rows WHERE import_id = p_import AND status = 'created' AND entity_type = 'company')
  DELETE FROM companies WHERE id IN (SELECT entity_id FROM alvo)
    AND NOT EXISTS (SELECT 1 FROM contacts c WHERE c.company_id = companies.id)
    AND NOT EXISTS (SELECT 1 FROM deals d WHERE d.company_id = companies.id);
  GET DIAGNOSTICS v_empresas = ROW_COUNT;
  UPDATE imports SET status = 'undone', undone_at = now() WHERE id = p_import;
  RETURN jsonb_build_object('activities', v_atividades, 'deals', v_negocios, 'contacts', v_contatos, 'companies', v_empresas);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='desfazer_importacao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.desligar_chave_do_painel()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.current_org_id() IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Só um administrador pode desligar o My Dashboard.' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.subido_feed_settings WHERE org_id = public.current_org_id();
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='desligar_chave_do_painel'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.disparos_nas_conversas(p_destinatarios uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ligados uuid[];
BEGIN
  WITH ligados AS (
    UPDATE public.campaign_recipients r SET conversation_id = a.conversa
      FROM (
        SELECT x.id, v.id AS conversa
          FROM public.campaign_recipients x
          JOIN public.campaigns c ON c.id = x.campaign_id
         CROSS JOIN LATERAL (
           SELECT o.id FROM public.conversations o
            WHERE o.contact_id = x.contact_id AND o.org_id = x.org_id AND o.channel = c.channel
              AND (o.channel_account_id = x.channel_account_id OR o.channel_account_id IS NULL)
              AND COALESCE(public.telefone_chave(o.phone_number), o.phone_number) = COALESCE(public.telefone_chave(x.phone_number), x.phone_number)
            ORDER BY o.last_message_at DESC NULLS LAST LIMIT 1) v
         WHERE x.id = ANY (p_destinatarios) AND x.status = 'sent' AND x.conversation_id IS NULL AND x.sent_content IS NOT NULL) a
     WHERE r.id = a.id
    RETURNING r.id)
  SELECT array_agg(id) INTO v_ligados FROM ligados;
  PERFORM public.mostrar_disparos(v_ligados);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='disparos_nas_conversas'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.dispatchers_do_projeto()
 RETURNS TABLE(fn text, a_cada_minutos integer)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  VALUES
    ('automation-dispatcher', 1),
    ('webhook-dispatcher', 1),
    ('conexao', 1),
    ('erp-outbound', 1),
    ('notification-dispatcher', 1),
    ('scheduled-message-dispatcher', 1),
    ('campaign-dispatcher', 1),
    ('voice-campaign-dispatcher', 1),
    ('nps-dispatcher', 1),
    ('ia-retomada', 5),
    ('saude-dos-canais', 5),
    ('appointment-dispatcher', 5),
    ('followup-dispatcher', 15),
    ('sequence-dispatcher', 15)
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='dispatchers_do_projeto'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.distribuir_conversa_que_chegou()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dono  uuid;
  v_ativo boolean;
BEGIN
  IF auth.uid() IS NOT NULL OR NEW.contact_id IS NULL OR COALESCE(NEW.is_demo, false) THEN
    RETURN NEW;
  END IF;
  SELECT c.owner_id, (p.is_active AND p.is_approved) INTO v_dono, v_ativo
    FROM public.contacts c LEFT JOIN public.profiles p ON p.id = c.owner_id
   WHERE c.id = NEW.contact_id;
  IF v_dono IS NOT NULL THEN
    IF NOT COALESCE(v_ativo, false) THEN
      RETURN NEW;
    END IF;
  ELSIF EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = NEW.org_id AND o.distribuicao_leads = 'rodizio') THEN
    v_dono := public.proximo_do_rodizio(NEW.org_id, NEW.channel);
  END IF;
  IF v_dono IS NOT NULL THEN
    UPDATE public.conversations SET assigned_to = v_dono WHERE id = NEW.id AND assigned_to IS NULL;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Distribuir nunca derruba a mensagem do cliente.
  RAISE WARNING 'distribuir_conversa_que_chegou falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='distribuir_conversa_que_chegou'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.eh_da_org(_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select auth.uid() is not null
    and _org is not null
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.org_id = _org);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='eh_da_org'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.encerrar_followup_na_resposta()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_antes contact_status;
BEGIN
  UPDATE followup_executions SET status = 'replied', next_attempt_at = NULL, motivo = NULL, updated_at = now()
   WHERE conversation_id = NEW.conversation_id AND status <> 'replied'
  RETURNING situacao_anterior INTO v_antes;
  -- Quem voltou a falar não está inativo.
  IF v_antes IS NOT NULL THEN
    UPDATE contacts k SET status = v_antes, updated_at = now()
      FROM conversations c WHERE c.id = NEW.conversation_id AND k.id = c.contact_id AND k.status = 'churned';
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'encerrar_followup_na_resposta falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='encerrar_followup_na_resposta'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.enqueue_automations(p_org uuid, p_trigger_type text, p_trigger_data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_org is null or p_trigger_type is null then return; end if;
  insert into automation_logs (automation_id, org_id, status, trigger_data)
  select a.id, a.org_id, 'queued', coalesce(p_trigger_data, '{}'::jsonb)
  from automations a
  where a.org_id = p_org and a.is_active and a.trigger ->> 'type' = p_trigger_type;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='enqueue_automations'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.enqueue_erp_event(p_org uuid, p_event text, p_payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_config record;
BEGIN
  SELECT is_active, outbound_url, outbound_events
    INTO v_config
    FROM erp_integration_configs
   WHERE org_id = p_org;

  IF NOT FOUND
     OR NOT COALESCE(v_config.is_active, false)
     OR v_config.outbound_url IS NULL
     OR NOT (p_event = ANY (COALESCE(v_config.outbound_events, '{}'))) THEN
    RETURN;
  END IF;

  INSERT INTO erp_webhook_logs (org_id, direction, event_type, payload, status)
  VALUES (p_org, 'outbound', p_event, p_payload, 'pending');
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='enqueue_erp_event'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.enqueue_webhook_event(p_org uuid, p_event text, p_data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event_id uuid := gen_random_uuid();
BEGIN
  IF p_org IS NULL THEN
    RETURN;
  END IF;
  INSERT INTO webhook_deliveries (org_id, endpoint_id, event_id, event, payload)
  SELECT e.org_id, e.id, v_event_id, p_event,
         jsonb_build_object(
           'id', v_event_id, 'event', p_event, 'org_id', p_org,
           'occurred_at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
           'source', 'flowcrm', 'data', p_data)
    FROM webhook_endpoints e
   WHERE e.org_id = p_org AND e.is_active AND (p_event = ANY (e.events) OR '*' = ANY (e.events));
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='enqueue_webhook_event'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.ensure_auth_trigger()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
 SET lock_timeout TO '2s'
AS $function$
declare
  v_criado boolean := false;
begin
  perform public.exigir_instalacao();
  if not public._flowcrm_instalada() then raise exception 'distribuicao_sem_conta'; end if;
  -- A tela de Segurança mostra o mesmo que o cadastro aplica, e o administrador consegue desligar.
  insert into public.project_config (key, value, updated_at)
  select 'require_account_approval', 'true', now()
   where not exists (select from public.project_config where key = 'require_account_approval');
  if not exists (select from pg_catalog.pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal
                  and tgfoid = 'public.handle_new_user()'::regprocedure) then
    create trigger on_auth_user_created after insert on auth.users
      for each row execute function public.handle_new_user();
    v_criado := true;
  end if;
  return jsonb_build_object('ok', true, 'created', v_criado);
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ensure_auth_trigger'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.equipe_que_vejo()
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg(p.id), '{}'::uuid[])
    FROM public.profiles p
    JOIN public.profiles eu ON eu.id = auth.uid() AND eu.org_id = p.org_id
   WHERE p.id = eu.id
      OR (eu.crm_role = 'gerente' AND p.manager_id = eu.id);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='equipe_que_vejo'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.erp_on_activity_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM enqueue_erp_event(NEW.org_id, 'nova_atividade', jsonb_strip_nulls(jsonb_build_object(
    'activity.id', NEW.id,
    'activity.type', NEW.type,
    'activity.title', NEW.title,
    'activity.due_date', NEW.due_date,
    'activity.contact_id', NEW.contact_id,
    'activity.deal_id', NEW.deal_id
  )));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='erp_on_activity_created'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.erp_on_contact_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event text;
BEGIN
  -- A sincronização com o sistema da empresa não gera evento de ERP.
  IF public.escrita_da_sincronizacao() OR (TG_OP = 'INSERT' AND NEW.source = 'sincronizacao') THEN
    RETURN NEW;
  END IF;

  v_event := CASE WHEN TG_OP = 'INSERT' THEN 'novo_contato' ELSE 'contato_atualizado' END;
  IF TG_OP = 'UPDATE'
     AND NEW.first_name IS NOT DISTINCT FROM OLD.first_name
     AND NEW.last_name IS NOT DISTINCT FROM OLD.last_name
     AND NEW.email IS NOT DISTINCT FROM OLD.email
     AND NEW.phone IS NOT DISTINCT FROM OLD.phone
     AND NEW.whatsapp_phone IS NOT DISTINCT FROM OLD.whatsapp_phone
     AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id
     AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  PERFORM enqueue_erp_event(NEW.org_id, v_event, jsonb_strip_nulls(jsonb_build_object(
    'contact.id', NEW.id,
    'contact.name', trim(concat(NEW.first_name, ' ', COALESCE(NEW.last_name, ''))),
    'contact.email', NEW.email,
    'contact.phone', COALESCE(NEW.phone, NEW.whatsapp_phone),
    'contact.status', NEW.status
  )));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='erp_on_contact_change'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.erp_on_deal_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_event text;
  v_payload jsonb;
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'won' THEN
    v_event := 'deal_ganho';
  ELSIF NEW.status = 'lost' THEN
    v_event := 'deal_perdido';
  ELSE
    RETURN NEW;
  END IF;

  SELECT jsonb_strip_nulls(jsonb_build_object(
    'deal.id', d.id,
    'deal.title', d.title,
    'deal.value', d.value,
    'deal.currency', d.currency,
    'deal.close_date', d.close_date,
    'deal.status', d.status,
    'deal.loss_reason', lr.label,
    'contact.name', trim(concat(c.first_name, ' ', COALESCE(c.last_name, ''))),
    'contact.email', c.email,
    'contact.phone', COALESCE(c.phone, c.whatsapp_phone),
    'company.name', co.name,
    'deal.products', (
      SELECT jsonb_agg(jsonb_build_object(
        'name', p.name, 'quantity', dp.quantity, 'total_price', dp.total_price))
      FROM deal_products dp JOIN products p ON p.id = dp.product_id
      WHERE dp.deal_id = d.id
    )
  ))
  INTO v_payload
  FROM deals d
  LEFT JOIN contacts c ON c.id = d.contact_id
  LEFT JOIN companies co ON co.id = d.company_id
  LEFT JOIN loss_reasons lr ON lr.id = d.loss_reason_id
  WHERE d.id = NEW.id;

  PERFORM enqueue_erp_event(NEW.org_id, v_event, v_payload);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='erp_on_deal_status'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.escrita_da_sincronizacao()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  cabecalhos jsonb;
  credenciais jsonb;
  origem text;
  papel text;
begin
  begin
    cabecalhos := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    cabecalhos := null;
  end;
  begin
    credenciais := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  exception when others then
    credenciais := null;
  end;
  origem := cabecalhos ->> 'x-flowcrm-origem';
  papel := credenciais ->> 'role';
  return coalesce(origem = 'sincronizacao' and papel = 'service_role', false);
exception when others then
  return false;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='escrita_da_sincronizacao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.estado_do_canal_so_do_servidor()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.provider_status := NULL; NEW.provider_status_detail := NULL; NEW.provider_checked_at := NULL;
    NEW.provider_down_since := NULL; NEW.provider_failures := 0;
  ELSE
    NEW.provider_status := OLD.provider_status; NEW.provider_status_detail := OLD.provider_status_detail;
    NEW.provider_checked_at := OLD.provider_checked_at; NEW.provider_down_since := OLD.provider_down_since;
    NEW.provider_failures := OLD.provider_failures;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='estado_do_canal_so_do_servidor'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.executar_dispatcher_agora(p_function text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_req bigint;
BEGIN
  IF NOT has_role(auth.uid(), 'admin'::app_role) THEN RAISE EXCEPTION 'Apenas administradores' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dispatchers_do_projeto() d WHERE d.fn = p_function) THEN
    RAISE EXCEPTION 'Dispatcher desconhecido: %', p_function;
  END IF;
  v_req := public.chamar_function(p_function, 60000);
  IF v_req IS NULL THEN RAISE EXCEPTION 'URL do projeto ainda não registrada'; END IF;
  RETURN v_req;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='executar_dispatcher_agora'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.exigir_instalacao()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'distribuicao_exige_read_committed';
  end if;
  perform pg_advisory_xact_lock_shared(191206, 1);
  -- Em dois passos: sem a tabela, a segunda pergunta nem chega ao banco, e a cópia do aluno continua gravando.
  if to_regclass('public.distribuicao') is not null then
    if exists (select from public.distribuicao) then
      raise exception 'distribuicao_escrita_bloqueada';
    end if;
  end if;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='exigir_instalacao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.exigir_um_administrador(p_org uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id AND r.role = 'admin'
     WHERE p.org_id = p_org AND p.is_active AND p.is_approved
  ) THEN
    RAISE EXCEPTION 'A empresa precisa de pelo menos um administrador.' USING ERRCODE = 'P0001';
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='exigir_um_administrador'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.fechar_rodada(p_campanha uuid, p_motivo text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH r AS (
    SELECT count(*) FILTER (WHERE x.status = 'sent') AS enviadas, bool_or(x.status IN ('pending', 'sending')) AS falta
      FROM public.campaign_recipients x WHERE x.campaign_id = p_campanha)
  UPDATE public.campaigns c SET rodada_em = NULL, sent_count = r.enviadas, updated_at = now(),
         motivo_da_pausa = CASE WHEN c.status = 'sending' THEN p_motivo ELSE c.motivo_da_pausa END,
         completed_at = CASE WHEN c.status = 'sending' AND p_motivo IS NULL AND NOT COALESCE(r.falta, false) THEN now() END,
         status = CASE WHEN c.status <> 'sending' THEN c.status
                       WHEN p_motivo IS NOT NULL THEN 'paused'
                       WHEN COALESCE(r.falta, false) THEN 'sending' ELSE 'completed' END
    FROM r WHERE c.id = p_campanha
  RETURNING c.status;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='fechar_rodada'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.ferramentas_da_empresa_antes_de_gravar()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  conferir_destino boolean := false;
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    conferir_destino := new.webhook_endpoint_id is distinct from old.webhook_endpoint_id
                        or new.org_id is distinct from old.org_id;
  else
    conferir_destino := true;
  end if;

  -- O destino ligado precisa ser da mesma org. Só confere quando o destino
  -- (ou a org) muda, para não travar outras atualizações da linha.
  if conferir_destino and new.webhook_endpoint_id is not null then
    if not exists (
      select 1 from public.webhook_endpoints w
      where w.id = new.webhook_endpoint_id
        and w.org_id = new.org_id
    ) then
      raise exception 'O destino de webhook % não é desta organização.', new.webhook_endpoint_id
        using errcode = '23514';
    end if;
  end if;

  -- Conectada sem destino não existe: vale também quando o destino é apagado
  -- (o "on delete set null" dispara este gatilho).
  if new.status = 'conectada' and new.webhook_endpoint_id is null then
    new.status := 'desconectada';
  end if;

  return new;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ferramentas_da_empresa_antes_de_gravar'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.garantir_infra_do_projeto(p_url text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
DECLARE v_criado text[] := '{}'; v_job record; v_tabela text; v_modelos integer;
BEGIN
  PERFORM public.exigir_instalacao();
  PERFORM public.registrar_url_do_projeto(p_url);
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'internal_cron_secret') THEN
    PERFORM vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'internal_cron_secret', 'Header x-cron-secret que os agendamentos mandam para as functions');
    v_criado := v_criado || 'internal_cron_secret'::text;
  END IF;
  FOR v_job IN SELECT * FROM (VALUES ('agendamentos-do-projeto', '* * * * *', 'agendamentos')) AS j(nome, quando, fn)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = v_job.nome) THEN
      PERFORM public.agendar_dispatcher(v_job.nome, v_job.quando, v_job.fn);
      v_criado := v_criado || v_job.nome::text;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notify-due-tasks') THEN
    PERFORM cron.schedule('notify-due-tasks', '0 * * * *', 'SELECT public.notify_due_tasks()'); v_criado := v_criado || 'notify-due-tasks'::text;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'notify-stale-conversations') THEN
    PERFORM cron.schedule('notify-stale-conversations', '*/5 * * * *', 'SELECT public.notify_stale_conversations()'); v_criado := v_criado || 'notify-stale-conversations'::text;
  END IF;
  FOREACH v_tabela IN ARRAY ARRAY['contacts', 'deals', 'notifications', 'conversations', 'conversation_messages', 'appointments', 'calls'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = v_tabela) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_tabela); v_criado := v_criado || ('realtime:' || v_tabela)::text;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM public.library_templates) THEN
    v_modelos := public.semear_biblioteca_modelos(); v_criado := v_criado || ('biblioteca:' || v_modelos)::text;
  END IF;
  RETURN jsonb_build_object('criado', to_jsonb(v_criado));
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='garantir_infra_do_projeto'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.gerar_chave_do_painel()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  v_org   uuid := public.current_org_id();
  v_chave text := 'feed_' || encode(gen_random_bytes(24), 'hex');
BEGIN
  IF v_org IS NULL OR NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Só um administrador pode ligar o My Dashboard.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.subido_feed_settings (org_id, api_key_hash, api_key_last4, updated_at, updated_by)
  VALUES (v_org, encode(digest(v_chave, 'sha256'), 'hex'), right(v_chave, 4), now(), auth.uid())
  ON CONFLICT (org_id) DO UPDATE SET
    api_key_hash = EXCLUDED.api_key_hash, api_key_last4 = EXCLUDED.api_key_last4, updated_at = now(), updated_by = auth.uid(), last_read_at = NULL;
  RETURN v_chave;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='gerar_chave_do_painel'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.get_org_ai_keys(_org_id uuid)
 RETURNS TABLE(service_name text, api_key text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
  SELECT DISTINCT ON (r.service_name) r.service_name, s.decrypted_secret
    FROM public.api_keys_registry r
    JOIN public.profiles p ON p.id = r.user_id
    JOIN vault.decrypted_secrets s ON s.id = r.vault_secret_id
   WHERE r.org_id = _org_id
     AND r.service_name IN ('anthropic', 'openai', 'gemini')
     AND COALESCE(r.is_active, true)
     AND p.org_id = _org_id
     AND p.is_approved AND p.is_active
     AND public.has_role(r.user_id, 'admin'::public.app_role)
   ORDER BY r.service_name, r.updated_at DESC NULLS LAST
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_org_ai_keys'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.get_org_api_key(_org_id uuid, _service text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
  SELECT s.decrypted_secret
  FROM public.api_keys_registry r
  JOIN vault.decrypted_secrets s ON s.id = r.vault_secret_id
  WHERE r.org_id = _org_id
    AND r.service_name = _service
    AND COALESCE(r.is_active, true)
  ORDER BY r.updated_at DESC NULLS LAST
  LIMIT 1
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_org_api_key'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.gravar_documento_conhecimento(p_document_id uuid, p_title text, p_content text, p_doc_type text, p_source_url text, p_file_name text, p_fingerprint text, p_status text, p_ingestion_report jsonb, p_error_message text, p_chunks text[])
 RETURNS knowledge_documents
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org UUID := public.current_org_id();
  v_doc public.knowledge_documents;
  v_total INTEGER := coalesce(array_length(p_chunks, 1), 0);
BEGIN
  IF v_org IS NULL THEN RAISE EXCEPTION 'Usuário sem organização' USING ERRCODE = '42501'; END IF;
  IF coalesce(char_length(trim(p_title)), 0) = 0 THEN RAISE EXCEPTION 'O título do material é obrigatório' USING ERRCODE = '22023'; END IF;
  IF char_length(coalesce(p_content, '')) > 220000 OR v_total > 500 THEN RAISE EXCEPTION 'O material passa do limite (220 mil caracteres ou 500 trechos)' USING ERRCODE = '22023'; END IF;
  IF p_doc_type NOT IN ('texto', 'arquivo', 'url', 'faq') OR p_status NOT IN ('processing', 'approved', 'needs_review', 'error', 'archived') THEN
    RAISE EXCEPTION 'Tipo ou status de material inválido' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_org::text || coalesce(p_fingerprint, ''), 0));
  IF p_document_id IS NULL THEN
    IF p_fingerprint IS NOT NULL THEN
      SELECT * INTO v_doc FROM public.knowledge_documents d WHERE d.org_id = v_org AND d.fingerprint = p_fingerprint LIMIT 1;
      IF v_doc.id IS NOT NULL THEN RETURN v_doc; END IF;
    END IF;
    INSERT INTO public.knowledge_documents (org_id, title, content, doc_type, source_url, file_name, fingerprint, status, is_active, ingestion_report, error_message, chunk_count, created_by)
    VALUES (v_org, trim(p_title), coalesce(p_content, ''), p_doc_type, nullif(trim(coalesce(p_source_url, '')), ''), nullif(trim(coalesce(p_file_name, '')), ''),
            p_fingerprint, p_status, p_status = 'approved', coalesce(p_ingestion_report, '{}'::jsonb), nullif(trim(coalesce(p_error_message, '')), ''), v_total, auth.uid())
    RETURNING * INTO v_doc;
  ELSE
    SELECT * INTO v_doc FROM public.knowledge_documents d WHERE d.id = p_document_id AND d.org_id = v_org FOR UPDATE;
    IF v_doc.id IS NULL THEN RAISE EXCEPTION 'Material não encontrado' USING ERRCODE = 'P0002'; END IF;
    UPDATE public.knowledge_documents
       SET title = trim(p_title), content = coalesce(p_content, ''), doc_type = p_doc_type,
           source_url = nullif(trim(coalesce(p_source_url, '')), ''), file_name = nullif(trim(coalesce(p_file_name, '')), ''),
           fingerprint = p_fingerprint, status = p_status, is_active = (p_status = 'approved'),
           ingestion_report = coalesce(p_ingestion_report, '{}'::jsonb), error_message = nullif(trim(coalesce(p_error_message, '')), ''),
           chunk_count = v_total, updated_at = now()
     WHERE id = v_doc.id RETURNING * INTO v_doc;
    DELETE FROM public.knowledge_chunks WHERE document_id = v_doc.id;
  END IF;
  IF v_total > 0 THEN
    INSERT INTO public.knowledge_chunks (org_id, document_id, chunk_index, content)
    SELECT v_org, v_doc.id, ordinal - 1, trecho FROM unnest(p_chunks) WITH ORDINALITY AS t(trecho, ordinal);
  END IF;
  RETURN v_doc;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='gravar_documento_conhecimento'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_exige_aprovacao boolean;
begin
  perform public.exigir_instalacao();
  if not exists (select from public.profiles) then return new; end if;
  -- Sem a configuração gravada, a conta espera a aprovação.
  select value = 'true' into v_exige_aprovacao from public.project_config where key = 'require_account_approval';
  insert into public.profiles (id, email, full_name, avatar_url, status, is_active, is_approved, created_at, updated_at)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', 'Usuário'), new.raw_user_meta_data->>'avatar_url',
          'offline', true, not coalesce(v_exige_aprovacao, true), now(), now())
  on conflict (id) do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'member'::app_role)
  on conflict (user_id, role) do nothing;
  return new;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='handle_new_user'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
     AND (_role <> 'admin' OR EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id AND is_active AND is_approved));
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='has_role'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.ia_atende(p_org uuid, p_conta uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT COALESCE((SELECT c.is_active FROM public.ai_messaging_config c WHERE c.org_id = p_org), false)
     AND COALESCE((SELECT a.ai_enabled FROM public.channel_accounts a WHERE a.id = p_conta), true);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ia_atende'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.incrementar_campanha_voz(p_campaign uuid, p_campo text, p_quanto integer DEFAULT 1)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_campo NOT IN ('placed', 'completed', 'failed') THEN RAISE EXCEPTION 'campo inválido'; END IF;
  EXECUTE format('UPDATE public.voice_campaigns SET %I = %I + $1, updated_at = now() WHERE id = $2', p_campo, p_campo) USING p_quanto, p_campaign;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='incrementar_campanha_voz'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.inscricoes_da_vez(p_limite integer DEFAULT 200)
 RETURNS TABLE(id uuid, org_id uuid, contact_id uuid, current_step integer, last_sent_at timestamp with time zone, falhas integer, template_id uuid, delay_days integer, passos integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
#variable_conflict use_column
BEGIN
  UPDATE public.email_sequence_enrollments i SET status = 'stopped', completed_at = now(), motivo = 'O contato respondeu.'
   WHERE i.status = 'active' AND i.last_sent_at IS NOT NULL AND EXISTS (
     SELECT 1 FROM public.emails e
      WHERE e.contact_id = i.contact_id AND e.direction = 'inbound' AND COALESCE(e.sent_at, e.created_at) > i.enrolled_at);
  -- O endereço dos contatos de exemplo não existe.
  UPDATE public.email_sequence_enrollments i SET status = 'stopped', completed_at = now(), motivo = 'Contato de demonstração não recebe e-mail.'
   WHERE i.status = 'active' AND EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = i.contact_id AND c.is_demo);
  RETURN QUERY
  SELECT i.id, i.org_id, i.contact_id, i.current_step, i.last_sent_at, i.falhas, p.template_id, p.delay_days, t.passos
    FROM public.email_sequence_enrollments i
    JOIN public.email_sequences s ON s.id = i.sequence_id AND s.is_active
   CROSS JOIN LATERAL (SELECT count(*)::integer AS passos FROM public.email_sequence_steps x WHERE x.sequence_id = i.sequence_id) t
    LEFT JOIN LATERAL (
      SELECT x.template_id, x.delay_days FROM public.email_sequence_steps x
       WHERE x.sequence_id = i.sequence_id ORDER BY x."order", x.id OFFSET i.current_step LIMIT 1) p ON true
   WHERE i.status = 'active' AND COALESCE(i.tentar_em, '-infinity') <= now()
     AND COALESCE(i.last_sent_at, i.enrolled_at) + make_interval(days => COALESCE(p.delay_days, 0)) <= now()
   ORDER BY COALESCE(i.last_sent_at, i.enrolled_at)
   LIMIT p_limite;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='inscricoes_da_vez'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.instancia_sem_usuarios()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
begin
  if to_regclass('public.distribuicao') is not null then
    if exists (select from public.distribuicao) then return false; end if;
  end if;
  return not public._flowcrm_instalada();
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='instancia_sem_usuarios'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.internal_cron_secret()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'internal_cron_secret' LIMIT 1;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='internal_cron_secret'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.juntar_contatos(p_fica uuid, p_sai uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org  uuid := public.current_org_id();
  v_toda boolean := public.ve_a_empresa_toda();
  v_fica public.contacts;
  v_sai  public.contacts;
BEGIN
  IF p_fica = p_sai THEN
    RAISE EXCEPTION 'Escolha dois contatos diferentes.' USING ERRCODE = 'P0001';
  END IF;
  -- Sempre na mesma ordem: duas pessoas juntando o mesmo par não se travam.
  PERFORM 1 FROM public.contacts WHERE org_id = v_org AND id IN (p_fica, p_sai) ORDER BY id FOR UPDATE;
  SELECT * INTO v_fica FROM public.contacts WHERE org_id = v_org AND id = p_fica AND merged_into_id IS NULL;
  SELECT * INTO v_sai  FROM public.contacts WHERE org_id = v_org AND id = p_sai  AND merged_into_id IS NULL;
  IF v_fica.id IS NULL OR v_sai.id IS NULL THEN
    RAISE EXCEPTION 'Um dos contatos não existe mais ou já foi juntado com outro. Recarregue a página.' USING ERRCODE = 'P0001';
  END IF;
  -- A mesma regra da política `carteira`: junta quem vê os dois.
  IF NOT v_toda AND (
    SELECT count(*) FROM (VALUES (v_fica.id, v_fica.owner_id), (v_sai.id, v_sai.owner_id)) AS c(id, dono)
     WHERE c.dono = ANY (public.equipe_que_vejo()) OR (c.dono IS NULL AND public.ve_sem_responsavel())
        OR c.id IN (SELECT public.contatos_que_vejo())
  ) < 2 THEN
    RAISE EXCEPTION 'Um dos contatos está com outra pessoa da equipe.' USING ERRCODE = '42501';
  END IF;

  -- Nada aqui é novidade para a equipe: o cliente é o mesmo.
  PERFORM set_config('app.carteira_sem_avisos', '1', true);
  -- Primeiro sai da lista: e-mail e WhatsApp são únicos entre os contatos que estão nela.
  UPDATE public.contacts SET merged_into_id = p_fica, is_active = false, updated_at = now()
   WHERE org_id = v_org AND (id = p_sai OR merged_into_id = p_sai);

  -- O que falta no que fica vem do que sai. Cliente continua cliente, e os pontos se somam
  -- porque o histórico deles passa junto.
  UPDATE public.contacts SET
    last_name      = COALESCE(NULLIF(btrim(last_name), ''), v_sai.last_name),
    email          = COALESCE(NULLIF(btrim(email), ''), v_sai.email),
    -- Com um WhatsApp em cada um, o segundo número fica no telefone: quem escreve por ele é reconhecido.
    phone          = COALESCE(NULLIF(btrim(phone), ''), NULLIF(btrim(v_sai.phone), ''), CASE
      WHEN public.telefone_chave(whatsapp_phone) <> public.telefone_chave(v_sai.whatsapp_phone) THEN v_sai.whatsapp_phone END),
    whatsapp_phone = COALESCE(NULLIF(btrim(whatsapp_phone), ''), v_sai.whatsapp_phone),
    title          = COALESCE(NULLIF(btrim(title), ''), v_sai.title),
    -- "whatsapp" não diz o que trouxe a pessoa: a origem do outro cadastro diz.
    source         = CASE WHEN public.origem_e_so_o_canal(source) THEN COALESCE(NULLIF(btrim(v_sai.source), ''), source) ELSE source END,
    company_id     = COALESCE(company_id, v_sai.company_id),
    avatar_url     = COALESCE(avatar_url, v_sai.avatar_url),
    status         = CASE WHEN v_sai.status = 'customer' THEN 'customer'::public.contact_status ELSE status END,
    lead_score     = lead_score + v_sai.lead_score,
    -- Quem já saiu da equipe não herda o cliente.
    owner_id       = COALESCE(owner_id, (SELECT p.id FROM public.profiles p WHERE p.id = v_sai.owner_id AND p.is_active AND p.is_approved)),
    -- A campanha é a do cadastro mais antigo que tem uma, inteira: misturadas, as duas mentem.
    custom_fields  = ((v_sai.custom_fields || COALESCE(
      (SELECT jsonb_object_agg(e.k, e.v) FROM jsonb_each(v_fica.custom_fields) AS e(k, v) WHERE e.v NOT IN ('null'::jsonb, '""'::jsonb)), '{}'::jsonb))
      - public.chaves_da_origem()) || COALESCE((
        SELECT o.origem FROM (VALUES (v_fica.created_at, public.so_a_origem(v_fica.custom_fields)),
                                     (v_sai.created_at, public.so_a_origem(v_sai.custom_fields))) AS o(desde, origem)
         WHERE o.origem <> '{}'::jsonb ORDER BY o.desde LIMIT 1), '{}'::jsonb),
    -- O que a IA aprendeu: vale o do que fica, e o que ele não sabe vem do outro.
    client_memory  = v_sai.client_memory || v_fica.client_memory || CASE
      WHEN jsonb_typeof(v_sai.client_memory -> 'lead_state') = 'object' THEN jsonb_build_object('lead_state',
        (v_sai.client_memory -> 'lead_state') || COALESCE(
          (SELECT jsonb_object_agg(e.k, e.v) FROM jsonb_each(CASE jsonb_typeof(v_fica.client_memory -> 'lead_state')
             WHEN 'object' THEN v_fica.client_memory -> 'lead_state' ELSE '{}'::jsonb END) AS e(k, v) WHERE e.v ->> 'value' IS NOT NULL), '{}'::jsonb))
      ELSE '{}'::jsonb END,
    updated_at     = now()
  WHERE id = p_fica;

  -- O mesmo cliente nas duas listas entra uma vez só.
  INSERT INTO public.contact_tags (contact_id, tag_id)
    SELECT p_fica, tag_id FROM public.contact_tags WHERE contact_id = p_sai ON CONFLICT DO NOTHING;
  DELETE FROM public.contact_tags WHERE contact_id = p_sai;
  INSERT INTO public.contact_group_members (group_id, contact_id)
    SELECT group_id, p_fica FROM public.contact_group_members WHERE contact_id = p_sai ON CONFLICT DO NOTHING;
  DELETE FROM public.contact_group_members WHERE contact_id = p_sai;
  UPDATE public.email_sequence_enrollments i
     SET status = 'stopped', completed_at = now(), motivo = 'O contato foi juntado com outro que já está nesta sequência.'
   WHERE i.contact_id = p_sai AND i.status = 'active' AND EXISTS (
     SELECT 1 FROM public.email_sequence_enrollments j WHERE j.contact_id = p_fica AND j.sequence_id = i.sequence_id);
  -- Na mesma campanha de ligação fica a linha de quem já foi chamado: ninguém recebe a segunda.
  DELETE FROM public.voice_campaign_contacts v
   WHERE v.contact_id = p_fica AND v.status = 'queued' AND EXISTS (
     SELECT 1 FROM public.voice_campaign_contacts j WHERE j.contact_id = p_sai AND j.campaign_id = v.campaign_id AND j.status <> 'queued');
  DELETE FROM public.voice_campaign_contacts v
   WHERE v.contact_id = p_sai AND EXISTS (
     SELECT 1 FROM public.voice_campaign_contacts j WHERE j.contact_id = p_fica AND j.campaign_id = v.campaign_id);

  UPDATE public.activities SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.agent_action_runs SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.appointments SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.calls SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.campaign_recipients SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.conversations SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.deals SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.email_sequence_enrollments SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.emails SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.lead_score_history SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.nps_responses SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.scheduled_messages SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.tracking_events SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.unanswered_questions SET contact_id = p_fica WHERE contact_id = p_sai;
  UPDATE public.voice_campaign_contacts SET contact_id = p_fica WHERE contact_id = p_sai;

  INSERT INTO public.contact_merges (org_id, primary_contact_id, merged_contact_id, merged_by)
  VALUES (v_org, p_fica, p_sai, auth.uid());
  PERFORM set_config('app.carteira_sem_avisos', '', true);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='juntar_contatos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.ler_convite(p_convite uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_build_object(
           'situacao', CASE WHEN c.aceito_em IS NOT NULL THEN 'aceito'
                            WHEN c.cancelado_em IS NOT NULL THEN 'cancelado'
                            WHEN c.expira_em <= now() THEN 'vencido'
                            ELSE 'aberto' END,
           'email', c.email,
           'empresa', NULLIF(btrim(o.name), ''),
           'convidou', NULLIF(btrim(p.full_name), ''))
    FROM public.convites c
    JOIN public.organizations o ON o.id = c.org_id
    LEFT JOIN public.profiles p ON p.id = c.convidado_por
   WHERE c.id = p_convite;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ler_convite'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.levar_o_que_e_do_cliente()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_antes text := current_setting('app.carteira_sem_avisos', true);
BEGIN
  IF current_setting('app.carteira_em_bloco', true) = '1' THEN
    RETURN NEW;
  END IF;
  PERFORM set_config('app.carteira_sem_avisos', '1', true);
  UPDATE public.deals SET owner_id = NEW.owner_id, updated_at = now()
   WHERE contact_id = NEW.id AND status = 'open'
     AND (owner_id IS NULL OR owner_id = OLD.owner_id)
     AND owner_id IS DISTINCT FROM NEW.owner_id;
  UPDATE public.conversations SET assigned_to = NEW.owner_id, updated_at = now()
   WHERE contact_id = NEW.id
     AND ((assigned_to IS NULL AND status <> 'closed') OR assigned_to = OLD.owner_id)
     AND assigned_to IS DISTINCT FROM NEW.owner_id;
  UPDATE public.activities SET user_id = NEW.owner_id
   WHERE contact_id = NEW.id AND type = 'task' AND completed_at IS NULL AND user_id = OLD.owner_id;
  PERFORM set_config('app.carteira_sem_avisos', COALESCE(v_antes, ''), true);
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='levar_o_que_e_do_cliente'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.listar_modelos_notificacao(p_eventos text[])
 RETURNS TABLE(event_type text, personalizado boolean, title_template text, body_template text, email_subject text, email_html text, whatsapp_text text, whatsapp_template_name text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT
    e.evento,
    t.id IS NOT NULL,
    COALESCE(t.title_template, d.title_template),
    COALESCE(t.body_template, d.body_template),
    COALESCE(t.email_subject, d.email_subject),
    COALESCE(t.email_html, d.email_html),
    COALESCE(t.whatsapp_text, d.whatsapp_text),
    t.whatsapp_template_name
  FROM unnest(p_eventos) AS e(evento)
  CROSS JOIN LATERAL public.notification_template_padrao(e.evento) d
  LEFT JOIN public.notification_templates t
    ON t.event_type = e.evento AND t.org_id = public.current_org_id()
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='listar_modelos_notificacao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.marcar_alteracao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='marcar_alteracao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.marcar_ativacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF COALESCE(NEW.is_active, false) AND (TG_OP = 'INSERT' OR NOT COALESCE(OLD.is_active, false)) THEN
    NEW.ativada_em := now();
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.ativada_em := OLD.ativada_em;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='marcar_ativacao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.marcar_inicio_da_ia()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'ai_active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'ai_active') THEN
    NEW.ia_desde := now();
  ELSIF NEW.status = 'closed' THEN
    NEW.aguardando_desde := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='marcar_inicio_da_ia'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.marcar_quem_espera()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.direction = 'inbound' THEN
    -- Na conversa importada só espera quem escreve agora: o histórico entra sem o id
    -- do provedor.
    UPDATE public.conversations SET aguardando_desde = NEW.sent_at
     WHERE id = NEW.conversation_id AND aguardando_desde IS NULL
       AND (import_id IS NULL OR NEW.provider_message_id IS NOT NULL);
  ELSIF NEW.status = 'failed' THEN
    -- O provedor avisou depois que não entregou: o cliente continua esperando desde
    -- a primeira mensagem que ficou sem resposta.
    IF TG_OP = 'UPDATE' THEN
      UPDATE public.conversations c SET aguardando_desde = (
        SELECT min(m.sent_at) FROM public.conversation_messages m
         WHERE m.conversation_id = c.id AND m.direction = 'inbound'
           AND m.sent_at > COALESCE((
             SELECT max(x.sent_at) FROM public.conversation_messages x
              WHERE x.conversation_id = c.id AND x.direction = 'outbound'
                AND x.status IS DISTINCT FROM 'failed' AND NOT x.is_internal_note
                AND COALESCE(x.origem, '') NOT IN ('campanha', 'lembrete', 'automacao')), '-infinity'))
       WHERE c.id = NEW.conversation_id AND c.aguardando_desde IS NULL AND c.status <> 'closed';
    END IF;
  ELSIF COALESCE(current_setting('flow.saudacao_automatica', true), '') <> 'sim' THEN
    -- "Aguarde, um atendente vai ajudar" não responde ninguém: depois que a IA
    -- passa a conversa para a equipe, o cliente continua esperando.
    UPDATE public.conversations SET aguardando_desde = NULL
     WHERE id = NEW.conversation_id AND aguardando_desde <= NEW.sent_at
       AND NOT (COALESCE(NEW.is_from_ai, false) AND status = 'human_takeover');
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'marcar_quem_espera falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='marcar_quem_espera'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.modo_distribuicao(p_ref text, p_canal text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare
  d record;
begin
  if p_ref is null or p_ref !~ '^[a-z0-9]{20}$'
     or p_canal is null or p_canal not in ('via', 'subido') then
    raise exception 'distribuicao_parametros_invalidos';
  end if;
  if p_canal is distinct from 'via' then
    raise exception 'distribuicao_divergente';
  end if;
  -- Na cópia do aluno a tabela está vazia e parece sobra: se ele a apagar, o CRM continua abrindo.
  begin
    select * into strict d from public.distribuicao;
  exception when no_data_found or undefined_table then
    return jsonb_build_object('modo', case when public._flowcrm_instalada() then 'normal' else 'nova' end);
  end;
  if d.id is not true or d.contrato is distinct from 1 or d.ref is distinct from p_ref
     or d.canal is distinct from p_canal or d.projeto is null
     or d.projeto = '00000000-0000-0000-0000-000000000000' then
    raise exception 'distribuicao_divergente';
  end if;
  return jsonb_build_object('modo', 'modelo', 'projeto', d.projeto);
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='modo_distribuicao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.mostrar_disparos(p_destinatarios uuid[], p_ate timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  INSERT INTO public.conversation_messages
    (conversation_id, org_id, direction, type, content, provider_message_id, status, sent_at, origem)
  SELECT r.conversation_id, r.org_id, 'outbound', 'text', r.sent_content, r.provider_message_id,
         CASE WHEN r.read_at IS NOT NULL THEN 'read' WHEN r.delivered_at IS NOT NULL THEN 'delivered' ELSE 'sent' END,
         LEAST(r.sent_at, p_ate), 'campanha'
    FROM public.campaign_recipients r WHERE r.id = ANY (p_destinatarios) AND r.conversation_id IS NOT NULL
  ON CONFLICT (provider_message_id) DO NOTHING;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='mostrar_disparos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.move_deal_on_reply()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_conv   record;
  v_deal   record;
  v_target record;
BEGIN
  IF NEW.direction <> 'inbound' OR COALESCE(NEW.is_internal_note, false) THEN
    RETURN NEW;
  END IF;

  SELECT id, org_id, contact_id, deal_id, channel, import_id
    INTO v_conv
    FROM conversations
   WHERE id = NEW.conversation_id;

  IF v_conv.id IS NULL
     OR v_conv.import_id IS NOT NULL
     OR COALESCE(v_conv.channel, 'whatsapp') <> 'whatsapp' THEN
    RETURN NEW;
  END IF;

  IF v_conv.deal_id IS NOT NULL THEN
    SELECT id, stage_id INTO v_deal
      FROM deals
     WHERE id = v_conv.deal_id AND status = 'open';
  END IF;
  IF v_deal.id IS NULL AND v_conv.contact_id IS NOT NULL THEN
    SELECT id, stage_id INTO v_deal
      FROM deals
     WHERE contact_id = v_conv.contact_id AND org_id = v_conv.org_id AND status = 'open'
     ORDER BY created_at DESC
     LIMIT 1;
  END IF;

  IF v_deal.id IS NULL OR v_deal.stage_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT s.id, s.win_probability
    INTO v_target
    FROM pipeline_stages s
    JOIN pipeline_stages atual ON atual.id = v_deal.stage_id
   WHERE s.org_id = v_conv.org_id
     AND s.pipeline_id = atual.pipeline_id
     AND s.move_on_reply
     AND s.id <> v_deal.stage_id
     AND (
       s.move_on_reply_from_stage_id = v_deal.stage_id
       OR (s.move_on_reply_from_stage_id IS NULL AND atual."order" < s."order")
     )
   ORDER BY (s.move_on_reply_from_stage_id = v_deal.stage_id) DESC, s."order" ASC
   LIMIT 1;

  IF v_target.id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE deals
     SET stage_id = v_target.id,
         probability = v_target.win_probability,
         updated_at = now()
   WHERE id = v_deal.id;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='move_deal_on_reply'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.mover_negocio(p_deal uuid, p_stage uuid, p_origem text DEFAULT 'sistema'::text, p_motivo text DEFAULT NULL::text, p_trocar_funil boolean DEFAULT false)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_stage RECORD;
  v_funil_atual UUID;
  v_atualizado INTEGER;
BEGIN
  SELECT id, org_id, pipeline_id, win_probability INTO v_stage
  FROM public.pipeline_stages WHERE id = p_stage;
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF NOT COALESCE(p_trocar_funil, FALSE) THEN
    SELECT s.pipeline_id INTO v_funil_atual
      FROM public.deals d
      JOIN public.pipeline_stages s ON s.id = d.stage_id
     WHERE d.id = p_deal;
    IF v_funil_atual IS NOT NULL AND v_funil_atual <> v_stage.pipeline_id THEN
      RETURN FALSE;
    END IF;
  END IF;

  PERFORM set_config('app.deal_origem', COALESCE(p_origem, 'sistema'), true);
  PERFORM set_config('app.deal_motivo', COALESCE(p_motivo, ''), true);

  UPDATE public.deals
  SET stage_id = v_stage.id, probability = v_stage.win_probability, updated_at = now()
  WHERE id = p_deal AND org_id = v_stage.org_id AND status = 'open';
  GET DIAGNOSTICS v_atualizado = ROW_COUNT;

  PERFORM set_config('app.deal_origem', '', true);
  PERFORM set_config('app.deal_motivo', '', true);
  RETURN v_atualizado > 0;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='mover_negocio'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.mudanca_de_importacao(p_op text, p_novo uuid, p_antigo uuid)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT p_novo IS NOT NULL AND (p_op = 'INSERT' OR p_novo IS DISTINCT FROM p_antigo);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='mudanca_de_importacao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.negocio_herda_atendente()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.assigned_to IS NULL OR NEW.deal_id IS NULL THEN
    RETURN NEW;
  END IF;
  UPDATE public.deals
     SET owner_id = NEW.assigned_to, updated_at = now()
   WHERE id = NEW.deal_id
     AND owner_id IS NULL
     AND status = 'open';
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='negocio_herda_atendente'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.negocio_leva_a_origem()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_origem jsonb;
BEGIN
  IF public.so_a_origem(NEW.custom_fields) = '{}'::jsonb THEN
    SELECT public.so_a_origem(c.custom_fields) INTO v_origem
      FROM public.contacts c WHERE c.id = NEW.contact_id AND c.org_id = NEW.org_id;
    IF v_origem <> '{}'::jsonb THEN
      NEW.custom_fields := COALESCE(NEW.custom_fields, '{}'::jsonb) || v_origem;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='negocio_leva_a_origem'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.negocios_que_vejo()
 RETURNS SETOF uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER ROWS 2000
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org    uuid    := public.current_org_id();
  v_equipe uuid[]  := public.equipe_que_vejo();
  v_fila   boolean := public.ve_sem_responsavel();
BEGIN
  IF v_org IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT d.id FROM public.deals d
     WHERE d.org_id = v_org
       AND (d.owner_id = ANY (v_equipe)
            OR d.contact_id IN (SELECT public.contatos_que_vejo())
            OR (v_fila AND d.owner_id IS NULL AND d.contact_id IS NULL));
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='negocios_que_vejo'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.nota_da_pesquisa(p_texto text)
 RETURNS TABLE(nota integer, comentario text)
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH limpo AS (
    SELECT regexp_replace(
             regexp_replace(
               regexp_replace(replace(replace(replace(COALESCE(p_texto, ''), '🔟', '10'), U&'\FE0F', ''), U&'\20E3', ''),
                 -- "de 0 a 10" é a pergunta repetida; "9/10" e "9 de 10" são a nota 9.
                 '\m(de )?0 ?(a|à|até|-) ?10\M', ' ', 'gi'),
               '\m(10|[0-9]) ?(/|de) ?10\M', '\1', 'gi'),
             '^[^[:alnum:]]+', '') AS t
  ), achado AS (
    SELECT regexp_match(t,
      '^(?:.*\mnota[^[:alnum:]]*(?:(?:é|e|foi|de)[^[:alnum:]]+)?'
      || '|(?:(?:eu|dou|daria|diria|minha|é|e|acho|que|seria|foi|um|uma|a|o|com|certeza|sem|dúvida|duvida|sim|oi|olá|ola|bom dia|boa tarde|boa noite|pra|para|mim|vocês|voces)[^[:alnum:]]+)*)'
      || '(10|[0-9]|zero|dois|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)(?![[:alnum:]])(?![:/.][0-9])'
      || '(?!\s*(?:h|hs|horas?|min|minutos?|dias?|semanas?|m[eê]s|meses|anos?|reais|real|mil|unidades?|un|pessoas?|pe[cç]as?|caixas?|itens|item|vezes|x|%|kg|g|km|m|cm)\M)'
      || '(.*)$', 'i') AS m FROM limpo
  )
  SELECT CASE lower(m[1])
           WHEN 'zero' THEN 0 WHEN 'dois' THEN 2 WHEN 'tres' THEN 3 WHEN 'três' THEN 3 WHEN 'quatro' THEN 4
           WHEN 'cinco' THEN 5 WHEN 'seis' THEN 6 WHEN 'sete' THEN 7 WHEN 'oito' THEN 8 WHEN 'nove' THEN 9 WHEN 'dez' THEN 10
           ELSE m[1]::integer END,
         -- O que vem depois do número é o comentário, se tiver conteúdo.
         NULLIF(CASE WHEN length(regexp_replace(m[2], '[^[:alpha:]]', '', 'g')) >= 3
                     THEN btrim(regexp_replace(m[2], '^[^[:alnum:]]+', '')) END, '')
    FROM achado WHERE m IS NOT NULL;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='nota_da_pesquisa'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.notification_template_padrao(p_event text)
 RETURNS TABLE(title_template text, body_template text, email_subject text, email_html text, whatsapp_text text)
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT
    '{{title}}'::text,
    '{{body}}'::text,
    '{{title}}'::text,
    '<p>Olá, {{user.first_name}}.</p><p>{{body}}</p><p><a href="{{link}}">Abrir no CRM</a></p>'::text,
    ('*{{title}}*' || E'\n' || '{{body}}' || E'\n' || '{{link}}')::text
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='notification_template_padrao'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.notify_agent_at_capacity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_max integer; v_count integer; v_name text;
BEGIN
  IF NEW.assigned_to IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN RETURN NEW; END IF;

  SELECT d.max_conversations_per_agent INTO v_max
  FROM public.channel_distribution_configs d
  WHERE d.org_id = NEW.org_id AND d.channel = NEW.channel;

  IF v_max IS NULL THEN RETURN NEW; END IF;

  SELECT count(*) INTO v_count FROM public.conversations c
  WHERE c.org_id = NEW.org_id AND c.assigned_to = NEW.assigned_to
    AND c.channel = NEW.channel AND c.status <> 'closed';

  IF v_count = v_max THEN
    SELECT full_name INTO v_name FROM public.profiles WHERE id = NEW.assigned_to;
    PERFORM public.notify_org_admins(
      NEW.org_id, 'agente_no_limite', 'Agente no limite',
      format('%s atingiu %s conversas em %s.', COALESCE(v_name,'Um agente'), v_max, NEW.channel),
      'conversation', NEW.id
    );
  END IF;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='notify_agent_at_capacity'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.notify_due_tasks()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r RECORD; v_total INTEGER := 0;
BEGIN
  FOR r IN
    SELECT a.id, a.org_id, a.user_id, a.title, a.due_date FROM activities a
    WHERE a.type = 'task' AND a.completed_at IS NULL AND a.user_id IS NOT NULL
      AND a.due_date BETWEEN now() AND now() + interval '24 hours'
      AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.entity_id = a.id AND n.type = 'tarefa_vencendo')
  LOOP
    PERFORM create_notification(r.org_id, r.user_id, 'tarefa_vencendo', 'Tarefa vence em breve',
      '"' || r.title || '" vence ' || to_char(r.due_date AT TIME ZONE 'America/Sao_Paulo', 'DD/MM "às" HH24:MI') || '.', 'activity', r.id);
    v_total := v_total + 1;
  END LOOP;
  RETURN v_total;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='notify_due_tasks'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.notify_org_admins(p_org uuid, p_event_type text, p_title text, p_body text, p_entity_type text, p_entity_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record;
begin
  for r in
    select p.id from profiles p join user_roles ur on ur.user_id = p.id
    where p.org_id = p_org and p.is_active and ur.role = 'admin'
  loop
    perform create_notification(p_org, r.id, p_event_type, p_title, p_body, p_entity_type, p_entity_id);
  end loop;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='notify_org_admins'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.notify_stale_conversations()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r record; v_sent integer := 0;
BEGIN
  FOR r IN
    SELECT c.id, c.org_id, c.channel, c.assigned_to, c.last_message_at,
           COALESCE(d.offline_timeout_minutes, m.offline_timeout_minutes, 30) AS limite
    FROM public.conversations c
    LEFT JOIN public.channel_distribution_configs d
      ON d.org_id = c.org_id AND d.channel = c.channel
    LEFT JOIN public.messaging_config m ON m.org_id = c.org_id
    WHERE c.status <> 'closed'
      AND c.last_message_at IS NOT NULL
      AND (
        SELECT cm.direction FROM public.conversation_messages cm
        WHERE cm.conversation_id = c.id ORDER BY cm.sent_at DESC LIMIT 1
      ) = 'inbound'
      AND c.last_message_at < now() - make_interval(
        mins => COALESCE(d.offline_timeout_minutes, m.offline_timeout_minutes, 30)
      )
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.org_id = r.org_id AND n.type = 'conversa_sem_resposta'
        AND n.entity_id = r.id AND n.created_at > r.last_message_at
    ) THEN CONTINUE; END IF;

    IF r.assigned_to IS NOT NULL THEN
      PERFORM public.create_notification(
        r.org_id, r.assigned_to, 'conversa_sem_resposta', 'Conversa sem resposta',
        format('Uma conversa em %s está sem resposta há mais de %s min.', r.channel, r.limite),
        'conversation', r.id);
    ELSE
      PERFORM public.notify_org_admins(
        r.org_id, 'conversa_sem_resposta', 'Conversa sem resposta',
        format('Uma conversa em %s, sem agente, está parada há mais de %s min.', r.channel, r.limite),
        'conversation', r.id);
    END IF;

    v_sent := v_sent + 1;
  END LOOP;
  RETURN v_sent;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='notify_stale_conversations'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.notify_unassigned_conversation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_mode text;
BEGIN
  IF NEW.assigned_to IS NOT NULL THEN RETURN NEW; END IF;

  SELECT COALESCE(
    (SELECT d.distribution_mode::text FROM public.channel_distribution_configs d
      WHERE d.org_id = NEW.org_id AND d.channel = NEW.channel),
    (SELECT m.distribution_mode::text FROM public.messaging_config m WHERE m.org_id = NEW.org_id)
  ) INTO v_mode;

  IF v_mode IS DISTINCT FROM 'round_robin' THEN RETURN NEW; END IF;

  PERFORM public.notify_org_admins(
    NEW.org_id, 'conversa_sem_agente', 'Conversa sem agente',
    format('Nova conversa em %s entrou sem agente disponível.', NEW.channel),
    'conversation', NEW.id
  );
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='notify_unassigned_conversation'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.org_admin(_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.user_belongs_to_org(_org) AND public.has_role(auth.uid(), 'admin'::app_role);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='org_admin'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.origem_e_so_o_canal(p_source text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT lower(btrim(COALESCE(p_source, ''))) = ANY (ARRAY[
    '', 'whatsapp', 'instagram', 'messenger', 'facebook', 'telegram', 'tiktok', 'twitter', 'bluesky', 'reddit',
    'linkedin', 'line', 'wechat', 'imessage', 'sms', 'email', 'voice'
  ]);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='origem_e_so_o_canal'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.palavras_da_busca(p_busca text)
 RETURNS TABLE(palavras text[], tem_telefone boolean)
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(array_agg('%' || replace(replace(replace(x.palavra, '\', '\\'), '%', '\%'), '_', '\_') || '%'), '{}'),
         COALESCE(bool_or(x.inteiro), false)
    FROM (
      SELECT CASE WHEN y.numero IS NULL THEN y.p
                  WHEN y.numero ~ '^9[6-9][0-9]{7}$' THEN right(y.numero, 8)
                  ELSE COALESCE(public.telefone_chave(y.numero), y.numero) END AS palavra,
             length(y.numero) >= 8 AS inteiro
        FROM (
          SELECT p, CASE WHEN p ~ '[0-9]' AND p ~ '^[0-9()+.-]+$' THEN regexp_replace(p, '[^0-9]', '', 'g') END AS numero
            FROM regexp_split_to_table(public.sem_acento(left(p_busca, 120)), '\s+') AS p
        ) y
    ) x
   WHERE x.palavra <> '';
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='palavras_da_busca'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.passar_contatos(p_contatos uuid[], p_para uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org uuid := public.current_org_id();
  v_equipe uuid[] := public.equipe_que_vejo();
  v_toda boolean := public.ve_a_empresa_toda();
  v_quantos integer;
BEGIN
  IF v_org IS NULL OR (NOT v_toda AND public.sou_vendedor()) THEN
    RAISE EXCEPTION 'Só o gerente, o diretor ou um administrador passa vários clientes de uma vez.' USING ERRCODE = '42501';
  END IF;
  IF p_para IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_para AND p.org_id = v_org AND p.is_active AND p.is_approved
  ) THEN
    RAISE EXCEPTION 'Escolha uma pessoa ativa da equipe.' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('app.carteira_sem_avisos', '1', true);
  UPDATE public.contacts c SET owner_id = p_para, updated_at = now()
   WHERE c.org_id = v_org AND c.id = ANY (p_contatos) AND c.merged_into_id IS NULL
     AND c.owner_id IS DISTINCT FROM p_para
     AND (v_toda OR c.owner_id IS NULL OR c.owner_id = ANY (v_equipe));
  GET DIAGNOSTICS v_quantos = ROW_COUNT;
  PERFORM set_config('app.carteira_sem_avisos', '', true);

  IF v_quantos > 0 AND p_para IS NOT NULL AND p_para IS DISTINCT FROM auth.uid() THEN
    PERFORM public.create_notification(v_org, p_para, 'lead_atribuido',
      CASE WHEN v_quantos = 1 THEN 'Você recebeu um cliente' ELSE format('Você recebeu %s clientes', v_quantos) END,
      'Veja em Contatos, no seu nome.', NULL, NULL);
  END IF;
  RETURN v_quantos;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='passar_contatos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.passar_conversa(p_conversa uuid, p_para uuid, p_com_o_cliente boolean DEFAULT false, p_tirar_da_ia boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v record;
  v_equipe uuid[] := public.equipe_que_vejo();
  v_toda boolean := public.ve_a_empresa_toda();
  v_leva_o_cliente boolean;
  v_antes text := COALESCE(current_setting('app.carteira_sem_avisos', true), '');
BEGIN
  SELECT v1.id, v1.org_id, v1.contact_id, v1.assigned_to, c.owner_id AS dono INTO v
    FROM public.conversations v1 LEFT JOIN public.contacts c ON c.id = v1.contact_id
   WHERE v1.id = p_conversa AND v1.org_id = public.current_org_id();
  IF NOT FOUND OR NOT (v_toda OR p_conversa IN (SELECT public.conversas_que_vejo())) THEN
    RAISE EXCEPTION 'Não achei essa conversa na sua carteira.' USING ERRCODE = 'P0001';
  END IF;
  IF p_para IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_para AND p.org_id = v.org_id AND p.is_active AND p.is_approved
  ) THEN
    RAISE EXCEPTION 'Escolha uma pessoa ativa da equipe.' USING ERRCODE = 'P0001';
  END IF;

  -- O cliente vai junto quando pedido, na volta para a fila ou quando não é de ninguém.
  v_leva_o_cliente := v.contact_id IS NOT NULL AND v.dono IS DISTINCT FROM p_para
    AND (p_com_o_cliente OR p_para IS NULL) AND (v_toda OR v.dono IS NULL OR v.dono = ANY (v_equipe));
  -- A conversa vai antes: ela pode estar com um colega, e quem passa só mexe nela enquanto o
  -- cliente é dele. Quem recebe os dois ganha um aviso só, o do cliente.
  PERFORM set_config('app.carteira_sem_avisos', CASE WHEN v_leva_o_cliente THEN '1' ELSE v_antes END, true);
  UPDATE public.conversations
     SET assigned_to = p_para, status = CASE WHEN p_tirar_da_ia THEN 'human_takeover' ELSE status END, updated_at = now()
   WHERE id = p_conversa;
  PERFORM set_config('app.carteira_sem_avisos', v_antes, true);
  IF v_leva_o_cliente THEN
    UPDATE public.contacts SET owner_id = p_para, updated_at = now() WHERE id = v.contact_id;
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='passar_conversa'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.passar_para_a_equipe(p_conversa uuid, p_motivo text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_passou boolean;
BEGIN
  PERFORM set_config('flow.motivo_da_transferencia', COALESCE(p_motivo, ''), true);
  UPDATE public.conversations SET status = 'human_takeover', updated_at = now()
   WHERE id = p_conversa AND status = 'ai_active';
  v_passou := FOUND;
  PERFORM set_config('flow.motivo_da_transferencia', '', true);
  RETURN v_passou;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='passar_para_a_equipe'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.pegar_conexoes_para_sincronizar(_limite integer DEFAULT 3, _ferramenta_id uuid DEFAULT NULL::uuid, _trava_segundos integer DEFAULT 180)
 RETURNS SETOF ferramentas_da_empresa
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if _limite is null or _limite < 1 or _limite > 20 then
    raise exception 'pegar_conexoes_para_sincronizar: _limite precisa ficar entre 1 e 20 (recebido: %).', coalesce(_limite::text, 'nulo')
      using errcode = '22023';
  end if;
  if _trava_segundos is null or _trava_segundos < 10 or _trava_segundos > 900 then
    raise exception 'pegar_conexoes_para_sincronizar: _trava_segundos precisa ficar entre 10 e 900 (recebido: %).', coalesce(_trava_segundos::text, 'nulo')
      using errcode = '22023';
  end if;

  -- Uma instrução só: escolhe e trava as linhas (as que outra rodada já
  -- travou ficam de fora pelo skip locked), marca a trava e a cerca e devolve
  -- as linhas na mesma ordem da escolha (a ordem usa a tentativa anterior,
  -- que o update troca). Entre as vencidas, a que nunca foi tentada vem antes,
  -- depois a de tentativa mais antiga, qualquer que seja a sincronizada_em:
  -- as conexões que param no meio se revezam com todas as outras e não
  -- prendem a fila.
  return query
  with escolhidas as (
    select c.id, c.sincronizando_ate as tentativa_anterior
      from public.ferramentas_da_empresa c
     where c.status = 'conectada'
       and c.segredo is not null
       and jsonb_typeof(c.liberacoes -> 'ver') = 'array'
       and c.liberacoes -> 'ver' <> '[]'::jsonb
       and (c.sincronizando_ate is null or c.sincronizando_ate < now())
       and (
         (_ferramenta_id is null
           and (c.sincronizada_em is null or c.sincronizada_em < now() - interval '55 minutes'))
         or c.id = _ferramenta_id
       )
     order by c.sincronizando_ate nulls first, c.sincronizada_em nulls first, c.created_at, c.id
     limit _limite
     for update skip locked
  ),
  pegas as (
    update public.ferramentas_da_empresa f
       set sincronizando_ate = now() + _trava_segundos * interval '1 second',
           sincronizando_por = gen_random_uuid()
      from escolhidas e
     where f.id = e.id
    returning f as linha, e.tentativa_anterior
  )
  select (p.linha).*
    from pegas p
   order by p.tentativa_anterior nulls first, (p.linha).sincronizada_em nulls first, (p.linha).created_at, (p.linha).id;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='pegar_conexoes_para_sincronizar'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.pick_agent_for_channel(p_org uuid, p_channel text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_mode  text;
  v_max   integer;
  v_agent uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = p_org AND o.distribuicao_leads = 'gestor') THEN
    RETURN NULL;
  END IF;

  SELECT d.distribution_mode::text, d.max_conversations_per_agent
    INTO v_mode, v_max
  FROM public.channel_distribution_configs d
  WHERE d.org_id = p_org AND d.channel = p_channel;

  -- Sem config específica do canal: usa o modo global da org.
  IF v_mode IS NULL THEN
    SELECT m.distribution_mode::text INTO v_mode
    FROM public.messaging_config m
    WHERE m.org_id = p_org;
  END IF;

  IF v_mode IS DISTINCT FROM 'round_robin' THEN
    RETURN NULL;
  END IF;

  SELECT p.id INTO v_agent
  FROM public.profiles p
  WHERE p.org_id = p_org
    AND p.is_active
    AND p.is_approved
    AND (
      COALESCE(array_length(p.assigned_channels, 1), 0) = 0
      OR p_channel = ANY(p.assigned_channels)
    )
    -- Teto por canal: agente lotado sai da disputa.
    AND (
      v_max IS NULL
      OR (
        SELECT count(*) FROM public.conversations c
        WHERE c.org_id = p_org
          AND c.assigned_to = p.id
          AND c.channel = p_channel
          AND c.status <> 'closed'
      ) < v_max
    )
  ORDER BY (
    SELECT count(*) FROM public.conversations c
    WHERE c.org_id = p_org AND c.assigned_to = p.id AND c.status <> 'closed'
  ) ASC, p.created_at ASC
  LIMIT 1;

  RETURN v_agent;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='pick_agent_for_channel'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.pick_lead_scoring_rule(p_org uuid, p_event text, p_channel text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.points
  FROM public.lead_scoring_rules r
  WHERE r.org_id = p_org AND r.event_type = p_event AND r.is_active
    AND (r.channel IS NULL OR r.channel = p_channel)
  ORDER BY (r.channel IS NULL), r.created_at DESC
  LIMIT 1;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='pick_lead_scoring_rule'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.pontuar_contato()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- A carga de outro sistema traz o que já aconteceu: somar agora poria o cliente antigo no topo.
  IF public.escrita_da_sincronizacao() THEN
    RETURN NULL;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.contacts c
    WHERE c.id = NEW.contact_id AND c.org_id = NEW.org_id AND c.is_demo IS NOT TRUE
  ) THEN
    PERFORM public.apply_lead_score(NEW.org_id, NEW.contact_id, TG_ARGV[0]);
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Sem os pontos, o negócio, a reunião e o envio entram do mesmo jeito.
  RAISE WARNING 'pontos de % não gravados: %', TG_ARGV[0], SQLERRM;
  RETURN NULL;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='pontuar_contato'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Chamadas internas (triggers/service role sem JWT) passam direto.
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::app_role) THEN
    RETURN NEW;
  END IF;

  IF NEW.crm_role IS DISTINCT FROM OLD.crm_role
     OR NEW.is_approved IS DISTINCT FROM OLD.is_approved
     OR NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.org_id IS DISTINCT FROM OLD.org_id
     OR NEW.manager_id IS DISTINCT FROM OLD.manager_id
     OR NEW.assigned_channels IS DISTINCT FROM OLD.assigned_channels THEN
    RAISE EXCEPTION 'Apenas administradores podem alterar campos de permissão do perfil';
  END IF;

  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='prevent_profile_privilege_escalation'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.proximo_do_rodizio(p_org uuid, p_canal text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_vendedor uuid;
BEGIN
  -- Um lead por vez em cada empresa: dois ao mesmo tempo não leem a mesma vez.
  PERFORM pg_advisory_xact_lock(hashtext('rodizio_de_leads'), hashtext(p_org::text));

  SELECT p.id INTO v_vendedor
    FROM public.profiles p
    LEFT JOIN public.rodizio_de_leads_vez v ON v.user_id = p.id
   WHERE p.org_id = p_org AND p.is_active AND p.is_approved
     AND (p.crm_role = 'agente'
          OR (p.crm_role IS NULL AND NOT public.has_role(p.id, 'admin'::public.app_role)))
     AND (p_canal IS NULL
          OR COALESCE(array_length(p.assigned_channels, 1), 0) = 0
          OR p_canal = ANY (p.assigned_channels))
   ORDER BY v.ultima_em ASC NULLS FIRST, p.created_at ASC
   LIMIT 1;

  IF v_vendedor IS NOT NULL THEN
    INSERT INTO public.rodizio_de_leads_vez (user_id, org_id, ultima_em)
    VALUES (v_vendedor, p_org, clock_timestamp())
    ON CONFLICT (user_id) DO UPDATE SET ultima_em = EXCLUDED.ultima_em, org_id = EXCLUDED.org_id;
  END IF;
  RETURN v_vendedor;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='proximo_do_rodizio'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.publico_da_campanha(p_canal text, p_tag uuid DEFAULT NULL::uuid)
 RETURNS TABLE(contato uuid, destino text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT DISTINCT ON (COALESCE(telefone_chave(x.destino), x.destino)) x.id, x.destino
    FROM (
      SELECT k.id, k.created_at,
             CASE WHEN p_canal = 'whatsapp' THEN NULLIF(btrim(k.whatsapp_phone), '')
                  WHEN k.custom_fields->>'channel' = p_canal THEN NULLIF(k.custom_fields->>'channel_contact_id', '') END AS destino
        FROM contacts k
       WHERE k.org_id = (SELECT current_org_id()) AND k.merged_into_id IS NULL AND NOT k.is_demo AND COALESCE(k.is_active, true)
         AND (p_tag IS NULL OR EXISTS (SELECT 1 FROM contact_tags t WHERE t.contact_id = k.id AND t.tag_id = p_tag))) x
   WHERE x.destino IS NOT NULL
   ORDER BY COALESCE(telefone_chave(x.destino), x.destino), x.created_at, x.id;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='publico_da_campanha'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.quem_espera_a_ia(p_limite integer DEFAULT 100)
 RETURNS TABLE(conversa uuid, org uuid, contato uuid, negocio uuid, motivo text, desde timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT c.id, c.org_id, c.contact_id, c.deal_id,
    CASE
      WHEN NOT public.ia_atende(c.org_id, c.channel_account_id) THEN 'A IA está desligada neste canal.'
      WHEN enviadas.falhou THEN 'A resposta da IA não foi entregue.'
      WHEN NOT recebidas.tem_texto THEN 'O cliente mandou um arquivo ou um áudio que a IA não consegue ler.'
      -- Na Meta e no Zernio, texto livre só entra até 24 horas depois da mensagem dele.
      WHEN c.provider <> 'evolution' AND recebidas.ultima < now() - interval '23 hours 30 minutes'
        OR c.aguardando_desde < now() - interval '70 hours' THEN 'A IA não conseguiu responder a tempo.'
    END AS motivo,
    c.aguardando_desde
  FROM public.conversations c
  JOIN public.ai_messaging_config g ON g.org_id = c.org_id
  CROSS JOIN LATERAL (
    SELECT max(m.sent_at) AS ultima, bool_or(btrim(COALESCE(m.content, '')) <> '') AS tem_texto
      FROM public.conversation_messages m
     WHERE m.conversation_id = c.id AND m.direction = 'inbound' AND m.sent_at >= c.aguardando_desde) recebidas
  CROSS JOIN LATERAL (
    SELECT EXISTS (SELECT 1 FROM public.conversation_messages m
     WHERE m.conversation_id = c.id AND m.direction = 'outbound' AND m.status = 'failed' AND m.sent_at >= c.aguardando_desde) AS falhou) enviadas
  WHERE c.status = 'ai_active' AND NOT COALESCE(c.is_demo, false)
    -- A resposta normal sai em segundos: três minutos é sinal de que não veio.
    AND c.aguardando_desde BETWEEN greatest(g.retomada_desde, now() - interval '72 hours') AND now() - interval '3 minutes'
    AND recebidas.ultima < now() - interval '1 minute'
  -- Quem vai para a equipe vem antes: fora do horário, os outros só esperam abrir.
  ORDER BY motivo NULLS LAST, c.aguardando_desde
  LIMIT p_limite;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='quem_espera_a_ia'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.realizado_das_metas_do_time(p_metas uuid[])
 RETURNS TABLE(meta_id uuid, realizado numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org uuid := public.current_org_id();
  m record;
  v_de timestamptz;
  v_ate timestamptz;
  v_funil text;
  v_origem text;
  v_ganhos numeric;
  v_soma numeric;
  v_acima numeric;
  v_perdidos numeric;
  v_criados numeric;
  v_leads numeric;
  v_viraram numeric;
BEGIN
  FOR m IN
    SELECT g.id, g.goal_type, g.period_start, g.period_end, COALESCE(g.filters, '{}'::jsonb) AS filtros
      FROM public.sales_goals g
     WHERE g.id = ANY (p_metas) AND g.org_id = v_org AND g.assign_type = 'team'
  LOOP
    -- O dia da meta é o do calendário de Brasília; o fim entra inteiro.
    v_de := m.period_start::timestamp AT TIME ZONE 'America/Sao_Paulo';
    v_ate := (m.period_end + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo';
    v_funil := NULLIF(m.filtros ->> 'pipeline_id', '');
    v_origem := NULLIF(m.filtros ->> 'origem', '');
    meta_id := m.id;
    realizado := NULL;

    IF m.goal_type IN ('revenue', 'deals', 'deals_created', 'avg_ticket', 'min_deal_value', 'conversion_rate') THEN
      SELECT count(*) FILTER (WHERE f.ganho), COALESCE(sum(f.value) FILTER (WHERE f.ganho), 0),
             count(*) FILTER (WHERE f.ganho AND COALESCE(f.value, 0) >= COALESCE((m.filtros ->> 'valor_minimo')::numeric, 0)),
             count(*) FILTER (WHERE f.perdido), count(*) FILTER (WHERE f.criado)
        INTO v_ganhos, v_soma, v_acima, v_perdidos, v_criados
        FROM (
          SELECT d.value,
                 d.status::text = 'won' AND d.closed_at >= v_de AND d.closed_at < v_ate AS ganho,
                 d.status::text = 'lost' AND d.closed_at >= v_de AND d.closed_at < v_ate AS perdido,
                 d.created_at >= v_de AND d.created_at < v_ate AS criado
            FROM public.deals d
            LEFT JOIN public.pipeline_stages e ON e.id = d.stage_id
            LEFT JOIN public.contacts c ON c.id = d.contact_id
           WHERE d.org_id = v_org
             AND (d.created_at >= v_de OR d.closed_at >= v_de)
             AND (v_funil IS NULL OR e.pipeline_id::text = v_funil)
             AND (v_origem IS NULL OR c.source = v_origem)
        ) f;
      realizado := CASE m.goal_type
        WHEN 'revenue' THEN v_soma
        WHEN 'deals' THEN v_ganhos
        WHEN 'deals_created' THEN v_criados
        WHEN 'min_deal_value' THEN v_acima
        WHEN 'avg_ticket' THEN round(v_soma / NULLIF(v_ganhos, 0), 2)
        ELSE round(100 * v_ganhos / NULLIF(v_ganhos + v_perdidos, 0), 1)
      END;
    ELSIF m.goal_type IN ('contacts', 'lead_to_deal') THEN
      SELECT count(*), count(*) FILTER (WHERE EXISTS (
               SELECT 1 FROM public.deals d LEFT JOIN public.pipeline_stages e ON e.id = d.stage_id
                WHERE d.contact_id = c.id
                  AND (v_funil IS NULL OR e.pipeline_id::text = v_funil)))
        INTO v_leads, v_viraram
        FROM public.contacts c
       WHERE c.org_id = v_org AND c.merged_into_id IS NULL
         AND c.created_at >= v_de AND c.created_at < v_ate
         AND (v_origem IS NULL OR c.source = v_origem);
      realizado := CASE m.goal_type WHEN 'contacts' THEN v_leads ELSE round(100 * v_viraram / NULLIF(v_leads, 0), 1) END;
    ELSIF m.goal_type = 'activities' THEN
      SELECT count(*) INTO realizado
        FROM public.activities a
       WHERE a.org_id = v_org AND a.type::text <> 'stage_change'
         AND a.created_at >= v_de AND a.created_at < v_ate
         AND a.type::text = ANY (CASE
               WHEN jsonb_typeof(m.filtros -> 'tipos_atividade') = 'array' AND jsonb_array_length(m.filtros -> 'tipos_atividade') > 0
                 THEN ARRAY(SELECT jsonb_array_elements_text(m.filtros -> 'tipos_atividade'))
               ELSE ARRAY['call', 'meeting', 'email', 'task'] END);
    ELSIF m.goal_type = 'avg_response_time' THEN
      SELECT round(avg(v.first_response_minutes)::numeric / 60, 2) INTO realizado
        FROM public.conversations v
       WHERE v.org_id = v_org AND v.first_response_minutes IS NOT NULL
         AND v.created_at >= v_de AND v.created_at < v_ate;
    END IF;
    RETURN NEXT;
  END LOOP;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='realizado_das_metas_do_time'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.record_conversation_resolution()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_config record;
BEGIN
  IF NEW.status = 'closed' AND OLD.status IS DISTINCT FROM 'closed' THEN
    NEW.resolved_at := now();

    SELECT resolution_hours, active_channels, is_active
    INTO v_config
    FROM public.sla_configs
    WHERE org_id = NEW.org_id;

    IF FOUND
       AND COALESCE(v_config.is_active, false)
       AND NEW.channel = ANY (COALESCE(v_config.active_channels, ARRAY['whatsapp']))
       AND now() > NEW.created_at + make_interval(hours => v_config.resolution_hours) THEN
      NEW.sla_breached := true;
    END IF;
  ELSIF NEW.status IS DISTINCT FROM 'closed' AND OLD.status = 'closed' THEN
    NEW.resolved_at := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='record_conversation_resolution'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.record_first_response()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_conv     record;
  v_config   record;
  v_minutes  integer;
  v_breached boolean := false;
BEGIN
  IF NEW.direction <> 'outbound' OR COALESCE(NEW.is_internal_note, false) OR NEW.status = 'failed'
     OR NEW.origem IN ('campanha', 'lembrete', 'automacao') OR current_setting('flow.saudacao_automatica', true) = 'sim' THEN
    RETURN NEW;
  END IF;

  SELECT id, org_id, channel, status, created_at, first_response_at, import_id
  INTO v_conv
  FROM public.conversations
  WHERE id = NEW.conversation_id
  FOR UPDATE;

  -- Histórico importado não é atendimento vivo: fora do SLA.
  IF v_conv.id IS NULL OR v_conv.first_response_at IS NOT NULL OR v_conv.import_id IS NOT NULL OR v_conv.status = 'closed' THEN
    RETURN NEW;
  END IF;

  v_minutes := GREATEST(0, floor(extract(epoch FROM (now() - v_conv.created_at)) / 60)::integer);

  SELECT first_response_minutes, active_channels, is_active
  INTO v_config
  FROM public.sla_configs
  WHERE org_id = v_conv.org_id;

  IF FOUND
     AND COALESCE(v_config.is_active, false)
     AND v_conv.channel = ANY (COALESCE(v_config.active_channels, ARRAY['whatsapp']))
     AND v_minutes > v_config.first_response_minutes THEN
    v_breached := true;
  END IF;

  UPDATE public.conversations
  SET first_response_at = now(),
      first_response_minutes = v_minutes,
      sla_breached = sla_breached OR v_breached
  WHERE id = v_conv.id;

  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='record_first_response'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_app_url(p_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
DECLARE v_id UUID;
BEGIN
  PERFORM public.exigir_instalacao();
  IF p_url IS NULL OR p_url !~ '^https?://' OR p_url ~ 'localhost|127\.0\.0\.1' THEN RETURN; END IF;
  SELECT id INTO v_id FROM vault.secrets WHERE name = 'app_url';
  IF v_id IS NULL THEN
    PERFORM vault.create_secret(p_url, 'app_url', 'Origem do app publicado, para links em e-mails e mensagens');
  ELSE
    PERFORM vault.update_secret(v_id, p_url);
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_app_url'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_enviada_por_fora(p_conversa uuid, p_ids text[], p_tipo text, p_texto text, p_previa text, p_origem text, p_quando timestamp with time zone, p_de_pessoa boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_conversa public.conversations%ROWTYPE;
  v_mensagem uuid;
  v_quando timestamptz := LEAST(COALESCE(p_quando, now()), now());
  v_automatica boolean;
  v_mais_nova boolean;
  v_assume boolean;
BEGIN
  SELECT * INTO v_conversa FROM public.conversations WHERE id = p_conversa FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('acao', 'sem_conversa'); END IF;

  IF EXISTS (SELECT 1 FROM public.envios_do_crm e WHERE e.provider_message_id = ANY (p_ids)) THEN
    RETURN jsonb_build_object('acao', 'do_crm');
  END IF;
  IF EXISTS (SELECT 1 FROM public.conversation_messages m WHERE m.provider_message_id = ANY (p_ids)) THEN
    RETURN jsonb_build_object('acao', 'repetida');
  END IF;

  -- Envio do CRM que ficou sem o id, porque a resposta do provedor não veio (e por
  -- isso pode estar como falho): este aviso prova que ele saiu.
  IF p_origem IS DISTINCT FROM 'celular' THEN
    UPDATE public.conversation_messages m
       SET provider_message_id = p_ids[1], erro_do_envio = NULL,
           status = CASE m.status WHEN 'failed' THEN 'sent' ELSE m.status END
     WHERE m.id = (
       SELECT x.id FROM public.conversation_messages x
        WHERE x.conversation_id = p_conversa AND x.direction = 'outbound' AND x.origem IS NULL
          AND x.provider_message_id IS NULL AND NOT x.is_internal_note AND x.type = p_tipo
          AND (p_tipo <> 'text' OR btrim(COALESCE(x.content, '')) = btrim(COALESCE(p_texto, '')))
          AND x.sent_at > now() - interval '2 minutes'
        ORDER BY x.sent_at LIMIT 1)
    RETURNING m.id INTO v_mensagem;
    IF v_mensagem IS NOT NULL THEN
      -- Enquanto constava como falha, ela não aparecia na lista de conversas.
      UPDATE public.conversations c SET last_message_at = v_quando, last_message_preview = p_previa, updated_at = now()
       WHERE c.id = p_conversa AND (c.last_message_at IS NULL OR c.last_message_at <= v_quando);
      RETURN jsonb_build_object('acao', 'completada', 'mensagem_id', v_mensagem);
    END IF;
  END IF;

  -- Saudação e aviso de ausência do WhatsApp Business saem sozinhos, segundos
  -- depois da mensagem do cliente. Entram na conversa, mas a IA continua nela.
  v_automatica := EXISTS (
    SELECT 1 FROM public.conversation_messages m
     WHERE m.conversation_id = p_conversa AND m.direction = 'inbound'
       AND m.sent_at BETWEEN v_quando - interval '5 seconds' AND v_quando);

  PERFORM set_config('flow.saudacao_automatica', CASE WHEN v_automatica THEN 'sim' ELSE '' END, true);
  INSERT INTO public.conversation_messages
    (conversation_id, org_id, direction, type, content, provider_message_id, status, origem, sent_at)
  VALUES (p_conversa, v_conversa.org_id, 'outbound', p_tipo, NULLIF(p_texto, ''), p_ids[1], 'sent', p_origem, v_quando)
  ON CONFLICT (provider_message_id) DO NOTHING
  RETURNING id INTO v_mensagem;
  PERFORM set_config('flow.saudacao_automatica', '', true);
  IF v_mensagem IS NULL THEN RETURN jsonb_build_object('acao', 'repetida'); END IF;

  -- O aviso pode chegar depois de o cliente responder: a prévia e as não lidas só
  -- mudam se esta for a mensagem mais nova.
  v_mais_nova := v_conversa.last_message_at IS NULL OR v_conversa.last_message_at <= v_quando;
  v_assume := p_de_pessoa AND NOT v_automatica AND v_conversa.status = 'ai_active';
  -- Quem respondeu já sabe que assumiu: sem o aviso de transferência da IA.
  IF v_assume THEN PERFORM set_config('flow.respondida_por_fora', 'sim', true); END IF;
  UPDATE public.conversations c SET
    last_message_at = CASE WHEN v_mais_nova THEN v_quando ELSE c.last_message_at END,
    last_message_preview = CASE WHEN v_mais_nova THEN p_previa ELSE c.last_message_preview END,
    unread_count = CASE WHEN v_mais_nova AND p_de_pessoa AND NOT v_automatica THEN 0 ELSE c.unread_count END,
    status = CASE WHEN v_assume THEN 'human_takeover'::public.conversation_status ELSE c.status END,
    updated_at = now()
  WHERE c.id = p_conversa;
  IF v_assume THEN PERFORM set_config('flow.respondida_por_fora', '', true); END IF;

  RETURN jsonb_build_object('acao', 'gravada', 'mensagem_id', v_mensagem, 'saiu_da_ia', v_assume);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_enviada_por_fora'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_envio_do_crm(p_org uuid, p_ids text[])
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  -- O aviso do provedor chega em segundos: três dias de guarda sobram.
  DELETE FROM public.envios_do_crm WHERE enviado_em < now() - interval '3 days';
  INSERT INTO public.envios_do_crm (provider_message_id, org_id)
  SELECT DISTINCT i, p_org FROM unnest(p_ids) AS i WHERE COALESCE(i, '') <> ''
  ON CONFLICT (provider_message_id) DO NOTHING;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_envio_do_crm'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_envio_formulario(p_form uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  UPDATE public.capture_forms SET submissions_count = submissions_count + 1, last_submission_at = now() WHERE id = p_form
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_envio_formulario'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_estado_do_canal(p_conta uuid, p_estado text, p_motivo text DEFAULT NULL::text, p_certo boolean DEFAULT true)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v public.channel_accounts%ROWTYPE;
  v_canal text;
BEGIN
  SELECT * INTO v FROM public.channel_accounts WHERE id = p_conta FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  IF p_estado = 'ok' THEN
    UPDATE public.channel_accounts SET provider_status = 'ok', provider_status_detail = NULL,
           provider_checked_at = now(), provider_down_since = NULL, provider_failures = 0
     WHERE id = p_conta;
    RETURN false;
  END IF;

  IF NOT p_certo AND v.provider_failures = 0 AND v.provider_status IS DISTINCT FROM 'desconectada' THEN
    UPDATE public.channel_accounts SET provider_failures = 1, provider_checked_at = now() WHERE id = p_conta;
    RETURN false;
  END IF;

  UPDATE public.channel_accounts SET provider_status = 'desconectada', provider_status_detail = p_motivo,
         provider_checked_at = now(), provider_down_since = COALESCE(v.provider_down_since, now()),
         provider_failures = v.provider_failures + 1
   WHERE id = p_conta;
  IF NOT v.is_active OR v.provider_status IS DISTINCT FROM 'ok' THEN RETURN false; END IF;

  v_canal := CASE v.channel WHEN 'whatsapp' THEN 'WhatsApp' WHEN 'tiktok' THEN 'TikTok' WHEN 'youtube' THEN 'YouTube'
                            WHEN 'twitter' THEN 'X' ELSE initcap(v.channel) END;
  PERFORM public.notify_org_admins(v.org_id, 'canal_desconectado', v_canal || ' desconectado',
    concat_ws(' ', format('O canal “%s” parou de receber e de enviar mensagens.', COALESCE(NULLIF(btrim(v.label), ''), v_canal)),
              p_motivo, 'Veja em Configurações > Canais.'),
    'channel_account', v.id);
  RETURN true;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_estado_do_canal'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_origem_do_contato(p_org uuid, p_contact uuid, p_campos jsonb, p_origem text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_origem jsonb := public.so_a_origem(p_campos);
BEGIN
  IF v_origem = '{}'::jsonb THEN RETURN false; END IF;

  UPDATE public.contacts SET
    custom_fields = COALESCE(custom_fields, '{}'::jsonb) || v_origem,
    source = CASE WHEN p_origem IS NOT NULL AND public.origem_e_so_o_canal(source) THEN p_origem ELSE source END
   WHERE id = p_contact AND org_id = p_org AND merged_into_id IS NULL
     AND public.so_a_origem(custom_fields) = '{}'::jsonb;
  IF NOT FOUND THEN RETURN false; END IF;

  -- O negócio que já estava aberto também passa a saber de onde veio.
  UPDATE public.deals SET custom_fields = COALESCE(custom_fields, '{}'::jsonb) || v_origem
   WHERE org_id = p_org AND contact_id = p_contact AND status = 'open'
     AND public.so_a_origem(custom_fields) = '{}'::jsonb;
  RETURN true;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_origem_do_contato'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_recebida(p_conversa uuid, p_id text, p_tipo text, p_texto text, p_previa text, p_quando timestamp with time zone, p_nova boolean DEFAULT false, p_anuncio jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v public.conversations%ROWTYPE;
  v_mensagem uuid;
  v_quando timestamptz := LEAST(COALESCE(p_quando, now()), now());
  v_mais_nova boolean;
  v_ia boolean;
  v_status public.conversation_status;
BEGIN
  SELECT * INTO v FROM public.conversations WHERE id = p_conversa FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('acao', 'sem_conversa'); END IF;

  INSERT INTO public.conversation_messages
    (conversation_id, org_id, direction, type, content, provider_message_id, status, sent_at, anuncio)
  VALUES (p_conversa, v.org_id, 'inbound', p_tipo, NULLIF(p_texto, ''), p_id, 'received', v_quando, p_anuncio)
  ON CONFLICT (provider_message_id) DO NOTHING
  RETURNING id INTO v_mensagem;
  IF v_mensagem IS NULL THEN RETURN jsonb_build_object('acao', 'repetida'); END IF;

  v_ia := public.ia_atende(v.org_id, v.channel_account_id);
  v_status := CASE
    -- Quem escreve numa conversa encerrada a reabre: antes ela seguia encerrada e
    -- ninguém respondia. A nota da pesquisa de satisfação não reabre.
    WHEN v.status = 'closed' AND EXISTS (
      SELECT 1 FROM public.nps_responses n WHERE n.conversation_id = p_conversa AND n.responded_at = now()) THEN 'closed'
    WHEN v.status = 'closed' THEN CASE WHEN v_ia THEN 'ai_active' ELSE 'human_takeover' END
    -- A IA foi desligada: a conversa vai para a equipe, em vez de ficar sem ninguém.
    WHEN v.status = 'ai_active' AND NOT v_ia THEN 'human_takeover'
    -- Conversa de antes de a IA ser ligada, que ninguém atendeu: a IA atende.
    WHEN v.status = 'human_takeover' AND v_ia AND v.ia_desde IS NULL AND v.assigned_to IS NULL AND v.first_response_at IS NULL THEN 'ai_active'
    ELSE v.status::text
  END::public.conversation_status;
  v_mais_nova := v.last_message_at IS NULL OR v.last_message_at <= v_quando;

  -- A troca para a equipe aqui não é uma transferência da IA: sem o aviso.
  PERFORM set_config('flow.respondida_por_fora', 'sim', true);
  UPDATE public.conversations c SET
    last_message_at = CASE WHEN v_mais_nova THEN v_quando ELSE c.last_message_at END,
    last_message_preview = CASE WHEN v_mais_nova THEN p_previa ELSE c.last_message_preview END,
    unread_count = COALESCE(c.unread_count, 0) + CASE WHEN p_nova THEN 0 ELSE 1 END,
    status = v_status,
    updated_at = now()
  WHERE c.id = p_conversa;
  PERFORM set_config('flow.respondida_por_fora', '', true);

  RETURN jsonb_build_object('acao', 'gravada', 'mensagem_id', v_mensagem, 'status', v_status);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_recebida'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_status_da_campanha(p_org uuid, p_ids text[], p_status text, p_motivo text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH mudou AS (
    UPDATE public.campaign_recipients r SET
      delivered_at = CASE WHEN p_status IN ('delivered', 'read') THEN COALESCE(r.delivered_at, now()) ELSE r.delivered_at END,
      read_at = CASE WHEN p_status = 'read' THEN COALESCE(r.read_at, now()) ELSE r.read_at END,
      status = CASE WHEN p_status = 'failed' THEN 'failed' ELSE r.status END,
      error_msg = CASE WHEN p_status = 'failed' THEN p_motivo ELSE r.error_msg END
    WHERE r.provider_message_id = ANY (p_ids) AND r.org_id = p_org AND r.status = 'sent' AND p_status IN ('delivered', 'read', 'failed')
    RETURNING r.campaign_id, r.status)
  UPDATE public.campaigns c SET sent_count = GREATEST(c.sent_count - f.quantas, 0)
    FROM (SELECT campaign_id, count(*) AS quantas FROM mudou WHERE status = 'failed' GROUP BY campaign_id) f
   WHERE c.id = f.campaign_id;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_status_da_campanha'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.registrar_url_do_projeto(p_url text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
DECLARE
  v_url text := rtrim(p_url, '/');
  v_id uuid;
  v_atual text;
BEGIN
  PERFORM public.exigir_instalacao();
  IF v_url IS DISTINCT FROM 'http://127.0.0.1:57421' THEN
    RAISE EXCEPTION 'URL de projeto inválida: %', p_url;
  END IF;
  SELECT id, decrypted_secret INTO v_id, v_atual
    FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
  IF v_id IS NULL THEN
    PERFORM vault.create_secret(v_url, 'project_url', 'Base das functions chamadas pelos agendamentos');
  ELSIF v_atual IS DISTINCT FROM v_url THEN
    PERFORM vault.update_secret(v_id, v_url);
  END IF;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='registrar_url_do_projeto'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.renderizar_modelo(p_template text, p_vars jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
DECLARE
  v_saida TEXT := COALESCE(p_template, '');
  v_chave TEXT;
  v_valor TEXT;
BEGIN
  FOR v_chave, v_valor IN SELECT key, value #>> '{}' FROM jsonb_each(COALESCE(p_vars, '{}'::jsonb)) LOOP
    v_saida := replace(v_saida, '{{' || v_chave || '}}', COALESCE(v_valor, ''));
  END LOOP;
  RETURN v_saida;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='renderizar_modelo'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.reorder_pipeline_stages(_pipeline_id uuid, _stage_ids uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total integer;
  v_iguais integer;
BEGIN
  SELECT count(*) INTO v_total FROM pipeline_stages WHERE pipeline_id = _pipeline_id;
  IF v_total = 0 THEN
    RAISE EXCEPTION 'Funil não encontrado.' USING ERRCODE = 'no_data_found';
  END IF;

  SELECT count(DISTINCT s.id) INTO v_iguais
    FROM pipeline_stages s
   WHERE s.pipeline_id = _pipeline_id AND s.id = ANY (_stage_ids);
  IF v_iguais <> v_total OR COALESCE(array_length(_stage_ids, 1), 0) <> v_total THEN
    RAISE EXCEPTION 'A lista de etapas não corresponde às etapas do funil.'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  UPDATE pipeline_stages s
     SET "order" = t.posicao - 1
    FROM unnest(_stage_ids) WITH ORDINALITY AS t(id, posicao)
   WHERE s.id = t.id AND s.pipeline_id = _pipeline_id;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='reorder_pipeline_stages'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.repassar_carteira(p_org uuid, p_de uuid, p_para uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_contatos integer;
  v_negocios integer;
  v_conversas integer;
  v_tarefas integer;
  v_empresas integer;
  v_reunioes integer := 0;
  v_reunioes_ficaram integer := 0;
  v_nome text;
  r record;
BEGIN
  IF p_de IS NULL OR p_de = p_para THEN
    RAISE EXCEPTION 'Escolha outra pessoa para receber a carteira.' USING ERRCODE = 'P0001';
  END IF;
  IF p_para IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.id = p_para AND p.org_id = p_org AND p.is_active AND p.is_approved
  ) THEN
    RAISE EXCEPTION 'Escolha uma pessoa ativa da equipe.' USING ERRCODE = 'P0001';
  END IF;

  PERFORM set_config('app.carteira_em_bloco', '1', true);
  PERFORM set_config('app.carteira_sem_avisos', '1', true);

  UPDATE public.contacts SET owner_id = p_para WHERE org_id = p_org AND owner_id = p_de;
  GET DIAGNOSTICS v_contatos = ROW_COUNT;
  UPDATE public.deals SET owner_id = p_para WHERE org_id = p_org AND owner_id = p_de AND status = 'open';
  GET DIAGNOSTICS v_negocios = ROW_COUNT;
  UPDATE public.conversations SET assigned_to = p_para WHERE org_id = p_org AND assigned_to = p_de;
  GET DIAGNOSTICS v_conversas = ROW_COUNT;
  UPDATE public.activities SET user_id = p_para
   WHERE org_id = p_org AND user_id = p_de AND type = 'task' AND completed_at IS NULL;
  GET DIAGNOSTICS v_tarefas = ROW_COUNT;
  UPDATE public.companies SET owner_id = p_para WHERE org_id = p_org AND owner_id = p_de;
  GET DIAGNOSTICS v_empresas = ROW_COUNT;
  UPDATE public.scheduling_policies SET default_owner_id = p_para WHERE org_id = p_org AND default_owner_id = p_de;

  -- Uma a uma: o banco recusa duas reuniões da mesma pessoa no mesmo horário.
  FOR r IN
    SELECT a.id FROM public.appointments a
     WHERE a.org_id = p_org AND a.owner_id = p_de AND a.status IN ('scheduled', 'confirmed') AND a.ends_at > now()
     ORDER BY a.starts_at
  LOOP
    BEGIN
      UPDATE public.appointments SET owner_id = p_para, updated_at = now() WHERE id = r.id;
      v_reunioes := v_reunioes + 1;
    EXCEPTION WHEN exclusion_violation THEN
      v_reunioes_ficaram := v_reunioes_ficaram + 1;
    END;
  END LOOP;

  PERFORM set_config('app.carteira_em_bloco', '', true);
  PERFORM set_config('app.carteira_sem_avisos', '', true);

  IF p_para IS NOT NULL AND (v_contatos + v_negocios + v_conversas) > 0 THEN
    SELECT full_name INTO v_nome FROM public.profiles WHERE id = p_de;
    PERFORM public.create_notification(p_org, p_para, 'lead_atribuido', 'Você recebeu uma carteira',
      format('Clientes de %s que agora são seus: %s. Negócios abertos: %s.', COALESCE(v_nome, 'um colega'), v_contatos, v_negocios),
      NULL, NULL);
  END IF;

  RETURN jsonb_build_object(
    'contatos', v_contatos, 'negocios', v_negocios, 'conversas', v_conversas, 'tarefas', v_tarefas,
    'empresas', v_empresas, 'reunioes', v_reunioes, 'reunioes_no_mesmo_horario', v_reunioes_ficaram);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='repassar_carteira'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.reservar_campanha(p_campanha uuid DEFAULT NULL::uuid)
 RETURNS SETOF campaigns
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  UPDATE public.campaigns c SET status = 'sending', started_at = COALESCE(c.started_at, now()), rodada_em = now(),
         motivo_da_pausa = NULL, updated_at = now()
   WHERE c.id = (
     SELECT x.id FROM public.campaigns x
      WHERE CASE WHEN p_campanha IS NOT NULL THEN x.id = p_campanha AND x.status IN ('draft', 'scheduled', 'paused', 'sending')
                 ELSE x.status = 'sending' OR (x.status = 'scheduled' AND x.scheduled_at <= now()) END
        -- Mais que o tempo de uma function: depois disso ninguém está enviando.
        AND (x.rodada_em IS NULL OR x.rodada_em < now() - interval '4 minutes')
      ORDER BY COALESCE(x.scheduled_at, x.created_at)
      LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING c.*;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='reservar_campanha'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.reservar_destinatarios(p_campanha uuid, p_limite integer DEFAULT 40)
 RETURNS TABLE(id uuid, destino text, contato uuid, first_name text, last_name text, email text, telefone text, empresa text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
#variable_conflict use_column
BEGIN
  UPDATE public.campaign_recipients r SET status = 'failed', sent_at = NULL,
         error_msg = 'O envio foi interrompido. Veja se a mensagem chegou antes de enviar de novo.'
   WHERE r.campaign_id = p_campanha AND r.status = 'sending' AND r.sent_at < now() - interval '4 minutes';
  RETURN QUERY
  WITH vez AS (
    UPDATE public.campaign_recipients r SET status = 'sending', sent_at = now(), error_msg = NULL
     WHERE r.id IN (
       SELECT x.id FROM public.campaign_recipients x WHERE x.campaign_id = p_campanha AND x.status = 'pending'
        ORDER BY x.id LIMIT p_limite FOR UPDATE SKIP LOCKED)
    RETURNING r.id, r.org_id, r.contact_id, r.phone_number, r.channel_contact_id)
  SELECT v.id, COALESCE(v.channel_contact_id, v.phone_number), k.id, k.first_name, k.last_name, k.email,
         COALESCE(k.whatsapp_phone, k.phone), e.name
    FROM vez v
    -- O contato de outra empresa nunca preenche a mensagem desta.
    LEFT JOIN public.contacts k ON k.id = v.contact_id AND k.org_id = v.org_id
    LEFT JOIN public.companies e ON e.id = k.company_id;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='reservar_destinatarios'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.reservar_followups(p_org uuid, p_limite integer DEFAULT 1)
 RETURNS TABLE(execucao uuid, conversa uuid, etapa uuid, texto_livre boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  g public.followup_configs%ROWTYPE;
  r record;
  v_etapas uuid[];
  v_horas integer[];
  v_total integer;
  v_devolvidas integer := 0;
  v_antes contact_status;
  v_quem uuid;
  v_nome text;
BEGIN
  -- Uma rodada por empresa de cada vez.
  SELECT * INTO g FROM public.followup_configs WHERE org_id = p_org AND is_active FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT array_agg(s.id ORDER BY s."order", s.created_at, s.id), array_agg(GREATEST(s.delay_hours, 1) ORDER BY s."order", s.created_at, s.id)
    INTO v_etapas, v_horas FROM public.followup_steps s
   WHERE s.org_id = p_org AND (btrim(s.message_template) <> '' OR s.template_name IS NOT NULL OR s.media_type IS NOT NULL);
  v_total := LEAST(cardinality(v_etapas), GREATEST(g.max_attempts, 1));
  IF COALESCE(v_total, 0) = 0 THEN RETURN; END IF;

  FOR r IN
    SELECT c.id, c.contact_id, c.assigned_to, c.channel_contact_name, c.phone_number, c.provider,
           e.id AS execucao, COALESCE(e.attempts, 0) AS feitas, e.motivo
      FROM public.conversations c
      LEFT JOIN public.followup_executions e ON e.conversation_id = c.id AND e.status <> 'replied'
     WHERE c.org_id = p_org AND c.channel = 'whatsapp' AND c.status <> 'closed'
       -- Vazio: a última palavra foi nossa.
       AND c.aguardando_desde IS NULL AND NOT COALESCE(c.is_demo, false) AND c.import_id IS NULL
       AND c.last_message_at >= g.ativada_em
       AND (e.id IS NULL OR e.status = 'pending')
       AND GREATEST(c.last_message_at, e.updated_at) <= now() - make_interval(hours => v_horas[LEAST(COALESCE(e.attempts, 0) + 1, v_total)])
       AND NOT public.conexao_caiu(c.channel_account_id)
       -- Negócio ganho ou perdido, sem outro aberto: o assunto acabou.
       AND (NOT EXISTS (SELECT 1 FROM public.deals d WHERE d.contact_id = c.contact_id AND d.status <> 'open')
         OR EXISTS (SELECT 1 FROM public.deals d WHERE d.contact_id = c.contact_id AND d.status = 'open'))
     ORDER BY c.last_message_at
     -- As que chegaram ao fim das etapas são tratadas no caminho, sem ocupar a vez das outras.
     LIMIT p_limite + 200
     FOR UPDATE OF c SKIP LOCKED
  LOOP
    IF r.feitas < v_total THEN
      EXIT WHEN v_devolvidas = p_limite;
      v_devolvidas := v_devolvidas + 1;
      INSERT INTO public.followup_executions AS e (org_id, conversation_id, attempts, step_order, status, next_attempt_at)
      VALUES (p_org, r.id, 1, 0, 'pending', CASE WHEN v_total > 1 THEN now() + make_interval(hours => v_horas[2]) END)
      ON CONFLICT (conversation_id) WHERE status <> 'replied' DO UPDATE SET
        attempts = e.attempts + 1, step_order = e.attempts, motivo = NULL, updated_at = now(),
        next_attempt_at = CASE WHEN v_total > e.attempts + 1 THEN now() + make_interval(hours => v_horas[e.attempts + 2]) END
      RETURNING e.id INTO execucao;
      conversa := r.id;
      etapa := v_etapas[r.feitas + 1];
      texto_livre := r.provider = 'evolution' OR EXISTS (
        SELECT 1 FROM public.conversation_messages m
         WHERE m.conversation_id = r.id AND m.direction = 'inbound' AND m.sent_at > now() - interval '23 hours 30 minutes');
      RETURN NEXT;
      CONTINUE;
    END IF;
    IF r.motivo IS NOT NULL THEN
      UPDATE public.followup_executions SET status = 'cancelled', next_attempt_at = NULL, updated_at = now() WHERE id = r.execucao;
      CONTINUE;
    END IF;

    v_antes := NULL;
    IF g.on_limit_reached IN ('mark_inactive', 'both') THEN
      SELECT k.status INTO v_antes FROM public.contacts k WHERE k.id = r.contact_id AND k.status IN ('lead', 'prospect') FOR UPDATE;
      UPDATE public.contacts k SET status = 'churned', updated_at = now() WHERE k.id = r.contact_id AND v_antes IS NOT NULL;
    END IF;
    UPDATE public.followup_executions SET status = 'completed', next_attempt_at = NULL, situacao_anterior = v_antes, updated_at = now()
     WHERE id = r.execucao;
    IF g.on_limit_reached IN ('notify_agent', 'both') THEN
      SELECT NULLIF(btrim(concat_ws(' ', k.first_name, k.last_name)), ''), k.owner_id INTO v_nome, v_quem
        FROM public.contacts k WHERE k.id = r.contact_id;
      v_nome := COALESCE(v_nome, NULLIF(btrim(r.channel_contact_name), ''), r.phone_number);
      v_quem := COALESCE(r.assigned_to, v_quem);
      -- Conversa sem ninguém: o aviso vai para os administradores, em vez de se perder.
      IF v_quem IS NOT NULL THEN
        PERFORM public.create_notification(p_org, v_quem, 'followup_exhausted', 'Follow-up sem resposta',
          format('%s não respondeu às mensagens do follow-up.', v_nome), 'conversation', r.id);
      ELSE
        PERFORM public.notify_org_admins(p_org, 'followup_exhausted', 'Follow-up sem resposta',
          format('%s não respondeu às mensagens do follow-up.', v_nome), 'conversation', r.id);
      END IF;
    END IF;
  END LOOP;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='reservar_followups'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.reservar_pedido_de_token(_chave text, _max integer DEFAULT 10, _janela_segundos integer DEFAULT 60)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  usados int;
begin
  if _chave is null or char_length(_chave) < 1 or char_length(_chave) > 200 then
    raise exception 'reservar_pedido_de_token: _chave precisa ter de 1 a 200 caracteres.'
      using errcode = '22023';
  end if;
  if _max is null or _max < 1 or _max > 1000 then
    raise exception 'reservar_pedido_de_token: _max precisa ficar entre 1 e 1000 (recebido: %).', coalesce(_max::text, 'nulo')
      using errcode = '22023';
  end if;
  if _janela_segundos is null or _janela_segundos < 1 or _janela_segundos > 3600 then
    raise exception 'reservar_pedido_de_token: _janela_segundos precisa ficar entre 1 e 3600 (recebido: %).', coalesce(_janela_segundos::text, 'nulo')
      using errcode = '22023';
  end if;

  -- Uma reserva por vez para a mesma chave, até o fim da transação: duas
  -- chamadas juntas nunca contam a mesma vaga. Chaves diferentes não se
  -- esperam.
  perform pg_advisory_xact_lock(hashtext('reservar_pedido_de_token'), hashtext(_chave));

  delete from public.pedidos_de_token
   where chave = _chave
     and criado_em < now() - interval '1 hour';

  select count(*)::int
    into usados
    from public.pedidos_de_token
   where chave = _chave
     and criado_em > now() - _janela_segundos * interval '1 second';

  if usados >= _max then
    return false;
  end if;

  insert into public.pedidos_de_token (chave) values (_chave);
  return true;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='reservar_pedido_de_token'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.resultado_da_campanha(p_campanha uuid)
 RETURNS TABLE(total bigint, enviadas bigint, entregues bigint, lidas bigint, responderam bigint, falharam bigint, na_fila bigint, motivos jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  WITH r AS (
    SELECT x.status, x.delivered_at, x.read_at, COALESCE(x.error_msg, 'Sem motivo registrado.') AS motivo,
           x.conversation_id IS NOT NULL AND EXISTS (
             SELECT 1 FROM conversation_messages m
              WHERE m.conversation_id = x.conversation_id AND m.direction = 'inbound'
                AND m.sent_at > x.sent_at AND m.sent_at < x.sent_at + interval '30 days') AS respondeu
      FROM campaign_recipients x WHERE x.campaign_id = p_campanha)
  SELECT count(*), count(*) FILTER (WHERE status = 'sent'), count(*) FILTER (WHERE status = 'sent' AND delivered_at IS NOT NULL),
         count(*) FILTER (WHERE status = 'sent' AND read_at IS NOT NULL), count(*) FILTER (WHERE status = 'sent' AND respondeu),
         count(*) FILTER (WHERE status = 'failed'), count(*) FILTER (WHERE status IN ('pending', 'sending')),
         COALESCE((SELECT jsonb_agg(jsonb_build_object('motivo', f.motivo, 'quantos', f.quantos) ORDER BY f.quantos DESC, f.motivo)
                     FROM (SELECT motivo, count(*) AS quantos FROM r WHERE status = 'failed' GROUP BY motivo ORDER BY 2 DESC LIMIT 20) f), '[]'::jsonb)
    FROM r;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='resultado_da_campanha'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.reuniao_remarcada()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  NEW.reminder_sent_at := NULL;
  NEW.no_show_marked_at := NULL;
  -- Quem remarcou agora não recebe o lembrete no minuto seguinte (appointment-dispatcher).
  NEW.metadata := (NEW.metadata - 'reminder') || jsonb_build_object('remarcada_em', now());
  -- Quem muda o horário e já diz a situação (o Cal.com, a IA) é obedecido.
  IF NEW.status = OLD.status AND NEW.status IN ('confirmed', 'no_show') THEN
    NEW.status := 'scheduled';
    NEW.confirmed_at := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='reuniao_remarcada'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.rodar_agendamentos()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_fn text;
BEGIN
  FOR v_fn IN SELECT d.fn FROM public.dispatchers_do_projeto() d WHERE extract(minute FROM now())::integer % d.a_cada_minutos = 0 LOOP
    BEGIN
      IF public.tem_trabalho(v_fn) THEN PERFORM public.chamar_function(v_fn); END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'rodar_agendamentos: % não foi chamada: %', v_fn, SQLERRM;
    END;
  END LOOP;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='rodar_agendamentos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.saude_das_contas()
 RETURNS TABLE(id uuid, ultima_mensagem timestamp with time zone, envios_com_falha integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT ca.id,
    (SELECT max(c.last_message_at) FROM public.conversations c
      WHERE c.org_id = ca.org_id AND c.channel_account_id = ca.id AND NOT c.is_demo),
    (SELECT count(*)::integer FROM public.conversation_messages m JOIN public.conversations c ON c.id = m.conversation_id
      WHERE m.org_id = ca.org_id AND m.status = 'failed' AND m.direction = 'outbound'
        AND m.sent_at > now() - interval '24 hours' AND c.channel_account_id = ca.id)
  FROM public.channel_accounts ca
  WHERE ca.org_id = public.current_org_id() AND public.org_admin(ca.org_id);
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='saude_das_contas'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.schedule_stage_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_template TEXT;
  v_delay INTEGER;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.stage_id IS NOT DISTINCT FROM OLD.stage_id THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    UPDATE scheduled_messages SET status = 'cancelled'
     WHERE deal_id = NEW.id AND status = 'pending' AND pipeline_stage_id IS NOT NULL AND pipeline_stage_id <> NEW.stage_id;
  END IF;
  IF public.mudanca_de_importacao(TG_OP, NEW.import_id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.import_id END) THEN
    RETURN NEW;
  END IF;
  SELECT auto_message_template, COALESCE(auto_message_delay_hours, 0) INTO v_template, v_delay
    FROM pipeline_stages WHERE id = NEW.stage_id;
  IF v_template IS NULL OR btrim(v_template) = '' OR NEW.contact_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM scheduled_messages WHERE deal_id = NEW.id AND pipeline_stage_id = NEW.stage_id AND status = 'pending') THEN
    RETURN NEW;
  END IF;
  INSERT INTO scheduled_messages (org_id, contact_id, deal_id, pipeline_stage_id, message, scheduled_at)
  VALUES (NEW.org_id, NEW.contact_id, NEW.id, NEW.stage_id, v_template, now() + make_interval(hours => v_delay));
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='schedule_stage_message'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.seed_default_pipeline()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _pipeline_id UUID;
BEGIN
  INSERT INTO public.pipelines (org_id, name, is_default)
  VALUES (NEW.id, 'Pipeline principal', true) RETURNING id INTO _pipeline_id;

  INSERT INTO public.pipeline_stages (org_id, pipeline_id, name, color, win_probability, "order") VALUES
    (NEW.id, _pipeline_id, 'Prospecção',   '#0A1F3B', 10,  0),
    (NEW.id, _pipeline_id, 'Qualificação', '#1E3A5F', 25,  1),
    (NEW.id, _pipeline_id, 'Proposta',     '#2A4A6E', 50,  2),
    (NEW.id, _pipeline_id, 'Negociação',   '#667085', 75,  3),
    (NEW.id, _pipeline_id, 'Fechamento',   '#1F8A5B', 100, 4);

  INSERT INTO public.loss_reasons (org_id, label, "order") VALUES
    (NEW.id, 'Preço', 0), (NEW.id, 'Escolheu concorrente', 1), (NEW.id, 'Sem orçamento', 2),
    (NEW.id, 'Sem resposta', 3), (NEW.id, 'Fora do perfil', 4), (NEW.id, 'Timing inadequado', 5);
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='seed_default_pipeline'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.seed_default_scoring_rules()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.lead_scoring_rules (org_id, event_type, label, points, channel, is_active) VALUES
    (NEW.id, 'message_received',     'Mensagem recebida',                5, NULL,        true),
    (NEW.id, 'message_received',     'Mensagem recebida pelo Instagram', 8, 'instagram', true),
    (NEW.id, 'conversation_started', 'Conversa nova',                   10, NULL,        true),
    (NEW.id, 'form_submitted',       'Formulário enviado',              15, NULL,        true),
    (NEW.id, 'ai_qualified',         'A IA qualificou o contato',       15, NULL,        true),
    (NEW.id, 'deal_created',         'Negócio criado',                  20, NULL,        true),
    (NEW.id, 'meeting_booked',       'Reunião marcada',                 25, NULL,        true)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='seed_default_scoring_rules'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.segredo_conexao_crm(p_connection uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
  SELECT s.decrypted_secret FROM public.crm_connections c JOIN vault.decrypted_secrets s ON s.id = c.vault_secret_id WHERE c.id = p_connection
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='segredo_conexao_crm'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.sem_acento(p_texto text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  SELECT translate(lower(COALESCE(p_texto, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn');
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='sem_acento'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.semear_biblioteca_modelos()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_mudados integer;
begin
  insert into public.library_templates as t
    (category, subcategory, title, description, preview, content, tags, sort_order)
  select m.category, m.subcategory, m.title, m.description, m.preview, m.content, m.tags, m.sort_order
  from jsonb_to_recordset($modelos$[
 {
  "category": "email_sequence",
  "subcategory": "boas_vindas",
  "sort_order": 10,
  "title": "Boas-vindas ao novo lead",
  "description": "Três e-mails curtos para quem acabou de chegar: confirma o contato, faz uma pergunta e convida para conversar.",
  "preview": "Assunto: Recebemos o seu contato",
  "tags": [
   "boas-vindas",
   "lead novo",
   "primeiro contato"
  ],
  "content": {
   "steps": [
    {
     "order": 1,
     "delay_days": 0,
     "subject": "Recebemos o seu contato",
     "body": "Olá {{contact.first_name}},\n\nObrigado pelo contato. Recebemos a sua mensagem e alguém da equipe responde em breve.\n\nSe quiser adiantar, responda este e-mail contando o que você precisa e para quando. Assim a primeira conversa já vai direto ao ponto.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 2,
     "delay_days": 2,
     "subject": "Uma pergunta rápida",
     "body": "Olá {{contact.first_name}},\n\nO que fez você nos procurar agora?\n\nPode responder em uma linha. Com isso, conseguimos indicar o caminho certo sem tomar o seu tempo.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 3,
     "delay_days": 3,
     "subject": "Vamos conversar?",
     "body": "Olá {{contact.first_name}},\n\nEste é o último e-mail desta sequência. Se ainda fizer sentido, responda com um dia e um horário bons para você, e a equipe confirma.\n\nSe não for o momento, tudo bem. É só responder este e-mail quando precisar.\n\nUm abraço,\n{{company}}"
    }
   ]
  }
 },
 {
  "category": "email_sequence",
  "subcategory": "nutricao",
  "sort_order": 20,
  "title": "Nutrição de lead: ajudar a decidir",
  "description": "Cinco e-mails para quem ainda está comparando: o que perguntar, o que costuma atrasar e como você trabalha. Antes de ligar, leia o terceiro e ajuste ao seu jeito de atender.",
  "preview": "Assunto: Antes de escolher, vale perguntar isto",
  "tags": [
   "nutrição",
   "comparação",
   "decisão"
  ],
  "content": {
   "steps": [
    {
     "order": 1,
     "delay_days": 0,
     "subject": "Antes de escolher, vale perguntar isto",
     "body": "Olá {{contact.first_name}},\n\nQuem está escolhendo costuma comparar só o preço. Três perguntas ajudam a comparar direito:\n\n1. O que está incluído e o que é cobrado à parte?\n2. Qual é o prazo, por escrito?\n3. Se algo der errado, quem resolve?\n\nFaça as três para qualquer empresa, inclusive para a nossa. Se quiser as nossas respostas, é só responder este e-mail.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 2,
     "delay_days": 3,
     "subject": "O que costuma atrasar",
     "body": "Olá {{contact.first_name}},\n\nQuase todo atraso começa do mesmo jeito: ninguém combinou o que vai ser entregue, quando, e quem decide do outro lado.\n\nAntes de fechar com alguém, deixe esses três pontos escritos, nem que seja em um e-mail. Isso evita retrabalho e discussão depois.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 3,
     "delay_days": 3,
     "subject": "Como funciona com a gente",
     "body": "Olá {{contact.first_name}},\n\nDo nosso lado é simples:\n\n1. Você conta o que precisa.\n2. Mandamos uma proposta com o valor e o prazo.\n3. Só começamos depois do seu ok.\n\nQuer dar o primeiro passo? Responda este e-mail com o que você precisa.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 4,
     "delay_days": 4,
     "subject": "Caro ou barato?",
     "body": "Olá {{contact.first_name}},\n\nUm preço só é caro ou barato quando a gente sabe o que vem junto: o que está incluído, o prazo e quem atende depois.\n\nSe você já tem outra proposta em mãos, responda este e-mail. Comparamos ponto a ponto, com sinceridade, mesmo que a outra sirva melhor para você.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 5,
     "delay_days": 4,
     "subject": "Qual é a sua dúvida?",
     "body": "Olá {{contact.first_name}},\n\nSe ficou alguma dúvida, responda este e-mail. Quem lê é uma pessoa da equipe.\n\nE se você já resolveu, avise também. Assim paramos de escrever.\n\nUm abraço,\n{{company}}"
    }
   ]
  }
 },
 {
  "category": "email_sequence",
  "subcategory": "reengajamento",
  "sort_order": 30,
  "title": "Reengajamento de lead frio",
  "description": "Três e-mails curtos para retomar a conversa com quem parou de responder. O último encerra com educação.",
  "preview": "Assunto: Ainda faz sentido conversar?",
  "tags": [
   "reengajamento",
   "lead frio",
   "retomada"
  ],
  "content": {
   "steps": [
    {
     "order": 1,
     "delay_days": 0,
     "subject": "Ainda faz sentido conversar?",
     "body": "Olá {{contact.first_name}},\n\nFaz um tempo que não nos falamos. Você ainda está procurando uma solução ou já resolveu?\n\nUm \"sim\" ou um \"não\" já ajuda.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 2,
     "delay_days": 5,
     "subject": "Mudou alguma coisa por aí?",
     "body": "Olá {{contact.first_name}},\n\nÀs vezes o momento não era bom e agora é. Se o prazo, o orçamento ou a necessidade mudou, responda contando, e retomamos de onde paramos.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 3,
     "delay_days": 5,
     "subject": "Último e-mail por enquanto",
     "body": "Olá {{contact.first_name}},\n\nComo não tivemos resposta, vamos parar de escrever para não incomodar.\n\nQuando precisar, é só responder este e-mail. A conversa continua daqui.\n\nUm abraço,\n{{company}}"
    }
   ]
  }
 },
 {
  "category": "email_sequence",
  "subcategory": "pos_venda",
  "sort_order": 40,
  "title": "Depois da reunião",
  "description": "Três e-mails para depois de uma reunião de venda: agradecer, tirar dúvidas e ajudar na decisão.",
  "preview": "Assunto: Obrigado pela conversa",
  "tags": [
   "reunião",
   "proposta",
   "decisão"
  ],
  "content": {
   "steps": [
    {
     "order": 1,
     "delay_days": 0,
     "subject": "Obrigado pela conversa",
     "body": "Olá {{contact.first_name}},\n\nObrigado pelo seu tempo na reunião.\n\nSe faltou algum ponto ou se você lembrou de alguma coisa depois, responda este e-mail. Fica tudo registrado no mesmo lugar.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 2,
     "delay_days": 3,
     "subject": "Ficou alguma dúvida?",
     "body": "Olá {{contact.first_name}},\n\nDepois de uma reunião é comum surgir uma dúvida, ou alguém perguntar algo que não foi falado. Se for o caso, mande para a gente. Respondemos por aqui mesmo.\n\nUm abraço,\n{{company}}"
    },
    {
     "order": 3,
     "delay_days": 4,
     "subject": "Como posso ajudar na decisão?",
     "body": "Olá {{contact.first_name}},\n\nO que falta para você decidir? Se for o valor, o prazo ou a opinião de outra pessoa, responda dizendo qual deles.\n\nSe ajudar, marcamos uma conversa rápida com quem decide junto.\n\nUm abraço,\n{{company}}"
    }
   ]
  }
 },
 {
  "category": "email_template",
  "subcategory": "prospeccao",
  "sort_order": 10,
  "title": "Primeiro contato por e-mail",
  "description": "Um e-mail curto para quem ainda não conhece a sua empresa: faz uma pergunta em vez de empurrar o produto.",
  "preview": "Assunto: Posso te fazer uma pergunta?",
  "tags": [
   "prospecção",
   "primeiro contato"
  ],
  "content": {
   "subject": "Posso te fazer uma pergunta?",
   "body": "Olá {{contact.first_name}},\n\nQuem escreve é a equipe {{company}}. Ainda não nos conhecemos, então vamos direto ao ponto.\n\nQual é, hoje, a maior dificuldade que você gostaria de tirar da frente?\n\nSe for algo em que podemos ajudar, contamos como. Se não for, dizemos também.\n\nUm abraço,\n{{company}}"
  }
 },
 {
  "category": "email_template",
  "subcategory": "pos_venda",
  "sort_order": 20,
  "title": "Pesquisa de satisfação pós-venda",
  "description": "Um e-mail simples para saber como foi a experiência, com uma nota de 0 a 10.",
  "preview": "Assunto: Como foi a sua experiência?",
  "tags": [
   "pós-venda",
   "satisfação",
   "nota"
  ],
  "content": {
   "subject": "Como foi a sua experiência?",
   "body": "Olá {{contact.first_name}},\n\nDe 0 a 10, o quanto você recomendaria a nossa empresa para um amigo?\n\nResponda este e-mail com a nota e, se puder, o motivo em uma linha. Toda resposta ajuda, principalmente a que aponta o que melhorar.\n\nUm abraço,\n{{company}}"
  }
 },
 {
  "category": "email_template",
  "subcategory": "retencao",
  "sort_order": 30,
  "title": "Renovação antecipada",
  "description": "Para mandar antes do vencimento: abre a conversa sobre a renovação sem pressa.",
  "preview": "Assunto: Antes da sua renovação",
  "tags": [
   "renovação",
   "retenção"
  ],
  "content": {
   "subject": "Antes da sua renovação",
   "body": "Olá {{contact.first_name}},\n\nA sua renovação está chegando, e queremos conversar antes dela, com calma.\n\nO que funcionou bem até aqui? E o que você mudaria para o próximo período?\n\nResponda este e-mail, e deixamos a renovação do jeito que faz sentido para você.\n\nUm abraço,\n{{company}}"
  }
 },
 {
  "category": "followup",
  "subcategory": "nutricao",
  "sort_order": 10,
  "title": "Follow-up padrão: 3 tentativas",
  "description": "Três mensagens em 7 dias para quem parou de responder no WhatsApp. A última encerra com educação.",
  "preview": "Mensagem 1: Oi {{contact.first_name}}, tudo bem? Fiquei esperando a sua resposta. Posso ajudar com alguma dúvida?",
  "tags": [
   "follow-up",
   "WhatsApp",
   "lead"
  ],
  "content": {
   "steps": [
    {
     "order": 1,
     "delay_hours": 24,
     "message": "Oi {{contact.first_name}}, tudo bem? Fiquei esperando a sua resposta. Posso ajudar com alguma dúvida?"
    },
    {
     "order": 2,
     "delay_hours": 48,
     "message": "Oi {{contact.first_name}}, passando para saber se ainda faz sentido conversar. Se preferir, me diga um horário bom e a equipe te chama."
    },
    {
     "order": 3,
     "delay_hours": 96,
     "message": "Oi {{contact.first_name}}, esta é a minha última mensagem por enquanto. Quando quiser retomar, é só responder aqui."
    }
   ],
   "max_attempts": 3,
   "on_limit_reached": "notify_agent"
  }
 },
 {
  "category": "followup",
  "subcategory": "prospeccao",
  "sort_order": 20,
  "title": "Follow-up persistente: 5 tentativas",
  "description": "Cinco mensagens em 14 dias, para negócios de valor alto. Cada uma puxa a conversa de um jeito.",
  "preview": "Mensagem 1: Oi {{contact.first_name}}, vi que a nossa conversa parou por aqui. Quer continuar?",
  "tags": [
   "follow-up",
   "WhatsApp",
   "valor alto"
  ],
  "content": {
   "steps": [
    {
     "order": 1,
     "delay_hours": 2,
     "message": "Oi {{contact.first_name}}, vi que a nossa conversa parou por aqui. Quer continuar?"
    },
    {
     "order": 2,
     "delay_hours": 24,
     "message": "Oi {{contact.first_name}}, para eu te ajudar melhor: para quando você precisa resolver isso?"
    },
    {
     "order": 3,
     "delay_hours": 48,
     "message": "Oi {{contact.first_name}}, ficou alguma dúvida sobre o valor ou o prazo? Pode perguntar à vontade."
    },
    {
     "order": 4,
     "delay_hours": 96,
     "message": "Oi {{contact.first_name}}, se for mais fácil falar por telefone, me diga o melhor dia e horário."
    },
    {
     "order": 5,
     "delay_hours": 168,
     "message": "Oi {{contact.first_name}}, não quero incomodar, então paro por aqui. Se mudar de ideia, é só responder esta mensagem."
    }
   ],
   "max_attempts": 5,
   "on_limit_reached": "both"
  }
 },
 {
  "category": "followup",
  "subcategory": "pos_venda",
  "sort_order": 30,
  "title": "Follow-up pós-venda: primeiro mês",
  "description": "Três mensagens no primeiro mês do cliente: ver se começou bem, se ficou dúvida e como está sendo.",
  "preview": "Mensagem 1: Oi {{contact.first_name}}, passando para saber se está tudo certo até aqui. Precisa de alguma coisa?",
  "tags": [
   "follow-up",
   "pós-venda",
   "cliente novo"
  ],
  "content": {
   "steps": [
    {
     "order": 1,
     "delay_hours": 48,
     "message": "Oi {{contact.first_name}}, passando para saber se está tudo certo até aqui. Precisa de alguma coisa?"
    },
    {
     "order": 2,
     "delay_hours": 120,
     "message": "Oi {{contact.first_name}}, como está sendo a primeira semana? Se tiver alguma dúvida, responda aqui."
    },
    {
     "order": 3,
     "delay_hours": 552,
     "message": "Oi {{contact.first_name}}, já faz um mês! O que está funcionando bem e o que podemos melhorar?"
    }
   ],
   "max_attempts": 3,
   "on_limit_reached": "notify_agent"
  }
 },
 {
  "category": "automation",
  "subcategory": "geral",
  "sort_order": 10,
  "title": "Formulário do site vira tarefa",
  "description": "Quando alguém preenche um formulário, cria a tarefa de responder no mesmo dia, para quem cuida do contato.",
  "preview": "Tarefa: Responder quem preencheu o formulário",
  "tags": [
   "formulário",
   "tarefa",
   "lead"
  ],
  "content": {
   "trigger": {
    "type": "form_submitted"
   },
   "conditions": [],
   "actions": [
    {
     "type": "create_activity",
     "params": {
      "title": "Responder quem preencheu o formulário",
      "due_days": "0"
     }
    }
   ]
  }
 },
 {
  "category": "automation",
  "subcategory": "nutricao",
  "sort_order": 20,
  "title": "Próximo passo a cada etapa",
  "description": "Quando um negócio em aberto muda de etapa, cria a tarefa de combinar o próximo passo com o cliente. Para valer em uma etapa só, acrescente a etapa nas condições.",
  "preview": "Tarefa: Combinar o próximo passo com o cliente",
  "tags": [
   "funil",
   "etapa",
   "tarefa"
  ],
  "content": {
   "trigger": {
    "type": "deal_stage_changed"
   },
   "conditions": [
    {
     "field": "status",
     "op": "eq",
     "value": "open"
    }
   ],
   "actions": [
    {
     "type": "create_activity",
     "params": {
      "title": "Combinar o próximo passo com o cliente",
      "due_days": "1"
     }
    }
   ]
  }
 },
 {
  "category": "automation",
  "subcategory": "retencao",
  "sort_order": 30,
  "title": "Cliente faltou à reunião",
  "description": "Quando o cliente não aparece na reunião, cria a tarefa de combinar um novo horário no mesmo dia.",
  "preview": "Tarefa: Combinar um novo horário com o cliente",
  "tags": [
   "reunião",
   "falta",
   "tarefa"
  ],
  "content": {
   "trigger": {
    "type": "appointment_no_show"
   },
   "conditions": [],
   "actions": [
    {
     "type": "create_activity",
     "params": {
      "title": "Combinar um novo horário com o cliente",
      "due_days": "0"
     }
    }
   ]
  }
 },
 {
  "category": "automation",
  "subcategory": "boas_vindas",
  "sort_order": 40,
  "title": "Primeiro contato com o lead novo",
  "description": "Quando entra um lead que não veio de um formulário, cria a tarefa do primeiro contato no mesmo dia. Faz par com \"Formulário do site vira tarefa\".",
  "preview": "Tarefa: Fazer o primeiro contato",
  "tags": [
   "lead novo",
   "primeiro contato",
   "tarefa"
  ],
  "content": {
   "trigger": {
    "type": "contact_created"
   },
   "conditions": [
    {
     "field": "status",
     "op": "eq",
     "value": "lead"
    },
    {
     "field": "source",
     "op": "neq",
     "value": "capture_form"
    }
   ],
   "actions": [
    {
     "type": "create_activity",
     "params": {
      "title": "Fazer o primeiro contato",
      "due_days": "0"
     }
    }
   ]
  }
 },
 {
  "category": "automation",
  "subcategory": "geral",
  "sort_order": 50,
  "title": "Reunião marcada pede preparo",
  "description": "Quando uma reunião é marcada, cria a tarefa de ver o histórico do cliente e separar o que levar.",
  "preview": "Tarefa: Preparar a reunião: ver o histórico e separar o que levar",
  "tags": [
   "reunião",
   "preparo",
   "tarefa"
  ],
  "content": {
   "trigger": {
    "type": "appointment_scheduled"
   },
   "conditions": [],
   "actions": [
    {
     "type": "create_activity",
     "params": {
      "title": "Preparar a reunião: ver o histórico e separar o que levar",
      "due_days": "0"
     }
    }
   ]
  }
 },
 {
  "category": "ai_faq",
  "subcategory": "geral",
  "sort_order": 10,
  "title": "Perguntas frequentes sobre a compra",
  "description": "Cinco perguntas que quase todo cliente faz, com respostas neutras. A IA passa a usar na hora: troque pelas respostas da sua empresa.",
  "preview": "P: Quanto custa? R: Depende do que você procura. Me diga qual produto ou serviço e a quantidade, que eu passo o valor ou peço para a equipe confirmar.",
  "tags": [
   "preço",
   "prazo",
   "pagamento"
  ],
  "content": {
   "faqs": [
    {
     "question": "Quanto custa?",
     "answer": "Depende do que você procura. Me diga qual produto ou serviço e a quantidade, que eu passo o valor ou peço para a equipe confirmar."
    },
    {
     "question": "Como funciona o atendimento?",
     "answer": "Você conta o que precisa, tiramos as dúvidas e apresentamos a melhor opção. Só começamos depois do seu ok."
    },
    {
     "question": "Quanto tempo demora?",
     "answer": "O prazo depende do pedido. A equipe confirma a data antes de você fechar."
    },
    {
     "question": "Quais são as formas de pagamento?",
     "answer": "A equipe combina a forma de pagamento com você antes de fechar. Se você prefere alguma, me diga qual."
    },
    {
     "question": "Vocês atendem na minha cidade?",
     "answer": "Me diga a sua cidade e o bairro, que a equipe confirma o atendimento na sua região."
    }
   ]
  }
 },
 {
  "category": "ai_objection",
  "subcategory": "geral",
  "sort_order": 10,
  "title": "Objeções comuns em vendas",
  "description": "Seis objeções que aparecem em quase toda venda, com respostas honestas e sem pressão. A IA passa a usar na hora.",
  "preview": "Objeção: Está caro. Resposta: Entendo. Para comparar direito, vale olhar o que está incluído, o prazo e o atendimento depois. Qual valor você tinha em mente e o que não pode faltar?",
  "tags": [
   "objeções",
   "vendas"
  ],
  "content": {
   "objections": [
    {
     "objection": "Está caro",
     "response": "Entendo. Para comparar direito, vale olhar o que está incluído, o prazo e o atendimento depois. Qual valor você tinha em mente e o que não pode faltar?"
    },
    {
     "objection": "Não tenho orçamento agora",
     "response": "Sem problema. Podemos ver o que dá para fazer com o valor que você tem hoje, ou eu deixo registrado para a equipe te procurar em uma data melhor. O que prefere?"
    },
    {
     "objection": "Preciso pensar",
     "response": "Claro. O que falta para você decidir com segurança: o valor, o prazo ou alguma dúvida sobre como funciona?"
    },
    {
     "objection": "Já tenho quem faça isso",
     "response": "Que bom que já está resolvido. Tem algo no atendimento atual que você gostaria que fosse melhor? Se um dia quiser comparar, é só chamar."
    },
    {
     "objection": "Não é o momento certo",
     "response": "Entendo. Quando seria um bom momento para voltarmos a falar? Posso pedir para a equipe te procurar nessa data."
    },
    {
     "objection": "Preciso falar com outras pessoas",
     "response": "Faz sentido. Quer que eu resuma os pontos principais para você mostrar a elas? Se ajudar, a equipe também pode conversar com todos juntos."
    }
   ]
  }
 }
]$modelos$::jsonb)
    as m(category text, subcategory text, title text, description text, preview text, content jsonb, tags text[], sort_order integer)
  on conflict (category, title) do update
    set subcategory = excluded.subcategory, description = excluded.description, preview = excluded.preview,
        content = excluded.content, tags = excluded.tags, sort_order = excluded.sort_order
    where (t.subcategory, t.description, t.preview, t.content, t.tags, t.sort_order)
      is distinct from (excluded.subcategory, excluded.description, excluded.preview, excluded.content, excluded.tags, excluded.sort_order);
  get diagnostics v_mudados = row_count;
  return v_mudados;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='semear_biblioteca_modelos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.set_default_pipeline(_pipeline_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_org uuid;
BEGIN
  SELECT org_id INTO v_org FROM pipelines WHERE id = _pipeline_id;
  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Funil não encontrado.' USING ERRCODE = 'no_data_found';
  END IF;
  UPDATE pipelines SET is_default = false WHERE org_id = v_org AND is_default AND id <> _pipeline_id;
  UPDATE pipelines SET is_default = true WHERE id = _pipeline_id;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='set_default_pipeline'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.sincronizar_conta_evolution()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.channel_accounts (org_id, provider, channel, evolution_config_id, label, is_active)
    VALUES (NEW.org_id, 'evolution', 'whatsapp', NEW.id, COALESCE(NULLIF(NEW.display_name, ''), NEW.instance_name), NEW.is_active)
    ON CONFLICT (evolution_config_id) DO NOTHING;
  ELSIF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    UPDATE public.channel_accounts SET is_active = NEW.is_active WHERE evolution_config_id = NEW.id;
  END IF;
  IF NEW.status = 'connected' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'connected') THEN
    PERFORM public.registrar_estado_do_canal(a.id, 'ok') FROM public.channel_accounts a WHERE a.evolution_config_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='sincronizar_conta_evolution'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.sincronizar_conta_meta()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.channel_accounts (org_id, provider, channel, meta_config_id, label, is_active)
    VALUES (NEW.org_id, 'meta_official', 'whatsapp', NEW.id, COALESCE(NULLIF(NEW.display_name, ''), NEW.phone_number, NEW.phone_number_id), NEW.is_active)
    ON CONFLICT (meta_config_id) DO NOTHING;
  ELSIF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    UPDATE public.channel_accounts SET is_active = NEW.is_active WHERE meta_config_id = NEW.id;
  END IF;
  IF TG_OP = 'INSERT' OR NEW.access_token IS DISTINCT FROM OLD.access_token THEN
    PERFORM public.registrar_estado_do_canal(a.id, 'ok') FROM public.channel_accounts a WHERE a.meta_config_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='sincronizar_conta_meta'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.so_a_origem(p_campos jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT COALESCE(jsonb_object_agg(e.k, e.v), '{}'::jsonb)
    FROM jsonb_each(CASE jsonb_typeof(p_campos) WHEN 'object' THEN p_campos ELSE '{}'::jsonb END) AS e(k, v)
   WHERE e.k = ANY (public.chaves_da_origem())
     AND jsonb_typeof(e.v) IN ('string', 'number')
     AND btrim(e.v #>> '{}') <> '';
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='so_a_origem'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.so_admin_muda_conhecimento()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op in ('INSERT', 'UPDATE') and not coalesce(public.org_admin(new.org_id), false) then
    raise exception 'Só o administrador muda a base de conhecimento.' using errcode = '42501';
  end if;
  if tg_op in ('UPDATE', 'DELETE') and not coalesce(public.org_admin(old.org_id), false) then
    raise exception 'Só o administrador muda a base de conhecimento.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='so_admin_muda_conhecimento'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.sou_vendedor()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
     WHERE p.id = auth.uid()
       AND COALESCE(p.crm_role::text, 'agente') = 'agente'
       AND NOT public.has_role(p.id, 'admin'::public.app_role)
  );
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='sou_vendedor'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.telefone_chave(p_telefone text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  SELECT CASE WHEN length(n) >= 8 THEN n END
    FROM (SELECT regexp_replace(
                   regexp_replace(
                     ltrim(regexp_replace(COALESCE(p_telefone, ''), '[^0-9]', '', 'g'), '0'),
                     '^550?([1-9]{2}[0-9]{8,9})$', '\1'),
                   '^([1-9]{2})9([6-9][0-9]{7})$', '\1\2') AS n) x;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='telefone_chave'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tem_trabalho(p_fn text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  CASE p_fn
    WHEN 'automation-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM automation_logs WHERE status = 'queued');
    WHEN 'webhook-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM webhook_deliveries WHERE status IN ('pending', 'retrying') AND next_attempt_at <= now())
          OR EXISTS (SELECT 1 FROM webhook_deliveries WHERE status = 'sending' AND updated_at < now() - interval '2 minutes');
    WHEN 'conexao' THEN
      RETURN EXISTS (SELECT 1 FROM ferramentas_da_empresa
        WHERE status = 'conectada' AND segredo IS NOT NULL
          AND jsonb_typeof(liberacoes -> 'ver') = 'array' AND liberacoes -> 'ver' <> '[]'::jsonb
          AND COALESCE(sincronizando_ate, '-infinity') < now()
          AND COALESCE(sincronizada_em, '-infinity') < now() - interval '55 minutes');
    WHEN 'erp-outbound' THEN
      RETURN EXISTS (SELECT 1 FROM erp_webhook_logs WHERE direction = 'outbound' AND status = 'pending');
    WHEN 'notification-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM notification_deliveries WHERE status = 'pending' AND scheduled_at <= now());
    WHEN 'scheduled-message-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM scheduled_messages WHERE status = 'pending' AND scheduled_at <= now())
          OR EXISTS (SELECT 1 FROM scheduled_messages WHERE status = 'sending' AND sent_at < now() - interval '10 minutes');
    WHEN 'campaign-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM campaigns
        WHERE (status = 'sending' OR (status = 'scheduled' AND scheduled_at <= now()))
          AND COALESCE(rodada_em, '-infinity') < now() - interval '4 minutes');
    WHEN 'voice-campaign-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM voice_campaigns WHERE status = 'running');
    WHEN 'nps-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM conversas_para_a_pesquisa(1))
          OR EXISTS (SELECT 1 FROM nps_responses r JOIN nps_configs g ON g.org_id = r.org_id AND g.is_active
            WHERE r.score IS NOT NULL AND r.thanked_at IS NULL AND r.responded_at > now() - interval '1 day');
    WHEN 'ia-retomada' THEN
      RETURN EXISTS (SELECT 1 FROM quem_espera_a_ia(1));
    WHEN 'saude-dos-canais' THEN
      RETURN EXISTS (SELECT 1 FROM channel_accounts WHERE is_active);
    WHEN 'appointment-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM appointments a LEFT JOIN scheduling_policies p ON p.org_id = a.org_id
        WHERE a.status IN ('scheduled', 'confirmed') AND (
          (a.reminder_sent_at IS NULL AND a.starts_at > now()
             AND a.starts_at <= now() + make_interval(mins => COALESCE(p.reminder_minutes_before, 1440)))
          OR (a.no_show_marked_at IS NULL AND a.ends_at > now() - interval '2 days'
             AND a.ends_at <= now() - make_interval(mins => COALESCE(p.no_show_after_minutes, 15)))));
    WHEN 'followup-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM followup_configs WHERE is_active);
    WHEN 'sequence-dispatcher' THEN
      RETURN EXISTS (SELECT 1 FROM email_sequence_enrollments i JOIN email_sequences s ON s.id = i.sequence_id AND s.is_active
        WHERE i.status = 'active' AND COALESCE(i.tentar_em, '-infinity') <= now());
    ELSE
      RETURN true;
  END CASE;
EXCEPTION WHEN OTHERS THEN
  -- Na dúvida, chama: a function confere de novo, e a falha aparece no registro dela.
  RAISE WARNING 'tem_trabalho(%) falhou: %', p_fn, SQLERRM;
  RETURN true;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tem_trabalho'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_appointment_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_titulo TEXT; v_id UUID;
BEGIN
  NEW.updated_at := now();
  v_titulo := CASE NEW.status WHEN 'cancelled' THEN 'Reunião cancelada: ' || NEW.title WHEN 'no_show' THEN 'Não compareceu: ' || NEW.title WHEN 'completed' THEN 'Reunião realizada: ' || NEW.title ELSE 'Reunião: ' || NEW.title END;
  IF TG_OP = 'INSERT' OR NEW.activity_id IS NULL THEN
    INSERT INTO public.activities (org_id, type, title, body, contact_id, deal_id, user_id, due_date, completed_at)
    VALUES (NEW.org_id, 'meeting', v_titulo, NEW.description, NEW.contact_id, NEW.deal_id, NEW.owner_id, NEW.starts_at, CASE WHEN NEW.status IN ('completed', 'no_show', 'cancelled') THEN now() ELSE NULL END)
    RETURNING id INTO v_id;
    NEW.activity_id := v_id;
  ELSE
    UPDATE public.activities SET title = v_titulo, body = NEW.description, contact_id = NEW.contact_id, deal_id = NEW.deal_id, user_id = NEW.owner_id, due_date = NEW.starts_at,
      completed_at = CASE WHEN NEW.status IN ('completed', 'no_show', 'cancelled') THEN coalesce(completed_at, now()) ELSE NULL END
    WHERE id = NEW.activity_id;
  END IF;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_appointment_activity'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_appointment_eventos()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_quando text := to_char(NEW.starts_at AT TIME ZONE NEW.timezone, 'DD/MM "às" HH24:MI');
  v_antes text;
  -- Quem fez não precisa ser avisado; `sem_aviso` é a empresa que desligou os avisos do Cal.com.
  v_avisa boolean := NEW.owner_id IS NOT NULL AND NEW.owner_id IS DISTINCT FROM auth.uid()
    AND COALESCE(NEW.metadata ->> 'sem_aviso', '') <> 'true';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_avisa THEN
      PERFORM create_notification(NEW.org_id, NEW.owner_id, 'reuniao_agendada',
        'Reunião agendada: ' || NEW.title, 'Marcada para ' || v_quando || CASE NEW.source WHEN 'ia' THEN ' pela IA' WHEN 'calcom' THEN ' pelo Cal.com' ELSE '' END || '.',
        'appointment', NEW.id);
    END IF;
    PERFORM enqueue_automations(NEW.org_id, 'appointment_scheduled',
      jsonb_build_object('id', NEW.id, 'contact_id', NEW.contact_id, 'deal_id', NEW.deal_id, 'starts_at', NEW.starts_at, 'source', NEW.source));
    RETURN NEW;
  END IF;

  v_antes := to_char(OLD.starts_at AT TIME ZONE OLD.timezone, 'DD/MM "às" HH24:MI');
  IF NEW.status = 'no_show' AND OLD.status IS DISTINCT FROM 'no_show' THEN
    IF NEW.owner_id IS NOT NULL THEN
      PERFORM create_notification(NEW.org_id, NEW.owner_id, 'reuniao_no_show',
        'Não compareceu: ' || NEW.title, 'O contato não apareceu na reunião de ' || v_quando || '.', 'appointment', NEW.id);
    END IF;
    PERFORM enqueue_automations(NEW.org_id, 'appointment_no_show',
      jsonb_build_object('id', NEW.id, 'contact_id', NEW.contact_id, 'deal_id', NEW.deal_id, 'starts_at', NEW.starts_at));
  ELSIF v_avisa AND NEW.status = 'cancelled' AND OLD.status IN ('scheduled', 'confirmed') THEN
    PERFORM create_notification(NEW.org_id, NEW.owner_id, 'reuniao_agendada',
      'Reunião cancelada: ' || NEW.title,
      'Era em ' || v_antes || '.' || COALESCE(' ' || rtrim(NULLIF(btrim(NEW.cancel_reason), ''), '.') || '.', ''), 'appointment', NEW.id);
  ELSIF v_avisa AND NEW.starts_at IS DISTINCT FROM OLD.starts_at AND NEW.status IN ('scheduled', 'confirmed') THEN
    PERFORM create_notification(NEW.org_id, NEW.owner_id, 'reuniao_agendada',
      'Reunião remarcada: ' || NEW.title, 'De ' || v_antes || ' para ' || v_quando || '.', 'appointment', NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_appointment_eventos'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_assistente_conversas_teto()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  DELETE FROM public.assistente_conversas
  WHERE user_id = NEW.user_id
    AND id NOT IN (
      SELECT id FROM public.assistente_conversas
      WHERE user_id = NEW.user_id
      ORDER BY updated_at DESC
      LIMIT 100
    );
  RETURN NULL;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_assistente_conversas_teto'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_call_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id UUID; v_titulo TEXT;
BEGIN
  NEW.updated_at := now();
  IF NEW.status IN ('completed', 'busy', 'failed', 'no_answer', 'canceled') AND NEW.activity_id IS NULL AND NEW.contact_id IS NOT NULL THEN
    v_titulo := CASE NEW.direction WHEN 'inbound' THEN 'Ligação recebida' ELSE 'Ligação feita pela IA' END
      || CASE NEW.status WHEN 'completed' THEN '' WHEN 'no_answer' THEN ' (não atendeu)' WHEN 'busy' THEN ' (ocupado)' ELSE ' (' || NEW.status || ')' END;
    INSERT INTO public.activities (org_id, type, title, body, contact_id, deal_id, user_id, due_date, completed_at)
    VALUES (NEW.org_id, 'call', v_titulo, NEW.summary, NEW.contact_id, NEW.deal_id, NEW.created_by, coalesce(NEW.started_at, NEW.created_at), now())
    RETURNING id INTO v_id;
    NEW.activity_id := v_id;
  ELSIF NEW.activity_id IS NOT NULL AND NEW.summary IS DISTINCT FROM OLD.summary THEN
    UPDATE public.activities SET body = NEW.summary WHERE id = NEW.activity_id;
  END IF;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_call_activity'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_deal_closed_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status IN ('won', 'lost') THEN
    IF TG_OP = 'INSERT' THEN
      -- Importação manda a data real; sem ela, a criação do negócio é melhor
      -- palpite que "agora" (um ganho de 2024 importado hoje não é receita de hoje).
      NEW.closed_at := COALESCE(NEW.closed_at, NEW.created_at, now());
    ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
      -- Acabou de ganhar ou perder; se quem atualizou mandou a data, vale a dela.
      NEW.closed_at := CASE WHEN NEW.closed_at IS DISTINCT FROM OLD.closed_at THEN COALESCE(NEW.closed_at, now()) ELSE now() END;
    ELSE
      NEW.closed_at := COALESCE(NEW.closed_at, OLD.closed_at, now());
    END IF;
  ELSE
    NEW.closed_at := NULL;
  END IF;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_deal_closed_at'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_enqueue_contact_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.import_id is not null then return new; end if;
  -- A sincronização com o sistema da empresa não dispara automação.
  if public.escrita_da_sincronizacao() or new.source = 'sincronizacao' then return new; end if;
  perform enqueue_automations(new.org_id, 'contact_created', to_jsonb(new));
  return new;
exception when others then raise warning 'tg_enqueue_contact_created falhou: %', sqlerrm; return new;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_enqueue_contact_created'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_enqueue_deal_closed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.enqueue_automations(NEW.org_id, 'deal_' || NEW.status::text, to_jsonb(NEW));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_enqueue_deal_closed falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_enqueue_deal_closed'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_enqueue_deal_stage_changed()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.stage_id is not distinct from old.stage_id then return new; end if;
  perform enqueue_automations(new.org_id, 'deal_stage_changed', to_jsonb(new));
  return new;
exception when others then raise warning 'tg_enqueue_deal_stage_changed falhou: %', sqlerrm; return new;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_enqueue_deal_stage_changed'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_enqueue_message_received()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.direction <> 'inbound' or new.is_internal_note = true or new.is_from_ai = true then return new; end if;
  perform enqueue_automations(new.org_id, 'message_received', to_jsonb(new));
  return new;
exception when others then raise warning 'tg_enqueue_message_received falhou: %', sqlerrm; return new;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_enqueue_message_received'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_enqueue_tag_added()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid;
begin
  select c.org_id into v_org from contacts c where c.id = new.contact_id;
  if v_org is null then return new; end if;
  perform enqueue_automations(v_org, 'tag_added', jsonb_build_object('contact_id', new.contact_id, 'tag_id', new.tag_id));
  return new;
exception when others then raise warning 'tg_enqueue_tag_added falhou: %', sqlerrm; return new;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_enqueue_tag_added'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_etapa_com_negocio()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF EXISTS (SELECT 1 FROM public.deals WHERE stage_id = OLD.id) THEN
    RAISE EXCEPTION 'A etapa "%" tem negócios. Mova os negócios para outra etapa antes de removê-la.', OLD.name
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN OLD;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_etapa_com_negocio'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_import_concluida()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rotulo TEXT := CASE NEW.kind WHEN 'contacts' THEN 'contatos' WHEN 'companies' THEN 'empresas' WHEN 'deals' THEN 'negócios' ELSE 'atividades' END;
  v_criados INT := COALESCE((NEW.stats->>'created')::int, 0);
  v_atualizados INT := COALESCE((NEW.stats->>'updated')::int, 0);
  v_erros INT := COALESCE((NEW.stats->>'error')::int, 0);
BEGIN
  IF NEW.status <> 'completed' OR OLD.status = 'completed' THEN RETURN NEW; END IF;
  IF NEW.created_by IS NULL THEN RETURN NEW; END IF;
  PERFORM create_notification(NEW.org_id, NEW.created_by, 'importacao_concluida',
    'Importação concluída: ' || v_criados || ' ' || v_rotulo || ' novos',
    v_atualizados || ' atualizados, ' || v_erros || ' com erro.', 'import', NEW.id);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_import_concluida falhou: %', SQLERRM;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_import_concluida'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_knowledge_documents_status()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN NEW.is_active := (NEW.status = 'approved'); NEW.updated_at := now(); RETURN NEW; END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_knowledge_documents_status'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_log_deal_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_cfg JSONB;
  v_origem TEXT;
  v_motivo TEXT;
  v_de TEXT;
  v_para TEXT;
  v_titulo TEXT;
  v_corpo TEXT;
  v_quem TEXT;
  v_user UUID;
BEGIN
  SELECT history_settings INTO v_cfg FROM public.organizations WHERE id = NEW.org_id;
  v_cfg := COALESCE(v_cfg, '{}'::jsonb);

  v_user := auth.uid();
  v_origem := NULLIF(current_setting('app.deal_origem', true), '');
  IF v_origem IS NULL THEN
    v_origem := CASE WHEN v_user IS NULL THEN 'automacao' ELSE 'usuario' END;
  END IF;
  IF v_origem NOT IN ('usuario', 'ia', 'automacao') THEN
    v_origem := 'automacao';
  END IF;
  IF COALESCE((v_cfg -> 'origins' ->> v_origem)::boolean, true) = false THEN
    RETURN NEW;
  END IF;

  v_motivo := NULLIF(current_setting('app.deal_motivo', true), '');
  v_quem := CASE v_origem
    WHEN 'ia' THEN 'pela IA'
    WHEN 'automacao' THEN 'por automação'
    ELSE COALESCE((SELECT 'por ' || full_name FROM public.profiles WHERE id = v_user), 'pela equipe')
  END;

  IF NEW.stage_id IS DISTINCT FROM OLD.stage_id
     AND COALESCE((v_cfg ->> 'stage_changes')::boolean, true) THEN
    SELECT name INTO v_de FROM public.pipeline_stages WHERE id = OLD.stage_id;
    SELECT name INTO v_para FROM public.pipeline_stages WHERE id = NEW.stage_id;
    v_titulo := 'Movido para ' || COALESCE(v_para, 'sem etapa');
    v_corpo := 'De ' || COALESCE(v_de, 'sem etapa') || ' para ' || COALESCE(v_para, 'sem etapa') || ', ' || v_quem
      || CASE WHEN v_motivo IS NULL THEN '.' ELSE '. Motivo: ' || v_motivo END;
    INSERT INTO public.activities (org_id, type, title, body, contact_id, deal_id, company_id, user_id, is_demo)
    VALUES (NEW.org_id, 'stage_change', v_titulo, v_corpo, NEW.contact_id, NEW.id, NEW.company_id, v_user, COALESCE(NEW.is_demo, false));
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND COALESCE((v_cfg ->> 'status_changes')::boolean, true) THEN
    v_titulo := CASE NEW.status::text
      WHEN 'won' THEN 'Negócio ganho'
      WHEN 'lost' THEN 'Negócio perdido'
      ELSE 'Negócio reaberto'
    END;
    v_corpo := v_titulo || ' ' || v_quem
      || CASE WHEN v_motivo IS NULL THEN '.' ELSE '. Motivo: ' || v_motivo END;
    INSERT INTO public.activities (org_id, type, title, body, contact_id, deal_id, company_id, user_id, is_demo)
    VALUES (NEW.org_id, 'stage_change', v_titulo, v_corpo, NEW.contact_id, NEW.id, NEW.company_id, v_user, COALESCE(NEW.is_demo, false));
  END IF;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_log_deal_change falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_log_deal_change'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_notify_contact_assigned()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.mudanca_de_importacao(TG_OP, NEW.import_id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.import_id END) THEN RETURN NEW; END IF;
  IF NEW.owner_id IS NULL OR NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id THEN RETURN NEW; END IF;
  IF auth.uid() = NEW.owner_id THEN RETURN NEW; END IF;
  IF current_setting('app.carteira_sem_avisos', true) = '1' THEN RETURN NEW; END IF;
  -- Lead novo: tg_notify_new_lead já avisa o responsável.
  IF TG_OP = 'INSERT' AND (NEW.status = 'lead' OR NEW.source = 'capture_form') THEN RETURN NEW; END IF;
  PERFORM create_notification(NEW.org_id, NEW.owner_id, 'lead_atribuido', 'Lead atribuído a você',
    trim(COALESCE(NEW.first_name, '') || ' ' || COALESCE(NEW.last_name, '')) || ' agora é seu contato.', 'contact', NEW.id);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_notify_contact_assigned falhou: %', SQLERRM;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_notify_contact_assigned'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_notify_conversation_assigned()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.assigned_to IS NULL OR NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN
    RETURN NEW;
  END IF;
  IF auth.uid() = NEW.assigned_to THEN
    RETURN NEW;
  END IF;
  IF current_setting('app.carteira_sem_avisos', true) = '1' THEN
    RETURN NEW;
  END IF;
  PERFORM create_notification(
    NEW.org_id, NEW.assigned_to, 'conversa_atribuida',
    'Conversa atribuída a você',
    'A conversa com ' || COALESCE(NEW.channel_contact_name, NEW.phone_number, 'um contato') || ' agora é sua.',
    'conversation', NEW.id
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_notify_conversation_assigned falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_notify_conversation_assigned'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_notify_deal_assigned()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.mudanca_de_importacao(TG_OP, NEW.import_id, CASE WHEN TG_OP = 'UPDATE' THEN OLD.import_id END) THEN RETURN NEW; END IF;
  IF NEW.owner_id IS NULL OR NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id THEN RETURN NEW; END IF;
  IF auth.uid() = NEW.owner_id THEN RETURN NEW; END IF;
  IF current_setting('app.carteira_sem_avisos', true) = '1' THEN RETURN NEW; END IF;
  -- Negócio aberto sozinho junto com o lead: quem recebeu o lead já foi avisado.
  IF TG_OP = 'INSERT' AND auth.uid() IS NULL AND EXISTS (
    SELECT 1 FROM public.contacts c WHERE c.id = NEW.contact_id AND c.owner_id = NEW.owner_id
  ) THEN RETURN NEW; END IF;
  PERFORM create_notification(NEW.org_id, NEW.owner_id, 'negocio_atribuido', 'Negócio atribuído a você',
    'O negócio "' || NEW.title || '" agora é seu.', 'deal', NEW.id);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_notify_deal_assigned falhou: %', SQLERRM;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_notify_deal_assigned'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_notify_deal_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_type text; v_title text;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status not in ('won', 'lost') then return new; end if;
  if new.status = 'won' then v_type := 'deal_ganho'; v_title := 'Negócio ganho: ' || new.title;
  else v_type := 'deal_perdido'; v_title := 'Negócio perdido: ' || new.title; end if;
  if new.owner_id is not null then
    perform create_notification(new.org_id, new.owner_id, v_type, v_title, null, 'deal', new.id);
  else
    perform notify_org_admins(new.org_id, v_type, v_title, null, 'deal', new.id);
  end if;
  return new;
exception when others then raise warning 'tg_notify_deal_status falhou: %', sqlerrm; return new;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_notify_deal_status'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_notify_human_takeover()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r record;
  v_body text;
  v_notified boolean := false;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status OR NEW.status <> 'human_takeover' THEN RETURN NEW; END IF;
  IF auth.uid() IS NOT NULL OR current_setting('flow.respondida_por_fora', true) = 'sim' THEN RETURN NEW; END IF;

  v_body := concat_ws(' ',
    COALESCE(
      (SELECT NULLIF(btrim(concat_ws(' ', c.first_name, c.last_name)), '') FROM contacts c WHERE c.id = NEW.contact_id),
      NULLIF(btrim(NEW.channel_contact_name), ''), NEW.phone_number, 'Um cliente'
    ) || ' espera uma pessoa da equipe.',
    NULLIF(current_setting('flow.motivo_da_transferencia', true), ''));

  IF NEW.assigned_to IS NOT NULL THEN
    PERFORM create_notification(NEW.org_id, NEW.assigned_to, 'ia_acionou_humano',
      'Atendimento humano solicitado', v_body, 'whatsapp_conversation', NEW.id);
    RETURN NEW;
  END IF;

  IF NEW.team_id IS NOT NULL THEN
    FOR r IN
      SELECT tm.user_id FROM team_members tm JOIN profiles p ON p.id = tm.user_id
       WHERE tm.team_id = NEW.team_id AND p.is_active
    LOOP
      PERFORM create_notification(NEW.org_id, r.user_id, 'ia_acionou_humano',
        'Atendimento humano solicitado', v_body, 'whatsapp_conversation', NEW.id);
      v_notified := true;
    END LOOP;
    IF v_notified THEN RETURN NEW; END IF;
  END IF;

  PERFORM notify_org_admins(NEW.org_id, 'ia_acionou_humano',
    'Atendimento humano solicitado', v_body, 'whatsapp_conversation', NEW.id);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'tg_notify_human_takeover falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_notify_human_takeover'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_notify_new_lead()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_name text;
begin
  if new.import_id is not null then return new; end if;
  if not (coalesce(new.source, '') = 'capture_form' or new.status = 'lead') then return new; end if;
  v_name := trim(coalesce(new.first_name, '') || ' ' || coalesce(new.last_name, ''));
  if v_name = '' then v_name := coalesce(new.email, 'sem nome'); end if;
  if new.owner_id is not null then
    perform create_notification(new.org_id, new.owner_id, 'novo_lead', 'Novo lead: ' || v_name, null, 'contact', new.id);
  else
    perform notify_org_admins(new.org_id, 'novo_lead', 'Novo lead: ' || v_name, null, 'contact', new.id);
  end if;
  return new;
exception when others then raise warning 'tg_notify_new_lead falhou: %', sqlerrm; return new;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_notify_new_lead'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_notify_task_assigned()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.mudanca_de_importacao(tg_op, new.import_id, case when tg_op = 'UPDATE' then old.import_id end) then return new; end if;
  if new.type <> 'task' or new.user_id is null then return new; end if;
  if tg_op = 'UPDATE' and new.user_id is not distinct from old.user_id then return new; end if;
  if current_setting('app.carteira_sem_avisos', true) = '1' then return new; end if;
  perform create_notification(new.org_id, new.user_id, 'tarefa_atribuida', 'Tarefa atribuída: ' || new.title, null, 'activity', new.id);
  return new;
exception when others then raise warning 'tg_notify_task_assigned falhou: %', sqlerrm; return new;
end; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_notify_task_assigned'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_recusar_conta_modelo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
begin
  if exists (select from public.distribuicao)
     or not exists (select from pg_catalog.pg_trigger t
                     where t.tgrelid = tg_relid and t.tgname = tg_name) then
    raise exception 'distribuicao_cadastro_bloqueado';
  end if;
  return new;
end;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_recusar_conta_modelo'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tg_sales_goal_periodo()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.period_start IS NULL THEN
    NEW.period_start := make_date(NEW.period_year, NEW.period_month, 1);
    NEW.period_end := (NEW.period_start + interval '1 month' - interval '1 day')::date;
  END IF;
  NEW.period_month := extract(month FROM NEW.period_start)::int;
  NEW.period_year := extract(year FROM NEW.period_start)::int;
  RETURN NEW;
END; $function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tg_sales_goal_periodo'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.tirar_da_equipe(p_org uuid, p_user uuid, p_repassar boolean, p_para uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('equipe:' || p_org::text, 0));
  UPDATE public.profiles SET is_active = false, status = 'offline', updated_at = now()
   WHERE id = p_user AND org_id = p_org;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não achei essa pessoa na sua empresa.' USING ERRCODE = 'P0001';
  END IF;
  PERFORM public.exigir_um_administrador(p_org);
  UPDATE public.profiles
     SET manager_id = (SELECT g.id FROM public.profiles g WHERE g.id = p_para AND g.crm_role = 'gerente' AND g.is_active),
         updated_at = now()
   WHERE org_id = p_org AND manager_id = p_user;
  UPDATE public.convites SET cancelado_em = now()
   WHERE org_id = p_org AND convidado_por = p_user AND aceito_em IS NULL AND cancelado_em IS NULL;
  IF NOT p_repassar THEN
    RETURN NULL;
  END IF;
  RETURN public.repassar_carteira(p_org, p_user, p_para);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='tirar_da_equipe'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.trazer_disparo_para_a_conversa()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_ligados uuid[];
BEGIN
  WITH ligados AS (
    UPDATE public.campaign_recipients r SET conversation_id = c.id
      FROM public.conversations c
     WHERE c.id = NEW.conversation_id AND r.org_id = c.org_id AND r.status = 'sent' AND r.conversation_id IS NULL
       AND COALESCE(public.telefone_chave(r.phone_number), r.phone_number) = COALESCE(public.telefone_chave(c.phone_number), c.phone_number)
       AND (r.channel_account_id IS NULL OR c.channel_account_id IS NULL OR r.channel_account_id = c.channel_account_id)
       AND r.sent_content IS NOT NULL AND r.sent_at > now() - interval '30 days'
    RETURNING r.id)
  SELECT array_agg(id) INTO v_ligados FROM ligados;
  IF v_ligados IS NOT NULL THEN
    PERFORM public.mostrar_disparos(v_ligados, NEW.sent_at - interval '1 millisecond');
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'trazer_disparo_para_a_conversa falhou: %', SQLERRM;
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='trazer_disparo_para_a_conversa'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.url_do_projeto()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'vault'
AS $function$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url' LIMIT 1;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='url_do_projeto'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.user_belongs_to_org(_org_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _org_id IS NOT NULL AND _org_id = public.current_org_id();
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='user_belongs_to_org'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.vault_update_secret(secret_id uuid, new_secret text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  PERFORM public.exigir_instalacao();
  PERFORM vault.update_secret(secret_id, new_secret);
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='vault_update_secret'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.ve_a_empresa_toda()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.profiles p
      JOIN public.organizations o ON o.id = p.org_id
     WHERE p.id = auth.uid()
       AND (p.crm_role = 'diretor'
            OR o.carteira_dos_vendedores = 'todos'
            OR public.has_role(p.id, 'admin'::public.app_role))
  );
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ve_a_empresa_toda'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.ve_sem_responsavel()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
      FROM public.profiles p
      JOIN public.organizations o ON o.id = p.org_id
     WHERE p.id = auth.uid()
       AND (p.crm_role = 'gerente' OR o.distribuicao_leads = 'fila')
  );
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='ve_sem_responsavel'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_contato_json(p_contact uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'id', c.id, 'first_name', c.first_name, 'last_name', c.last_name,
    'name', trim(concat(c.first_name, ' ', coalesce(c.last_name, ''))),
    'email', c.email, 'phone', c.phone, 'whatsapp', c.whatsapp_phone, 'status', c.status,
    'source', c.source, 'lead_score', c.lead_score,
    'company', CASE WHEN co.id IS NULL THEN NULL ELSE jsonb_build_object('id', co.id, 'name', co.name) END,
    'custom_fields', c.custom_fields, 'created_at', c.created_at))
  FROM contacts c LEFT JOIN companies co ON co.id = c.company_id
  WHERE c.id = p_contact;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_contato_json'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_negocio_json(p_deal uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT jsonb_strip_nulls(jsonb_build_object(
    'id', d.id,
    'title', d.title,
    'value', d.value,
    'currency', d.currency,
    'status', d.status,
    'probability', d.probability,
    'close_date', CASE WHEN d.status = 'won' AND d.closed_at IS NOT NULL
                       THEN (d.closed_at AT TIME ZONE 'America/Sao_Paulo')::date ELSE d.close_date END,
    'closed_at', d.closed_at,
    'pipeline', CASE WHEN f.id IS NULL THEN NULL ELSE jsonb_build_object('id', f.id, 'name', f.name) END,
    'stage', CASE WHEN s.id IS NULL THEN NULL
                  ELSE jsonb_strip_nulls(jsonb_build_object('id', s.id, 'name', s.name, 'win_probability', s.win_probability)) END,
    'owner', CASE WHEN p.id IS NULL THEN NULL
                  ELSE jsonb_strip_nulls(jsonb_build_object('id', p.id, 'name', p.full_name, 'email', p.email)) END,
    'loss_reason', lr.label,
    'custom_fields', d.custom_fields,
    'created_at', d.created_at,
    'updated_at', d.updated_at
  ))
  FROM deals d
  LEFT JOIN pipeline_stages s ON s.id = d.stage_id
  LEFT JOIN pipelines f ON f.id = s.pipeline_id
  LEFT JOIN profiles p ON p.id = d.owner_id
  LEFT JOIN loss_reasons lr ON lr.id = d.loss_reason_id
  WHERE d.id = p_deal;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_negocio_json'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_on_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(NEW.is_demo, false) THEN
    RETURN NEW;
  END IF;
  PERFORM enqueue_webhook_event(NEW.org_id, 'activity.created', jsonb_strip_nulls(jsonb_build_object(
    'activity', jsonb_strip_nulls(jsonb_build_object(
      'id', NEW.id, 'type', NEW.type, 'title', NEW.title, 'body', NEW.body,
      'due_date', NEW.due_date, 'deal_id', NEW.deal_id, 'created_at', NEW.created_at)),
    'contact', CASE WHEN NEW.contact_id IS NULL THEN NULL ELSE webhook_contato_json(NEW.contact_id) END)));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_on_activity'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_on_contact()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(NEW.is_demo, false) OR NEW.merged_into_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  -- A sincronização com o sistema da empresa não dispara webhook.
  IF public.escrita_da_sincronizacao() OR (TG_OP = 'INSERT' AND NEW.source = 'sincronizacao') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.first_name IS NOT DISTINCT FROM OLD.first_name
     AND NEW.last_name IS NOT DISTINCT FROM OLD.last_name
     AND NEW.email IS NOT DISTINCT FROM OLD.email
     AND NEW.phone IS NOT DISTINCT FROM OLD.phone
     AND NEW.whatsapp_phone IS NOT DISTINCT FROM OLD.whatsapp_phone
     AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id
     AND NEW.status IS NOT DISTINCT FROM OLD.status
     AND NEW.custom_fields IS NOT DISTINCT FROM OLD.custom_fields THEN
    RETURN NEW;
  END IF;
  PERFORM enqueue_webhook_event(NEW.org_id,
    CASE WHEN TG_OP = 'INSERT' THEN 'contact.created' ELSE 'contact.updated' END,
    jsonb_build_object('contact', webhook_contato_json(NEW.id)));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_on_contact'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_on_conversation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_evento TEXT;
BEGIN
  IF coalesce(NEW.is_demo, false) THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN v_evento := 'conversation.started';
  ELSIF NEW.status = 'human_takeover' AND OLD.status IS DISTINCT FROM 'human_takeover' THEN v_evento := 'conversation.handoff';
  ELSE RETURN NEW; END IF;
  PERFORM enqueue_webhook_event(NEW.org_id, v_evento, jsonb_strip_nulls(jsonb_build_object(
    'conversation', jsonb_build_object('id', NEW.id, 'channel', coalesce(NEW.channel, 'whatsapp'), 'provider', NEW.provider, 'phone', NEW.phone_number, 'status', NEW.status, 'assigned_to', NEW.assigned_to, 'deal_id', NEW.deal_id),
    'contact', CASE WHEN NEW.contact_id IS NULL THEN NULL ELSE webhook_contato_json(NEW.contact_id) END
  )));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_on_conversation'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_on_deal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_eventos text[] := '{}';
  v_data    jsonb;
  v_evento  text;
BEGIN
  IF COALESCE(NEW.is_demo, false) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_eventos := ARRAY['deal.created'];
  ELSE
    IF NEW.stage_id IS DISTINCT FROM OLD.stage_id THEN
      v_eventos := v_eventos || 'deal.stage_changed'::text;
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('won', 'lost') THEN
      v_eventos := v_eventos || CASE WHEN NEW.status = 'won' THEN 'deal.won' ELSE 'deal.lost' END;
    END IF;
    IF v_eventos = '{}' AND (NEW.status, NEW.title, NEW.value, NEW.currency, NEW.close_date, NEW.contact_id, NEW.company_id, NEW.custom_fields)
         IS DISTINCT FROM (OLD.status, OLD.title, OLD.value, OLD.currency, OLD.close_date, OLD.contact_id, OLD.company_id, OLD.custom_fields) THEN
      v_eventos := ARRAY['deal.updated'];
    END IF;
  END IF;
  -- A maioria das gravações (a previsão da IA, por exemplo) não é novidade para ninguém de fora.
  IF v_eventos = '{}' THEN
    RETURN NEW;
  END IF;

  v_data := jsonb_strip_nulls(jsonb_build_object(
    'deal', webhook_negocio_json(NEW.id),
    'contact', CASE WHEN NEW.contact_id IS NULL THEN NULL ELSE webhook_contato_json(NEW.contact_id) END
  ));
  FOREACH v_evento IN ARRAY v_eventos LOOP
    PERFORM enqueue_webhook_event(NEW.org_id, v_evento, CASE WHEN v_evento = 'deal.stage_changed'
      THEN v_data || jsonb_build_object('previous_stage',
        (SELECT jsonb_build_object('id', s.id, 'name', s.name) FROM pipeline_stages s WHERE s.id = OLD.stage_id))
      ELSE v_data END);
  END LOOP;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_on_deal'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_on_deal_assigned()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(NEW.is_demo, false) OR NEW.owner_id IS NULL OR NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id THEN RETURN NEW; END IF;
  PERFORM enqueue_webhook_event(NEW.org_id, 'deal.assigned', jsonb_strip_nulls(jsonb_build_object(
    'deal', webhook_negocio_json(NEW.id),
    'owner', (SELECT jsonb_build_object('id', p.id, 'name', p.full_name, 'email', p.email) FROM profiles p WHERE p.id = NEW.owner_id),
    'contact', CASE WHEN NEW.contact_id IS NULL THEN NULL ELSE webhook_contato_json(NEW.contact_id) END
  )));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_on_deal_assigned'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_on_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_conv record;
BEGIN
  IF coalesce(NEW.is_demo, false) OR coalesce(NEW.is_internal_note, false) OR NEW.status = 'failed'
     OR NEW.origem IN ('campanha', 'lembrete') THEN
    RETURN NEW;
  END IF;
  SELECT id, contact_id, channel, provider, phone_number INTO v_conv FROM conversations WHERE id = NEW.conversation_id;

  PERFORM enqueue_webhook_event(NEW.org_id, CASE NEW.direction WHEN 'inbound' THEN 'message.received' ELSE 'message.sent' END,
    jsonb_strip_nulls(jsonb_build_object(
      'message', jsonb_strip_nulls(jsonb_build_object(
        'id', NEW.id, 'type', NEW.type, 'content', NEW.content, 'media_url', NEW.media_url,
        'is_from_ai', NEW.is_from_ai, 'created_at', NEW.created_at
      )),
      'conversation', jsonb_build_object(
        'id', v_conv.id, 'channel', coalesce(v_conv.channel, 'whatsapp'), 'provider', v_conv.provider, 'phone', v_conv.phone_number
      ),
      'contact', CASE WHEN v_conv.contact_id IS NULL THEN NULL ELSE webhook_contato_json(v_conv.contact_id) END
    )));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_on_message'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

CREATE OR REPLACE FUNCTION public.webhook_on_nps()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF coalesce(NEW.is_demo, false) OR NEW.score IS NULL
     OR (TG_OP = 'UPDATE' AND OLD.score IS NOT DISTINCT FROM NEW.score) THEN
    RETURN NEW;
  END IF;
  PERFORM enqueue_webhook_event(NEW.org_id, 'nps.submitted', jsonb_strip_nulls(jsonb_build_object(
    'nps', jsonb_strip_nulls(jsonb_build_object(
      'id', NEW.id, 'score', NEW.score, 'comment', NEW.comment, 'channel', NEW.channel,
      'category', CASE WHEN NEW.score >= 9 THEN 'promoter' WHEN NEW.score >= 7 THEN 'passive' ELSE 'detractor' END,
      'responded_at', NEW.responded_at)),
    'contact', CASE WHEN NEW.contact_id IS NULL THEN NULL ELSE webhook_contato_json(NEW.contact_id) END)));
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$function$;

DO $restore_acl$
DECLARE nova_oid oid; assinatura text;
BEGIN
  SELECT p.oid, p.oid::regprocedure::text INTO STRICT nova_oid, assinatura
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='webhook_on_nps'
    AND NOT EXISTS (SELECT 1 FROM restore_seen_routines s WHERE s.oid=p.oid);
  INSERT INTO restore_seen_routines VALUES (nova_oid);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO PUBLIC;', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "anon";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "authenticated";', assinatura);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO "service_role";', assinatura);
END;
$restore_acl$;

ALTER TABLE "drizzle"."__drizzle_migrations" ALTER COLUMN "id" SET DEFAULT nextval('drizzle.__drizzle_migrations_id_seq'::regclass);

ALTER TABLE "public"."activities" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."activities" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."activities" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."activities" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."agent_action_runs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."agent_action_runs" ALTER COLUMN "input" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."agent_action_runs" ALTER COLUMN "status" SET DEFAULT 'running'::text;

ALTER TABLE "public"."agent_action_runs" ALTER COLUMN "started_at" SET DEFAULT now();

ALTER TABLE "public"."ai_knowledge_faqs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."ai_knowledge_faqs" ALTER COLUMN "order" SET DEFAULT 0;

ALTER TABLE "public"."ai_knowledge_faqs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."ai_knowledge_objections" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."ai_knowledge_objections" ALTER COLUMN "order" SET DEFAULT 0;

ALTER TABLE "public"."ai_knowledge_objections" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "is_active" SET DEFAULT false;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "agent_name" SET DEFAULT 'Assistente'::text;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "agent_tone" SET DEFAULT 'profissional'::text;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "agent_objective" SET DEFAULT ''::text;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "system_prompt" SET DEFAULT ''::text;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "prompt_version" SET DEFAULT 1;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "fallback_message" SET DEFAULT 'Aguarde, um atendente irá ajudar em breve.'::text;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "context_window_size" SET DEFAULT 20;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "response_delay_ms" SET DEFAULT 1500;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "cooldown_ms" SET DEFAULT 3000;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "max_ai_turns_before_human" SET DEFAULT 10;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "working_hours" SET DEFAULT '{"end": "18:00", "days": [1, 2, 3, 4, 5], "start": "08:00"}'::jsonb;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "human_trigger_rules" SET DEFAULT '{"keywords": [], "max_no_understand": 3, "negative_sentiment": false}'::jsonb;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "voice_enabled" SET DEFAULT false;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "voice_response_mode" SET DEFAULT 'reply_to_audio'::text;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "funnel_actions" SET DEFAULT '{"mode": "auto", "enabled": true, "allowed_stage_ids": []}'::jsonb;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "outreach" SET DEFAULT '{"instruction": "", "template_name": null, "template_language": "pt_BR"}'::jsonb;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "analysis" SET DEFAULT '{"enabled": true, "every_messages": 5, "min_confidence": 70}'::jsonb;

ALTER TABLE "public"."ai_messaging_config" ALTER COLUMN "retomada_desde" SET DEFAULT now();

ALTER TABLE "public"."ai_prompt_versions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."ai_prompt_versions" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."ai_source_profiles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."ai_source_profiles" ALTER COLUMN "instruction" SET DEFAULT ''::text;

ALTER TABLE "public"."ai_source_profiles" ALTER COLUMN "outreach_instruction" SET DEFAULT ''::text;

ALTER TABLE "public"."ai_source_profiles" ALTER COLUMN "funnel_mode" SET DEFAULT 'inherit'::text;

ALTER TABLE "public"."ai_source_profiles" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."ai_source_profiles" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."ai_source_profiles" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."api_keys" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."api_keys" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."api_keys" ALTER COLUMN "scopes" SET DEFAULT '{}'::text[];

ALTER TABLE "public"."api_keys" ALTER COLUMN "rate_limit_per_minute" SET DEFAULT 120;

ALTER TABLE "public"."api_keys_registry" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."api_keys_registry" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."api_keys_registry" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."api_keys_registry" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."api_rate_limits" ALTER COLUMN "count" SET DEFAULT 0;

ALTER TABLE "public"."api_request_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."api_request_logs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."appointments" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."appointments" ALTER COLUMN "timezone" SET DEFAULT 'America/Sao_Paulo'::text;

ALTER TABLE "public"."appointments" ALTER COLUMN "status" SET DEFAULT 'scheduled'::text;

ALTER TABLE "public"."appointments" ALTER COLUMN "source" SET DEFAULT 'manual'::text;

ALTER TABLE "public"."appointments" ALTER COLUMN "calendar_sync_status" SET DEFAULT 'none'::text;

ALTER TABLE "public"."appointments" ALTER COLUMN "metadata" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."appointments" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."appointments" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."assistente_conversas" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."assistente_conversas" ALTER COLUMN "mensagens" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."assistente_conversas" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."assistente_conversas" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "tipo" SET DEFAULT 'prompt_ia'::text;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "status" SET DEFAULT 'gerando'::text;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "versao_base" SET DEFAULT 0;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "mudancas" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "sugestoes" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "perguntas" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "o_que_testar" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "editada" SET DEFAULT false;

ALTER TABLE "public"."assistente_propostas" ALTER COLUMN "criada_em" SET DEFAULT now();

ALTER TABLE "public"."assistente_uso" ALTER COLUMN "usos" SET DEFAULT 0;

ALTER TABLE "public"."audit_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."audit_logs" ALTER COLUMN "meta" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."audit_logs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."automation_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."automation_logs" ALTER COLUMN "ran_at" SET DEFAULT now();

ALTER TABLE "public"."automations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."automations" ALTER COLUMN "is_active" SET DEFAULT false;

ALTER TABLE "public"."automations" ALTER COLUMN "trigger" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."automations" ALTER COLUMN "conditions" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."automations" ALTER COLUMN "actions" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."automations" ALTER COLUMN "run_count" SET DEFAULT 0;

ALTER TABLE "public"."automations" ALTER COLUMN "error_count" SET DEFAULT 0;

ALTER TABLE "public"."automations" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."automations" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."automations" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "provider" SET DEFAULT 'nylas'::text;

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "calendar_id" SET DEFAULT 'primary'::text;

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "status" SET DEFAULT 'connected'::text;

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "sync_enabled" SET DEFAULT true;

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "create_meet" SET DEFAULT true;

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."calendar_integrations" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."calendar_oauth_states" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."calls" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."calls" ALTER COLUMN "status" SET DEFAULT 'queued'::text;

ALTER TABLE "public"."calls" ALTER COLUMN "purpose" SET DEFAULT 'sales'::text;

ALTER TABLE "public"."calls" ALTER COLUMN "transcript" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."calls" ALTER COLUMN "metadata" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."calls" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."calls" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."campaign_recipients" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."campaign_recipients" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."campaigns" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."campaigns" ALTER COLUMN "status" SET DEFAULT 'draft'::text;

ALTER TABLE "public"."campaigns" ALTER COLUMN "variables" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."campaigns" ALTER COLUMN "audience_type" SET DEFAULT 'group'::text;

ALTER TABLE "public"."campaigns" ALTER COLUMN "audience_config" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."campaigns" ALTER COLUMN "total_recipients" SET DEFAULT 0;

ALTER TABLE "public"."campaigns" ALTER COLUMN "sent_count" SET DEFAULT 0;

ALTER TABLE "public"."campaigns" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."campaigns" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."campaigns" ALTER COLUMN "provider" SET DEFAULT 'meta_official'::text;

ALTER TABLE "public"."campaigns" ALTER COLUMN "channel" SET DEFAULT 'whatsapp'::text;

ALTER TABLE "public"."capture_forms" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."capture_forms" ALTER COLUMN "fields" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."capture_forms" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."capture_forms" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."capture_forms" ALTER COLUMN "source_default" SET DEFAULT 'capture_form'::text;

ALTER TABLE "public"."capture_forms" ALTER COLUMN "theme" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."capture_forms" ALTER COLUMN "submissions_count" SET DEFAULT 0;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "channel" SET DEFAULT 'whatsapp'::text;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "label" SET DEFAULT ''::text;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "role" SET DEFAULT 'passivo'::text;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "ai_enabled" SET DEFAULT true;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "ai_instruction" SET DEFAULT ''::text;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "ai_funnel_mode" SET DEFAULT 'inherit'::text;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "notifications_default" SET DEFAULT false;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."channel_accounts" ALTER COLUMN "provider_failures" SET DEFAULT 0;

ALTER TABLE "public"."channel_distribution_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."channel_distribution_configs" ALTER COLUMN "distribution_mode" SET DEFAULT 'open_queue'::distribution_mode;

ALTER TABLE "public"."channel_distribution_configs" ALTER COLUMN "offline_timeout_minutes" SET DEFAULT 30;

ALTER TABLE "public"."channel_distribution_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."channel_distribution_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."companies" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."companies" ALTER COLUMN "custom_fields" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."companies" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."companies" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."companies" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."conexao_oauth_estados" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."contact_groups" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."contact_groups" ALTER COLUMN "type" SET DEFAULT 'fixed'::text;

ALTER TABLE "public"."contact_groups" ALTER COLUMN "criteria" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."contact_groups" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."contact_groups" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."contact_merges" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."contact_merges" ALTER COLUMN "merged_at" SET DEFAULT now();

ALTER TABLE "public"."contacts" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."contacts" ALTER COLUMN "first_name" SET DEFAULT ''::text;

ALTER TABLE "public"."contacts" ALTER COLUMN "status" SET DEFAULT 'lead'::contact_status;

ALTER TABLE "public"."contacts" ALTER COLUMN "lead_score" SET DEFAULT 0;

ALTER TABLE "public"."contacts" ALTER COLUMN "custom_fields" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."contacts" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."contacts" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."contacts" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."contacts" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."contacts" ALTER COLUMN "client_memory" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."conversation_imports" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."conversation_imports" ALTER COLUMN "total_conversations" SET DEFAULT 0;

ALTER TABLE "public"."conversation_imports" ALTER COLUMN "total_messages" SET DEFAULT 0;

ALTER TABLE "public"."conversation_imports" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."conversation_imports" ALTER COLUMN "started_at" SET DEFAULT now();

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "type" SET DEFAULT 'text'::text;

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "is_from_ai" SET DEFAULT false;

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "is_internal_note" SET DEFAULT false;

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "status" SET DEFAULT 'sent'::text;

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "sent_at" SET DEFAULT now();

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."conversation_messages" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."conversations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."conversations" ALTER COLUMN "status" SET DEFAULT 'ai_active'::conversation_status;

ALTER TABLE "public"."conversations" ALTER COLUMN "provider" SET DEFAULT 'evolution'::messaging_provider;

ALTER TABLE "public"."conversations" ALTER COLUMN "unread_count" SET DEFAULT 0;

ALTER TABLE "public"."conversations" ALTER COLUMN "tags" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."conversations" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."conversations" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."conversations" ALTER COLUMN "channel" SET DEFAULT 'whatsapp'::text;

ALTER TABLE "public"."conversations" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."conversations" ALTER COLUMN "sla_breached" SET DEFAULT false;

ALTER TABLE "public"."convites" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."convites" ALTER COLUMN "papel" SET DEFAULT 'member'::app_role;

ALTER TABLE "public"."convites" ALTER COLUMN "criado_em" SET DEFAULT now();

ALTER TABLE "public"."convites" ALTER COLUMN "expira_em" SET DEFAULT now() + '7 days'::interval;

ALTER TABLE "public"."crm_connections" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."crm_connections" ALTER COLUMN "auth_type" SET DEFAULT 'token'::text;

ALTER TABLE "public"."crm_connections" ALTER COLUMN "status" SET DEFAULT 'connected'::text;

ALTER TABLE "public"."crm_connections" ALTER COLUMN "structure" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."crm_connections" ALTER COLUMN "stage_map" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."crm_connections" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."crm_connections" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."crm_oauth_states" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."custom_field_definitions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."custom_field_definitions" ALTER COLUMN "options" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."custom_field_definitions" ALTER COLUMN "is_required" SET DEFAULT false;

ALTER TABLE "public"."custom_field_definitions" ALTER COLUMN "field_order" SET DEFAULT 0;

ALTER TABLE "public"."custom_field_definitions" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."deal_products" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."deal_products" ALTER COLUMN "quantity" SET DEFAULT 1;

ALTER TABLE "public"."deal_products" ALTER COLUMN "billing" SET DEFAULT 'one_time'::text;

ALTER TABLE "public"."deals" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."deals" ALTER COLUMN "value" SET DEFAULT 0;

ALTER TABLE "public"."deals" ALTER COLUMN "currency" SET DEFAULT 'BRL'::text;

ALTER TABLE "public"."deals" ALTER COLUMN "probability" SET DEFAULT 0;

ALTER TABLE "public"."deals" ALTER COLUMN "status" SET DEFAULT 'open'::deal_status;

ALTER TABLE "public"."deals" ALTER COLUMN "qualification" SET DEFAULT '{"need": null, "budget": null, "timeline": null, "authority": null}'::jsonb;

ALTER TABLE "public"."deals" ALTER COLUMN "custom_fields" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."deals" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."deals" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."deals" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."deals" ALTER COLUMN "ai_close_factors" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."distribuicao" ALTER COLUMN "id" SET DEFAULT true;

ALTER TABLE "public"."email_connections" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."email_connections" ALTER COLUMN "provider" SET DEFAULT 'gmail'::text;

ALTER TABLE "public"."email_connections" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."email_connections" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."email_sequence_enrollments" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."email_sequence_enrollments" ALTER COLUMN "status" SET DEFAULT 'active'::text;

ALTER TABLE "public"."email_sequence_enrollments" ALTER COLUMN "current_step" SET DEFAULT 0;

ALTER TABLE "public"."email_sequence_enrollments" ALTER COLUMN "enrolled_at" SET DEFAULT now();

ALTER TABLE "public"."email_sequence_enrollments" ALTER COLUMN "falhas" SET DEFAULT 0;

ALTER TABLE "public"."email_sequence_steps" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."email_sequence_steps" ALTER COLUMN "delay_days" SET DEFAULT 1;

ALTER TABLE "public"."email_sequence_steps" ALTER COLUMN "order" SET DEFAULT 0;

ALTER TABLE "public"."email_sequences" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."email_sequences" ALTER COLUMN "is_active" SET DEFAULT false;

ALTER TABLE "public"."email_sequences" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."email_settings" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."email_settings" ALTER COLUMN "provider" SET DEFAULT 'gmail'::text;

ALTER TABLE "public"."email_settings" ALTER COLUMN "domain_verified" SET DEFAULT false;

ALTER TABLE "public"."email_settings" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."email_settings" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."email_templates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."email_templates" ALTER COLUMN "body_html" SET DEFAULT ''::text;

ALTER TABLE "public"."email_templates" ALTER COLUMN "variables" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."email_templates" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."email_templates" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."emails" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."emails" ALTER COLUMN "direction" SET DEFAULT 'outbound'::text;

ALTER TABLE "public"."emails" ALTER COLUMN "to_emails" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."emails" ALTER COLUMN "status" SET DEFAULT 'draft'::text;

ALTER TABLE "public"."emails" ALTER COLUMN "open_count" SET DEFAULT 0;

ALTER TABLE "public"."emails" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."emails" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."emails" ALTER COLUMN "provider" SET DEFAULT 'gmail'::text;

ALTER TABLE "public"."envios_do_crm" ALTER COLUMN "enviado_em" SET DEFAULT now();

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "outbound_auth_type" SET DEFAULT 'none'::text;

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "outbound_auth_config" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "outbound_events" SET DEFAULT '{}'::text[];

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "outbound_field_mappings" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "inbound_token" SET DEFAULT gen_random_uuid()::text;

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "inbound_event_handlers" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "is_active" SET DEFAULT false;

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."erp_integration_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."erp_webhook_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."erp_webhook_logs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."evolution_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."evolution_configs" ALTER COLUMN "display_name" SET DEFAULT ''::text;

ALTER TABLE "public"."evolution_configs" ALTER COLUMN "status" SET DEFAULT 'disconnected'::text;

ALTER TABLE "public"."evolution_configs" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."evolution_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."evolution_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."evolution_configs" ALTER COLUMN "webhook_token" SET DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-'::text, ''::text);

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "tipo" SET DEFAULT 'outro'::text;

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "status" SET DEFAULT 'a_conectar'::text;

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "liberacoes" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "jornada" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "sync_estado" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "created_by" SET DEFAULT auth.uid();

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."ferramentas_da_empresa" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."followup_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."followup_configs" ALTER COLUMN "is_active" SET DEFAULT false;

ALTER TABLE "public"."followup_configs" ALTER COLUMN "max_attempts" SET DEFAULT 3;

ALTER TABLE "public"."followup_configs" ALTER COLUMN "on_limit_reached" SET DEFAULT 'mark_inactive'::text;

ALTER TABLE "public"."followup_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."followup_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."followup_configs" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."followup_executions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."followup_executions" ALTER COLUMN "step_order" SET DEFAULT 0;

ALTER TABLE "public"."followup_executions" ALTER COLUMN "attempts" SET DEFAULT 0;

ALTER TABLE "public"."followup_executions" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."followup_executions" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."followup_executions" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."followup_steps" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."followup_steps" ALTER COLUMN "order" SET DEFAULT 0;

ALTER TABLE "public"."followup_steps" ALTER COLUMN "delay_hours" SET DEFAULT 24;

ALTER TABLE "public"."followup_steps" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."followup_steps" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."followup_steps" ALTER COLUMN "template_variables" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."google_oauth_tokens" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."google_oauth_tokens" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."google_oauth_tokens" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."import_rows" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."import_rows" ALTER COLUMN "raw" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."import_rows" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."imports" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."imports" ALTER COLUMN "source" SET DEFAULT 'csv'::text;

ALTER TABLE "public"."imports" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."imports" ALTER COLUMN "mapping" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."imports" ALTER COLUMN "stats" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."imports" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."integration_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."integration_configs" ALTER COLUMN "config" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."integration_configs" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."integration_configs" ALTER COLUMN "connected_at" SET DEFAULT now();

ALTER TABLE "public"."integration_sandbox_captures" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."integration_sandbox_captures" ALTER COLUMN "query" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."integration_sandbox_captures" ALTER COLUMN "headers" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."integration_sandbox_captures" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."integration_sandbox_sessions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."integration_sandbox_sessions" ALTER COLUMN "token" SET DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-'::text, ''::text);

ALTER TABLE "public"."integration_sandbox_sessions" ALTER COLUMN "response_status" SET DEFAULT 200;

ALTER TABLE "public"."integration_sandbox_sessions" ALTER COLUMN "expires_at" SET DEFAULT now() + '02:00:00'::interval;

ALTER TABLE "public"."integration_sandbox_sessions" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."knowledge_chunks" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."knowledge_chunks" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "content" SET DEFAULT ''::text;

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "doc_type" SET DEFAULT 'texto'::text;

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "status" SET DEFAULT 'approved'::text;

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "ingestion_report" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "chunk_count" SET DEFAULT 0;

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."knowledge_documents" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "category" SET DEFAULT 'geral'::text;

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "status" SET DEFAULT 'confirmed'::text;

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "always_include" SET DEFAULT true;

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "valid_from" SET DEFAULT now();

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."knowledge_facts" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."lead_score_history" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."lead_score_history" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."lead_score_history" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."lead_scoring_rules" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."lead_scoring_rules" ALTER COLUMN "points" SET DEFAULT 0;

ALTER TABLE "public"."lead_scoring_rules" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."lead_scoring_rules" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."library_templates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."library_templates" ALTER COLUMN "tags" SET DEFAULT '{}'::text[];

ALTER TABLE "public"."library_templates" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."library_templates" ALTER COLUMN "sort_order" SET DEFAULT 0;

ALTER TABLE "public"."library_templates" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."loss_reasons" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."loss_reasons" ALTER COLUMN "order" SET DEFAULT 0;

ALTER TABLE "public"."messaging_config" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."messaging_config" ALTER COLUMN "provider" SET DEFAULT 'evolution'::messaging_provider;

ALTER TABLE "public"."messaging_config" ALTER COLUMN "distribution_mode" SET DEFAULT 'open_queue'::distribution_mode;

ALTER TABLE "public"."messaging_config" ALTER COLUMN "offline_timeout_minutes" SET DEFAULT 30;

ALTER TABLE "public"."messaging_config" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."messaging_config" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."meta_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."meta_configs" ALTER COLUMN "display_name" SET DEFAULT ''::text;

ALTER TABLE "public"."meta_configs" ALTER COLUMN "status" SET DEFAULT 'active'::text;

ALTER TABLE "public"."meta_configs" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."meta_configs" ALTER COLUMN "settings" SET DEFAULT '{"call_message": "", "reject_calls": false, "reply_groups": false, "always_online": false, "read_messages": true}'::jsonb;

ALTER TABLE "public"."meta_configs" ALTER COLUMN "webhook_verified" SET DEFAULT false;

ALTER TABLE "public"."meta_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."meta_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."meta_configs" ALTER COLUMN "webhook_verify_token" SET DEFAULT replace(gen_random_uuid()::text, '-'::text, ''::text);

ALTER TABLE "public"."notification_deliveries" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."notification_deliveries" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."notification_deliveries" ALTER COLUMN "attempts" SET DEFAULT 0;

ALTER TABLE "public"."notification_deliveries" ALTER COLUMN "scheduled_at" SET DEFAULT now();

ALTER TABLE "public"."notification_deliveries" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."notification_preferences" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."notification_preferences" ALTER COLUMN "channel_in_app" SET DEFAULT true;

ALTER TABLE "public"."notification_preferences" ALTER COLUMN "channel_whatsapp" SET DEFAULT false;

ALTER TABLE "public"."notification_preferences" ALTER COLUMN "channel_email" SET DEFAULT false;

ALTER TABLE "public"."notification_templates" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."notification_templates" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."notifications" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."notifications" ALTER COLUMN "is_read" SET DEFAULT false;

ALTER TABLE "public"."notifications" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."nps_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."nps_configs" ALTER COLUMN "is_active" SET DEFAULT false;

ALTER TABLE "public"."nps_configs" ALTER COLUMN "message" SET DEFAULT 'De 0 a 10, qual a chance de você recomendar {{company}} para um amigo?'::text;

ALTER TABLE "public"."nps_configs" ALTER COLUMN "thank_you_message" SET DEFAULT 'Obrigado pelo seu feedback!'::text;

ALTER TABLE "public"."nps_configs" ALTER COLUMN "delay_minutes" SET DEFAULT 5;

ALTER TABLE "public"."nps_configs" ALTER COLUMN "active_channels" SET DEFAULT ARRAY['whatsapp'::text];

ALTER TABLE "public"."nps_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."nps_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."nps_configs" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."nps_responses" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."nps_responses" ALTER COLUMN "sent_at" SET DEFAULT now();

ALTER TABLE "public"."nps_responses" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."onboarding_progress" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."onboarding_progress" ALTER COLUMN "completed_steps" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."onboarding_progress" ALTER COLUMN "is_completed" SET DEFAULT false;

ALTER TABLE "public"."onboarding_progress" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."onboarding_progress" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."organizations" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."organizations" ALTER COLUMN "name" SET DEFAULT 'Minha empresa'::text;

ALTER TABLE "public"."organizations" ALTER COLUMN "timezone" SET DEFAULT 'America/Sao_Paulo'::text;

ALTER TABLE "public"."organizations" ALTER COLUMN "currency" SET DEFAULT 'BRL'::text;

ALTER TABLE "public"."organizations" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."organizations" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."organizations" ALTER COLUMN "brand_tone" SET DEFAULT 'profissional'::text;

ALTER TABLE "public"."organizations" ALTER COLUMN "setup_completed" SET DEFAULT false;

ALTER TABLE "public"."organizations" ALTER COLUMN "auto_create_deal_on_conversation" SET DEFAULT true;

ALTER TABLE "public"."organizations" ALTER COLUMN "history_settings" SET DEFAULT '{"origins": {"ia": true, "usuario": true, "automacao": true}, "ai_notes": true, "stage_changes": true, "status_changes": true}'::jsonb;

ALTER TABLE "public"."organizations" ALTER COLUMN "business_model" SET DEFAULT 'mixed'::text;

ALTER TABLE "public"."organizations" ALTER COLUMN "sells" SET DEFAULT 'both'::text;

ALTER TABLE "public"."organizations" ALTER COLUMN "carteira_dos_vendedores" SET DEFAULT 'propria'::text;

ALTER TABLE "public"."organizations" ALTER COLUMN "distribuicao_leads" SET DEFAULT 'fila'::text;

ALTER TABLE "public"."pedidos_de_token" ALTER COLUMN "criado_em" SET DEFAULT now();

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "provider" SET DEFAULT 'twilio'::text;

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "inbound_behavior" SET DEFAULT 'ai_answer'::text;

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "outbound_enabled" SET DEFAULT true;

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "status" SET DEFAULT 'active'::text;

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "capabilities" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "metadata" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."phone_numbers" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "order" SET DEFAULT 0;

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "color" SET DEFAULT '#0A1F3B'::text;

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "win_probability" SET DEFAULT 0;

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "auto_message_delay_hours" SET DEFAULT 0;

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "required_fields" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."pipeline_stages" ALTER COLUMN "move_on_reply" SET DEFAULT false;

ALTER TABLE "public"."pipelines" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."pipelines" ALTER COLUMN "currency" SET DEFAULT 'BRL'::text;

ALTER TABLE "public"."pipelines" ALTER COLUMN "is_default" SET DEFAULT false;

ALTER TABLE "public"."pipelines" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."products" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."products" ALTER COLUMN "price" SET DEFAULT 0;

ALTER TABLE "public"."products" ALTER COLUMN "currency" SET DEFAULT 'BRL'::text;

ALTER TABLE "public"."products" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."products" ALTER COLUMN "custom_fields" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."products" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."products" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."products" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."products" ALTER COLUMN "track_stock" SET DEFAULT false;

ALTER TABLE "public"."products" ALTER COLUMN "kind" SET DEFAULT 'product'::text;

ALTER TABLE "public"."products" ALTER COLUMN "billing" SET DEFAULT 'one_time'::text;

ALTER TABLE "public"."products" ALTER COLUMN "setup_fee" SET DEFAULT 0;

ALTER TABLE "public"."profiles" ALTER COLUMN "status" SET DEFAULT 'offline'::text;

ALTER TABLE "public"."profiles" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."profiles" ALTER COLUMN "is_approved" SET DEFAULT false;

ALTER TABLE "public"."profiles" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."profiles" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."profiles" ALTER COLUMN "assigned_channels" SET DEFAULT '{}'::text[];

ALTER TABLE "public"."project_config" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."quick_replies" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."quick_replies" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."quick_replies" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."quick_replies" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."quick_replies" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."sales_goals" ALTER COLUMN "goal_type" SET DEFAULT 'revenue'::text;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "target_value" SET DEFAULT 0;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "current_value" SET DEFAULT 0;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "assign_type" SET DEFAULT 'individual'::text;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."sales_goals" ALTER COLUMN "is_demo" SET DEFAULT false;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "criteria" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "period_kind" SET DEFAULT 'mes'::text;

ALTER TABLE "public"."sales_goals" ALTER COLUMN "filters" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."scheduled_messages" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."scheduled_messages" ALTER COLUMN "channel" SET DEFAULT 'whatsapp'::text;

ALTER TABLE "public"."scheduled_messages" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."scheduled_messages" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "ai_enabled" SET DEFAULT false;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "default_duration_minutes" SET DEFAULT 30;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "buffer_minutes" SET DEFAULT 15;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "min_notice_minutes" SET DEFAULT 120;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "max_days_ahead" SET DEFAULT 60;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "weekdays" SET DEFAULT '{1,2,3,4,5}'::integer[];

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "start_time" SET DEFAULT '09:00:00'::time without time zone;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "end_time" SET DEFAULT '18:00:00'::time without time zone;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "require_literal_confirmation" SET DEFAULT true;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "reminder_minutes_before" SET DEFAULT 1440;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "reminder_text" SET DEFAULT 'Oi {{contact.first_name}}! Passando para lembrar da nossa reunião "{{appointment.title}}" em {{appointment.when}}. Responda "confirmo" para confirmar ou me avise se precisar remarcar.'::text;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "no_show_after_minutes" SET DEFAULT 15;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "no_show_text" SET DEFAULT 'Oi {{contact.first_name}}, não conseguimos nos falar em {{appointment.when}}. Quer remarcar? Me diga um dia e horário que funcionem para você.'::text;

ALTER TABLE "public"."scheduling_policies" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."setup_progress" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."setup_progress" ALTER COLUMN "completed_steps" SET DEFAULT '{}'::text[];

ALTER TABLE "public"."setup_progress" ALTER COLUMN "current_step" SET DEFAULT 'empresa'::text;

ALTER TABLE "public"."setup_progress" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."setup_progress" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."sla_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."sla_configs" ALTER COLUMN "first_response_minutes" SET DEFAULT 30;

ALTER TABLE "public"."sla_configs" ALTER COLUMN "resolution_hours" SET DEFAULT 24;

ALTER TABLE "public"."sla_configs" ALTER COLUMN "alert_threshold_percent" SET DEFAULT 80;

ALTER TABLE "public"."sla_configs" ALTER COLUMN "active_channels" SET DEFAULT ARRAY['whatsapp'::text];

ALTER TABLE "public"."sla_configs" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."sla_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."sla_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."subido_feed_settings" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."tags" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."tags" ALTER COLUMN "color" SET DEFAULT '#0A1F3B'::text;

ALTER TABLE "public"."teams" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."teams" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."tracking_events" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."tracking_events" ALTER COLUMN "meta" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."tracking_events" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."unanswered_questions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."unanswered_questions" ALTER COLUMN "status" SET DEFAULT 'open'::text;

ALTER TABLE "public"."unanswered_questions" ALTER COLUMN "kind" SET DEFAULT 'question'::text;

ALTER TABLE "public"."unanswered_questions" ALTER COLUMN "metadata" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."unanswered_questions" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."user_roles" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."user_roles" ALTER COLUMN "role" SET DEFAULT 'member'::app_role;

ALTER TABLE "public"."user_roles" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."voice_agents" ALTER COLUMN "first_message" SET DEFAULT 'Oi, aqui é {{agent_name}} da {{company_name}}. Tudo bem? Posso falar um minutinho?'::text;

ALTER TABLE "public"."voice_agents" ALTER COLUMN "language" SET DEFAULT 'pt'::text;

ALTER TABLE "public"."voice_agents" ALTER COLUMN "max_duration_seconds" SET DEFAULT 600;

ALTER TABLE "public"."voice_agents" ALTER COLUMN "webhook_secret" SET DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-'::text, ''::text);

ALTER TABLE "public"."voice_agents" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."voice_campaign_contacts" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."voice_campaign_contacts" ALTER COLUMN "status" SET DEFAULT 'queued'::text;

ALTER TABLE "public"."voice_campaign_contacts" ALTER COLUMN "attempts" SET DEFAULT 0;

ALTER TABLE "public"."voice_campaign_contacts" ALTER COLUMN "dispatch_after" SET DEFAULT now();

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "purpose" SET DEFAULT 'campaign'::text;

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "status" SET DEFAULT 'draft'::text;

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "max_concurrent" SET DEFAULT 2;

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "total" SET DEFAULT 0;

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "placed" SET DEFAULT 0;

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "completed" SET DEFAULT 0;

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "failed" SET DEFAULT 0;

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."voice_campaigns" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_deliveries" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."webhook_deliveries" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."webhook_deliveries" ALTER COLUMN "attempts" SET DEFAULT 0;

ALTER TABLE "public"."webhook_deliveries" ALTER COLUMN "next_attempt_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_deliveries" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_deliveries" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "events" SET DEFAULT '{}'::text[];

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "secret" SET DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-'::text, ''::text);

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "headers" SET DEFAULT '{}'::jsonb;

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "consecutive_failures" SET DEFAULT 0;

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_endpoints" ALTER COLUMN "format" SET DEFAULT 'flowcrm'::text;

ALTER TABLE "public"."webhook_inbound_keys" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."webhook_inbound_keys" ALTER COLUMN "is_active" SET DEFAULT true;

ALTER TABLE "public"."webhook_inbound_keys" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_inbound_logs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."webhook_inbound_logs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."webhook_recipe_versions" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."webhook_recipe_versions" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."whatsapp_inbound_queue" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."whatsapp_inbound_queue" ALTER COLUMN "reason" SET DEFAULT 'outside_working_hours'::text;

ALTER TABLE "public"."whatsapp_inbound_queue" ALTER COLUMN "status" SET DEFAULT 'pending'::text;

ALTER TABLE "public"."whatsapp_inbound_queue" ALTER COLUMN "process_after" SET DEFAULT now();

ALTER TABLE "public"."whatsapp_inbound_queue" ALTER COLUMN "attempts" SET DEFAULT 0;

ALTER TABLE "public"."whatsapp_inbound_queue" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."whatsapp_template_drafts" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."whatsapp_template_drafts" ALTER COLUMN "category" SET DEFAULT 'UTILITY'::text;

ALTER TABLE "public"."whatsapp_template_drafts" ALTER COLUMN "language" SET DEFAULT 'pt_BR'::text;

ALTER TABLE "public"."whatsapp_template_drafts" ALTER COLUMN "example_params" SET DEFAULT '[]'::jsonb;

ALTER TABLE "public"."whatsapp_template_drafts" ALTER COLUMN "status" SET DEFAULT 'draft'::text;

ALTER TABLE "public"."whatsapp_template_drafts" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."zernio_configs" ALTER COLUMN "id" SET DEFAULT gen_random_uuid();

ALTER TABLE "public"."zernio_configs" ALTER COLUMN "active_channels" SET DEFAULT ARRAY['whatsapp'::text];

ALTER TABLE "public"."zernio_configs" ALTER COLUMN "status" SET DEFAULT 'active'::text;

ALTER TABLE "public"."zernio_configs" ALTER COLUMN "created_at" SET DEFAULT now();

ALTER TABLE "public"."zernio_configs" ALTER COLUMN "updated_at" SET DEFAULT now();

ALTER SEQUENCE "drizzle"."__drizzle_migrations_id_seq" OWNED BY drizzle.__drizzle_migrations."id";

ALTER TABLE "drizzle"."__drizzle_migrations" ADD CONSTRAINT "__drizzle_migrations_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."agent_action_runs" ADD CONSTRAINT "agent_action_runs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."ai_knowledge_faqs" ADD CONSTRAINT "ai_knowledge_faqs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."ai_knowledge_objections" ADD CONSTRAINT "ai_knowledge_objections_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."ai_messaging_config" ADD CONSTRAINT "whatsapp_ai_config_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."ai_prompt_versions" ADD CONSTRAINT "ai_prompt_versions_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."ai_source_profiles" ADD CONSTRAINT "ai_source_profiles_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."api_keys" ADD CONSTRAINT "api_keys_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."api_keys_registry" ADD CONSTRAINT "api_keys_registry_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."api_rate_limits" ADD CONSTRAINT "api_rate_limits_pkey" PRIMARY KEY (key_id, window_start);

ALTER TABLE "public"."api_request_logs" ADD CONSTRAINT "api_request_logs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."assistente_conversas" ADD CONSTRAINT "assistente_conversas_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."assistente_uso" ADD CONSTRAINT "assistente_uso_pkey" PRIMARY KEY (user_id, janela);

ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."automation_logs" ADD CONSTRAINT "automation_logs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."automations" ADD CONSTRAINT "automations_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."calendar_integrations" ADD CONSTRAINT "calendar_integrations_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."calendar_oauth_states" ADD CONSTRAINT "calendar_oauth_states_pkey" PRIMARY KEY (state);

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."campaign_recipients" ADD CONSTRAINT "campaign_recipients_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."capture_forms" ADD CONSTRAINT "capture_forms_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."channel_distribution_configs" ADD CONSTRAINT "channel_distribution_configs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."companies" ADD CONSTRAINT "companies_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."conexao_oauth_estados" ADD CONSTRAINT "conexao_oauth_estados_pkey" PRIMARY KEY (state);

ALTER TABLE "public"."contact_group_members" ADD CONSTRAINT "contact_group_members_pkey" PRIMARY KEY (group_id, contact_id);

ALTER TABLE "public"."contact_groups" ADD CONSTRAINT "contact_groups_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."contact_merges" ADD CONSTRAINT "contact_merges_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."contact_tags" ADD CONSTRAINT "contact_tags_pkey" PRIMARY KEY (contact_id, tag_id);

ALTER TABLE "public"."contacts" ADD CONSTRAINT "contacts_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."conversation_imports" ADD CONSTRAINT "conversation_imports_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."conversations" ADD CONSTRAINT "whatsapp_conversations_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."convites" ADD CONSTRAINT "convites_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."crm_connections" ADD CONSTRAINT "crm_connections_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."crm_oauth_states" ADD CONSTRAINT "crm_oauth_states_pkey" PRIMARY KEY (state);

ALTER TABLE "public"."custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."deal_products" ADD CONSTRAINT "deal_products_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."deal_tags" ADD CONSTRAINT "deal_tags_pkey" PRIMARY KEY (deal_id, tag_id);

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."email_connections" ADD CONSTRAINT "email_connections_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."email_sequence_enrollments" ADD CONSTRAINT "email_sequence_enrollments_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."email_sequence_steps" ADD CONSTRAINT "email_sequence_steps_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."email_sequences" ADD CONSTRAINT "email_sequences_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."email_settings" ADD CONSTRAINT "email_settings_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."email_templates" ADD CONSTRAINT "email_templates_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."emails" ADD CONSTRAINT "emails_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."envios_do_crm" ADD CONSTRAINT "envios_do_crm_pkey" PRIMARY KEY (provider_message_id);

ALTER TABLE "public"."erp_integration_configs" ADD CONSTRAINT "erp_integration_configs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."erp_webhook_logs" ADD CONSTRAINT "erp_webhook_logs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."evolution_configs" ADD CONSTRAINT "evolution_instances_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."followup_configs" ADD CONSTRAINT "followup_configs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."followup_executions" ADD CONSTRAINT "followup_executions_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."followup_steps" ADD CONSTRAINT "followup_steps_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."google_oauth_tokens" ADD CONSTRAINT "google_oauth_tokens_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."import_rows" ADD CONSTRAINT "import_rows_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."imports" ADD CONSTRAINT "imports_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."integration_configs" ADD CONSTRAINT "integration_configs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."integration_sandbox_captures" ADD CONSTRAINT "integration_sandbox_captures_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."integration_sandbox_sessions" ADD CONSTRAINT "integration_sandbox_sessions_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."knowledge_documents" ADD CONSTRAINT "knowledge_documents_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."knowledge_facts" ADD CONSTRAINT "knowledge_facts_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."lead_score_history" ADD CONSTRAINT "lead_score_history_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."lead_scoring_rules" ADD CONSTRAINT "lead_scoring_rules_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."library_templates" ADD CONSTRAINT "library_templates_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."loss_reasons" ADD CONSTRAINT "loss_reasons_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."messaging_config" ADD CONSTRAINT "whatsapp_config_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."meta_configs" ADD CONSTRAINT "meta_instances_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."notification_deliveries" ADD CONSTRAINT "notification_deliveries_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."notification_preferences" ADD CONSTRAINT "notification_preferences_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."notification_templates" ADD CONSTRAINT "notification_templates_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."nps_configs" ADD CONSTRAINT "nps_configs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."nps_responses" ADD CONSTRAINT "nps_responses_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."onboarding_progress" ADD CONSTRAINT "onboarding_progress_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."pedidos_de_token" ADD CONSTRAINT "pedidos_de_token_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."phone_numbers" ADD CONSTRAINT "phone_numbers_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."pipeline_stages" ADD CONSTRAINT "pipeline_stages_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."pipelines" ADD CONSTRAINT "pipelines_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."products" ADD CONSTRAINT "products_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."project_config" ADD CONSTRAINT "project_config_pkey" PRIMARY KEY (key);

ALTER TABLE "public"."quick_replies" ADD CONSTRAINT "quick_replies_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."rodizio_de_leads_vez" ADD CONSTRAINT "rodizio_de_leads_vez_pkey" PRIMARY KEY (user_id);

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_pkey" PRIMARY KEY (org_id);

ALTER TABLE "public"."setup_progress" ADD CONSTRAINT "setup_progress_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."sla_configs" ADD CONSTRAINT "sla_configs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."subido_feed_settings" ADD CONSTRAINT "subido_feed_settings_pkey" PRIMARY KEY (org_id);

ALTER TABLE "public"."tags" ADD CONSTRAINT "tags_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."team_members" ADD CONSTRAINT "team_members_pkey" PRIMARY KEY (team_id, user_id);

ALTER TABLE "public"."teams" ADD CONSTRAINT "teams_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."tracking_events" ADD CONSTRAINT "tracking_events_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."unanswered_questions" ADD CONSTRAINT "unanswered_questions_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."voice_agents" ADD CONSTRAINT "voice_agents_pkey" PRIMARY KEY (org_id);

ALTER TABLE "public"."voice_campaign_contacts" ADD CONSTRAINT "voice_campaign_contacts_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."voice_campaigns" ADD CONSTRAINT "voice_campaigns_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."webhook_inbound_keys" ADD CONSTRAINT "webhook_inbound_keys_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."webhook_inbound_logs" ADD CONSTRAINT "webhook_inbound_logs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."webhook_recipe_versions" ADD CONSTRAINT "webhook_recipe_versions_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."whatsapp_inbound_queue" ADD CONSTRAINT "whatsapp_inbound_queue_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."whatsapp_template_drafts" ADD CONSTRAINT "whatsapp_template_drafts_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."zernio_configs" ADD CONSTRAINT "zernio_configs_pkey" PRIMARY KEY (id);

ALTER TABLE "public"."agent_action_runs" ADD CONSTRAINT "agent_action_runs_org_id_idempotency_key_key" UNIQUE (org_id, idempotency_key);

ALTER TABLE "public"."ai_messaging_config" ADD CONSTRAINT "whatsapp_ai_config_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."ai_prompt_versions" ADD CONSTRAINT "ai_prompt_versions_org_id_version_key" UNIQUE (org_id, version);

ALTER TABLE "public"."ai_source_profiles" ADD CONSTRAINT "ai_source_profiles_org_id_source_key" UNIQUE (org_id, source);

ALTER TABLE "public"."api_keys" ADD CONSTRAINT "api_keys_key_hash_key" UNIQUE (key_hash);

ALTER TABLE "public"."api_keys_registry" ADD CONSTRAINT "api_keys_registry_user_id_service_name_key" UNIQUE (user_id, service_name);

ALTER TABLE "public"."calendar_integrations" ADD CONSTRAINT "calendar_integrations_user_id_provider_key" UNIQUE (user_id, provider);

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_elevenlabs_conversation_id_key" UNIQUE (elevenlabs_conversation_id);

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_provider_call_sid_key" UNIQUE (provider_call_sid);

ALTER TABLE "public"."capture_forms" ADD CONSTRAINT "capture_forms_slug_key" UNIQUE (slug);

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_evolution_config_id_key" UNIQUE (evolution_config_id);

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_meta_config_id_key" UNIQUE (meta_config_id);

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_org_id_zernio_account_id_key" UNIQUE (org_id, zernio_account_id);

ALTER TABLE "public"."channel_distribution_configs" ADD CONSTRAINT "channel_distribution_configs_org_id_channel_key" UNIQUE (org_id, channel);

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "whatsapp_messages_provider_message_id_key" UNIQUE (provider_message_id);

ALTER TABLE "public"."custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_org_id_entity_type_field_key_key" UNIQUE (org_id, entity_type, field_key);

ALTER TABLE "public"."deal_products" ADD CONSTRAINT "deal_products_deal_id_product_id_key" UNIQUE (deal_id, product_id);

ALTER TABLE "public"."email_settings" ADD CONSTRAINT "email_settings_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."erp_integration_configs" ADD CONSTRAINT "erp_integration_configs_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."evolution_configs" ADD CONSTRAINT "evolution_instances_org_id_instance_name_key" UNIQUE (org_id, instance_name);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_id_org_key" UNIQUE (id, org_id);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_org_nome_key" UNIQUE (org_id, nome_normalizado);

ALTER TABLE "public"."followup_configs" ADD CONSTRAINT "followup_configs_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."google_oauth_tokens" ADD CONSTRAINT "google_oauth_tokens_user_id_key" UNIQUE (user_id);

ALTER TABLE "public"."integration_configs" ADD CONSTRAINT "integration_configs_org_id_provider_key" UNIQUE (org_id, provider);

ALTER TABLE "public"."integration_sandbox_sessions" ADD CONSTRAINT "integration_sandbox_sessions_token_key" UNIQUE (token);

ALTER TABLE "public"."messaging_config" ADD CONSTRAINT "whatsapp_config_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_org_id_event_type_key" UNIQUE (user_id, org_id, event_type);

ALTER TABLE "public"."notification_templates" ADD CONSTRAINT "notification_templates_org_id_event_type_key" UNIQUE (org_id, event_type);

ALTER TABLE "public"."nps_configs" ADD CONSTRAINT "nps_configs_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."onboarding_progress" ADD CONSTRAINT "onboarding_progress_user_id_key" UNIQUE (user_id);

ALTER TABLE "public"."phone_numbers" ADD CONSTRAINT "phone_numbers_e164_key" UNIQUE (e164);

ALTER TABLE "public"."quick_replies" ADD CONSTRAINT "quick_replies_org_id_shortcut_key" UNIQUE (org_id, shortcut);

ALTER TABLE "public"."setup_progress" ADD CONSTRAINT "setup_progress_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."sla_configs" ADD CONSTRAINT "sla_configs_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."subido_feed_settings" ADD CONSTRAINT "subido_feed_settings_api_key_hash_key" UNIQUE (api_key_hash);

ALTER TABLE "public"."tags" ADD CONSTRAINT "tags_org_id_name_key" UNIQUE (org_id, name);

ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_user_id_role_key" UNIQUE (user_id, role);

ALTER TABLE "public"."voice_campaign_contacts" ADD CONSTRAINT "voice_campaign_contacts_campaign_id_contact_id_key" UNIQUE (campaign_id, contact_id);

ALTER TABLE "public"."webhook_inbound_keys" ADD CONSTRAINT "webhook_inbound_keys_key_hash_key" UNIQUE (key_hash);

ALTER TABLE "public"."webhook_recipe_versions" ADD CONSTRAINT "webhook_recipe_versions_endpoint_hash_key" UNIQUE (endpoint_id, hash);

ALTER TABLE "public"."whatsapp_template_drafts" ADD CONSTRAINT "whatsapp_template_drafts_org_id_name_key" UNIQUE (org_id, name);

ALTER TABLE "public"."zernio_configs" ADD CONSTRAINT "zernio_configs_org_id_key" UNIQUE (org_id);

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_sem_sobreposicao" EXCLUDE USING gist (owner_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE ((status = ANY (ARRAY['scheduled'::text, 'confirmed'::text])) AND owner_id IS NOT NULL);

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_sem_sobreposicao_org" EXCLUDE USING gist (org_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE ((status = ANY (ARRAY['scheduled'::text, 'confirmed'::text])) AND owner_id IS NULL);

ALTER TABLE "public"."agent_action_runs" ADD CONSTRAINT "agent_action_runs_status_check" CHECK (status = ANY (ARRAY['running'::text, 'succeeded'::text, 'failed'::text, 'refused'::text]));

ALTER TABLE "public"."ai_messaging_config" ADD CONSTRAINT "ai_messaging_config_voice_response_mode_check" CHECK (voice_response_mode = ANY (ARRAY['reply_to_audio'::text, 'always'::text]));

ALTER TABLE "public"."ai_messaging_config" ADD CONSTRAINT "whatsapp_ai_config_context_window_size_check" CHECK (context_window_size >= 10 AND context_window_size <= 50);

ALTER TABLE "public"."ai_source_profiles" ADD CONSTRAINT "ai_source_profiles_funnel_mode_check" CHECK (funnel_mode = ANY (ARRAY['inherit'::text, 'auto'::text, 'suggest'::text]));

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_calendar_sync_status_check" CHECK (calendar_sync_status = ANY (ARRAY['none'::text, 'pending'::text, 'synced'::text, 'error'::text]));

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_periodo" CHECK (ends_at > starts_at);

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_source_check" CHECK (source = ANY (ARRAY['ia'::text, 'manual'::text, 'calcom'::text]));

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_status_check" CHECK (status = ANY (ARRAY['scheduled'::text, 'confirmed'::text, 'completed'::text, 'no_show'::text, 'cancelled'::text]));

ALTER TABLE "public"."assistente_conversas" ADD CONSTRAINT "assistente_conversas_mensagens_check" CHECK (jsonb_typeof(mensagens) = 'array'::text AND pg_column_size(mensagens) <= 524288);

ALTER TABLE "public"."assistente_conversas" ADD CONSTRAINT "assistente_conversas_titulo_check" CHECK (char_length(titulo) >= 1 AND char_length(titulo) <= 120);

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_conteudo_check" CHECK ((status <> ALL (ARRAY['pendente'::text, 'aplicada'::text])) OR conteudo IS NOT NULL);

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_listas_check" CHECK (jsonb_typeof(mudancas) = 'array'::text AND jsonb_typeof(perguntas) = 'array'::text AND jsonb_typeof(o_que_testar) = 'array'::text AND jsonb_typeof(sugestoes) = 'object'::text AND (octet_length(mudancas::text) + octet_length(sugestoes::text) + octet_length(perguntas::text) + octet_length(o_que_testar::text)) <= 65536);

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_pedido_check" CHECK (char_length(pedido) >= 1 AND char_length(pedido) <= 4000);

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_status_check" CHECK (status = ANY (ARRAY['gerando'::text, 'pendente'::text, 'aplicada'::text, 'descartada'::text, 'falhou'::text]));

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_textos_check" CHECK (char_length(prompt_base) <= 60000 AND (conteudo IS NULL OR char_length(conteudo) <= 60000) AND (resumo IS NULL OR char_length(resumo) <= 300) AND (modelo IS NULL OR char_length(modelo) <= 120) AND (erro IS NULL OR char_length(erro) <= 500));

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_tipo_check" CHECK (tipo = 'prompt_ia'::text);

ALTER TABLE "public"."calendar_integrations" ADD CONSTRAINT "calendar_integrations_provider_check" CHECK (provider = 'nylas'::text);

ALTER TABLE "public"."calendar_integrations" ADD CONSTRAINT "calendar_integrations_status_check" CHECK (status = ANY (ARRAY['connected'::text, 'error'::text, 'disconnected'::text]));

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_direction_check" CHECK (direction = ANY (ARRAY['inbound'::text, 'outbound'::text]));

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_purpose_check" CHECK (purpose = ANY (ARRAY['sales'::text, 'reminder'::text, 'no_show'::text, 'campaign'::text, 'inbound'::text]));

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_status_check" CHECK (status = ANY (ARRAY['queued'::text, 'ringing'::text, 'in_progress'::text, 'completed'::text, 'busy'::text, 'failed'::text, 'no_answer'::text, 'canceled'::text]));

ALTER TABLE "public"."campaign_recipients" ADD CONSTRAINT "campaign_recipients_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'sending'::text, 'sent'::text, 'failed'::text]));

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_audience_type_check" CHECK (audience_type = ANY (ARRAY['all'::text, 'group'::text, 'tag'::text, 'filter'::text, 'csv'::text]));

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_channel_check" CHECK (channel = ANY (ARRAY['whatsapp'::text, 'instagram'::text, 'facebook'::text, 'telegram'::text, 'twitter'::text, 'youtube'::text, 'reddit'::text, 'bluesky'::text, 'threads'::text]));

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_channel_provider_check" CHECK (provider = 'zernio'::text OR (channel = ANY (ARRAY['whatsapp'::text, 'instagram'::text, 'facebook'::text])));

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_provider_check" CHECK (provider = ANY (ARRAY['meta_official'::text, 'zernio'::text]));

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'scheduled'::text, 'sending'::text, 'paused'::text, 'completed'::text, 'cancelled'::text]));

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_zernio_requires_template" CHECK (provider <> 'zernio'::text OR channel <> 'whatsapp'::text OR template_name IS NOT NULL AND template_language IS NOT NULL);

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_ai_funnel_mode_check" CHECK (ai_funnel_mode = ANY (ARRAY['inherit'::text, 'auto'::text, 'suggest'::text]));

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_ai_instruction_check" CHECK (length(ai_instruction) <= 4000);

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_channel_check" CHECK (channel = ANY (ARRAY['whatsapp'::text, 'instagram'::text, 'facebook'::text, 'telegram'::text, 'twitter'::text, 'youtube'::text, 'reddit'::text, 'bluesky'::text, 'threads'::text, 'linkedin'::text, 'tiktok'::text, 'pinterest'::text, 'googlebusiness'::text, 'snapchat'::text, 'discord'::text, 'sms'::text, 'rcs'::text, 'slack'::text, 'imessage'::text]));

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_check" CHECK (num_nonnulls(evolution_config_id, meta_config_id, zernio_account_id) = 1);

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_provider_status_check" CHECK (provider_status = ANY (ARRAY['ok'::text, 'desconectada'::text]));

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_role_check" CHECK (role = ANY (ARRAY['passivo'::text, 'ativo'::text, 'ambos'::text]));

ALTER TABLE "public"."channel_distribution_configs" ADD CONSTRAINT "channel_distribution_configs_channel_check" CHECK (channel = ANY (ARRAY['whatsapp'::text, 'instagram'::text, 'facebook'::text, 'telegram'::text, 'twitter'::text, 'youtube'::text, 'reddit'::text, 'bluesky'::text, 'threads'::text]));

ALTER TABLE "public"."channel_distribution_configs" ADD CONSTRAINT "channel_distribution_configs_max_conversations_per_agent_check" CHECK (max_conversations_per_agent IS NULL OR max_conversations_per_agent > 0);

ALTER TABLE "public"."channel_distribution_configs" ADD CONSTRAINT "channel_distribution_configs_offline_timeout_minutes_check" CHECK (offline_timeout_minutes > 0);

ALTER TABLE "public"."conexao_oauth_estados" ADD CONSTRAINT "conexao_oauth_estados_app_origin_check" CHECK (char_length(app_origin) <= 200 AND app_origin ~ '^https?://[^/?#@\\[:space:]]+$'::text);

ALTER TABLE "public"."conexao_oauth_estados" ADD CONSTRAINT "conexao_oauth_estados_state_check" CHECK (state ~ '^[A-Za-z0-9_-]{32,128}$'::text);

ALTER TABLE "public"."contact_groups" ADD CONSTRAINT "contact_groups_type_check" CHECK (type = ANY (ARRAY['fixed'::text, 'dynamic'::text]));

ALTER TABLE "public"."conversation_imports" ADD CONSTRAINT "conversation_imports_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text]));

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "conversation_messages_origem_check" CHECK (origem = ANY (ARRAY['celular'::text, 'fora'::text, 'campanha'::text, 'lembrete'::text, 'automacao'::text]));

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "whatsapp_messages_direction_check" CHECK (direction = ANY (ARRAY['inbound'::text, 'outbound'::text]));

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "whatsapp_messages_type_check" CHECK (type = ANY (ARRAY['text'::text, 'image'::text, 'audio'::text, 'video'::text, 'document'::text, 'sticker'::text, 'location'::text]));

ALTER TABLE "public"."conversations" ADD CONSTRAINT "conversations_channel_check" CHECK (channel = ANY (ARRAY['whatsapp'::text, 'instagram'::text, 'facebook'::text, 'telegram'::text, 'twitter'::text, 'youtube'::text, 'reddit'::text, 'bluesky'::text, 'threads'::text, 'tiktok'::text, 'linkedin'::text, 'sms'::text, 'rcs'::text, 'slack'::text, 'imessage'::text]));

ALTER TABLE "public"."convites" ADD CONSTRAINT "convites_email_check" CHECK (email = lower(btrim(email)) AND POSITION(('@'::text) IN (email)) > 1);

ALTER TABLE "public"."crm_connections" ADD CONSTRAINT "crm_connections_auth_type_check" CHECK (auth_type = ANY (ARRAY['token'::text, 'oauth'::text]));

ALTER TABLE "public"."crm_connections" ADD CONSTRAINT "crm_connections_provider_check" CHECK (provider = ANY (ARRAY['hubspot'::text, 'pipedrive'::text, 'rdstation'::text, 'agendor'::text, 'kommo'::text, 'salesforce'::text]));

ALTER TABLE "public"."crm_connections" ADD CONSTRAINT "crm_connections_status_check" CHECK (status = ANY (ARRAY['connected'::text, 'error'::text, 'disconnected'::text]));

ALTER TABLE "public"."custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_entity_type_check" CHECK (entity_type = ANY (ARRAY['contact'::text, 'company'::text, 'deal'::text, 'product'::text]));

ALTER TABLE "public"."custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_field_type_check" CHECK (field_type = ANY (ARRAY['text'::text, 'number'::text, 'boolean'::text, 'date'::text, 'select'::text, 'multi_select'::text]));

ALTER TABLE "public"."deal_products" ADD CONSTRAINT "deal_products_billing_check" CHECK (billing = ANY (ARRAY['one_time'::text, 'monthly'::text, 'yearly'::text, 'hourly'::text]));

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_canal_check" CHECK (canal = 'via'::text);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_check" CHECK (pedido <> '00000000-0000-0000-0000-000000000000'::uuid AND pedido <> projeto);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_contrato_check" CHECK (contrato = 1);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_id_check" CHECK (id);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_projeto_check" CHECK (projeto <> '00000000-0000-0000-0000-000000000000'::uuid);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_ref_check" CHECK (ref ~ '^[a-z0-9]{20}$'::text);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_versao_check" CHECK (versao > 0);

ALTER TABLE "public"."distribuicao" ADD CONSTRAINT "distribuicao_vez_check" CHECK (vez > 0);

ALTER TABLE "public"."email_settings" ADD CONSTRAINT "email_settings_provider_check" CHECK (provider = ANY (ARRAY['resend'::text, 'gmail'::text]));

ALTER TABLE "public"."emails" ADD CONSTRAINT "emails_direction_check" CHECK (direction = ANY (ARRAY['inbound'::text, 'outbound'::text]));

ALTER TABLE "public"."erp_integration_configs" ADD CONSTRAINT "erp_integration_configs_outbound_auth_type_check" CHECK (outbound_auth_type = ANY (ARRAY['none'::text, 'bearer'::text, 'basic'::text, 'api_key'::text]));

ALTER TABLE "public"."erp_webhook_logs" ADD CONSTRAINT "erp_webhook_logs_direction_check" CHECK (direction = ANY (ARRAY['inbound'::text, 'outbound'::text]));

ALTER TABLE "public"."erp_webhook_logs" ADD CONSTRAINT "erp_webhook_logs_status_check" CHECK (status = ANY (ARRAY['success'::text, 'failed'::text, 'pending'::text]));

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_conferencia_check" CHECK (conferencia IS NULL OR jsonb_typeof(conferencia) = 'object'::text AND octet_length(conferencia::text) <= 65536);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_jornada_check" CHECK (jsonb_typeof(jornada) = 'object'::text AND octet_length(jornada::text) <= 262144);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_liberacoes_check" CHECK (jsonb_typeof(liberacoes) = 'object'::text AND octet_length(liberacoes::text) <= 16384);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_nome_check" CHECK (nome IS NULL OR nome ~ '[^[:space:]]'::text AND char_length(lower(btrim(regexp_replace(nome, '[[:space:]]+'::text, ' '::text, 'g'::text)))) <= 80);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_origem_check" CHECK (origem = ANY (ARRAY['onboarding'::text, 'studio'::text, 'conversa'::text, 'manual'::text]));

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_segredo_check" CHECK (segredo IS NULL OR segredo ~ '^conexao_[0-9a-f]{8}$'::text);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_sistema_check" CHECK (sistema IS NULL OR sistema ~ '^[a-z0-9_]{2,40}$'::text);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_status_check" CHECK (status = ANY (ARRAY['a_conectar'::text, 'conectando'::text, 'conectada'::text, 'dispensada'::text, 'desconectada'::text]));

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_sync_estado_check" CHECK (jsonb_typeof(sync_estado) = 'object'::text AND octet_length(sync_estado::text) <= 65536);

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_tipo_check" CHECK (tipo = ANY (ARRAY['erp'::text, 'crm'::text, 'financeiro'::text, 'planilha'::text, 'outro'::text]));

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_ultimo_erro_check" CHECK (ultimo_erro IS NULL OR char_length(ultimo_erro) <= 4000);

ALTER TABLE "public"."followup_configs" ADD CONSTRAINT "followup_configs_on_limit_reached_check" CHECK (on_limit_reached = ANY (ARRAY['mark_inactive'::text, 'notify_agent'::text, 'both'::text]));

ALTER TABLE "public"."followup_executions" ADD CONSTRAINT "followup_executions_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'completed'::text, 'cancelled'::text, 'limit_reached'::text, 'replied'::text]));

ALTER TABLE "public"."followup_steps" ADD CONSTRAINT "followup_steps_media_type_check" CHECK (media_type IS NULL OR (media_type = ANY (ARRAY['image'::text, 'document'::text, 'video'::text])));

ALTER TABLE "public"."import_rows" ADD CONSTRAINT "import_rows_status_check" CHECK (status = ANY (ARRAY['created'::text, 'updated'::text, 'skipped'::text, 'error'::text]));

ALTER TABLE "public"."imports" ADD CONSTRAINT "imports_kind_check" CHECK (kind = ANY (ARRAY['contacts'::text, 'companies'::text, 'deals'::text, 'activities'::text]));

ALTER TABLE "public"."imports" ADD CONSTRAINT "imports_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'processing'::text, 'completed'::text, 'failed'::text, 'undone'::text]));

ALTER TABLE "public"."knowledge_documents" ADD CONSTRAINT "knowledge_documents_aprovado_com_conteudo" CHECK (status <> 'approved'::text OR char_length(btrim(content)) > 0);

ALTER TABLE "public"."knowledge_documents" ADD CONSTRAINT "knowledge_documents_doc_type_check" CHECK (doc_type = ANY (ARRAY['texto'::text, 'arquivo'::text, 'url'::text, 'faq'::text]));

ALTER TABLE "public"."knowledge_documents" ADD CONSTRAINT "knowledge_documents_status_check" CHECK (status = ANY (ARRAY['processing'::text, 'approved'::text, 'needs_review'::text, 'error'::text, 'archived'::text]));

ALTER TABLE "public"."knowledge_facts" ADD CONSTRAINT "knowledge_facts_fato_tamanho" CHECK (char_length(fact) >= 1 AND char_length(fact) <= 2000);

ALTER TABLE "public"."knowledge_facts" ADD CONSTRAINT "knowledge_facts_pergunta_tamanho" CHECK (question IS NULL OR char_length(question) <= 500);

ALTER TABLE "public"."knowledge_facts" ADD CONSTRAINT "knowledge_facts_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'confirmed'::text, 'needs_review'::text, 'expired'::text, 'archived'::text]));

ALTER TABLE "public"."knowledge_facts" ADD CONSTRAINT "knowledge_facts_titulo_tamanho" CHECK (char_length(title) <= 200);

ALTER TABLE "public"."lead_scoring_rules" ADD CONSTRAINT "lead_scoring_rules_channel_check" CHECK (channel IS NULL OR (channel = ANY (ARRAY['whatsapp'::text, 'instagram'::text, 'facebook'::text, 'telegram'::text, 'twitter'::text, 'youtube'::text, 'reddit'::text, 'bluesky'::text, 'threads'::text])));

ALTER TABLE "public"."library_templates" ADD CONSTRAINT "library_templates_category_check" CHECK (category = ANY (ARRAY['email_sequence'::text, 'email_template'::text, 'followup'::text, 'automation'::text, 'ai_faq'::text, 'ai_objection'::text]));

ALTER TABLE "public"."library_templates" ADD CONSTRAINT "library_templates_subcategory_check" CHECK (subcategory = ANY (ARRAY['prospeccao'::text, 'nutricao'::text, 'retencao'::text, 'reengajamento'::text, 'pos_venda'::text, 'boas_vindas'::text, 'geral'::text]));

ALTER TABLE "public"."notification_deliveries" ADD CONSTRAINT "notification_deliveries_channel_check" CHECK (channel = ANY (ARRAY['email'::text, 'whatsapp'::text]));

ALTER TABLE "public"."notification_deliveries" ADD CONSTRAINT "notification_deliveries_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'sent'::text, 'failed'::text]));

ALTER TABLE "public"."nps_responses" ADD CONSTRAINT "nps_responses_score_check" CHECK (score >= 0 AND score <= 10);

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_ajuda_formato" CHECK (ajuda IS NULL OR jsonb_typeof(ajuda) = 'object'::text AND octet_length(ajuda::text) <= 1000);

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_brand_tone_check" CHECK (brand_tone = ANY (ARRAY['profissional'::text, 'consultivo'::text, 'amigavel'::text, 'tecnico'::text, 'descontraido'::text]));

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_business_model_check" CHECK (business_model = ANY (ARRAY['b2b'::text, 'b2c'::text, 'b2b2c'::text, 'mixed'::text]));

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_business_sector_check" CHECK (business_sector IS NULL OR (business_sector = ANY (ARRAY['imobiliario'::text, 'saude'::text, 'educacao'::text, 'varejo'::text, 'servicos'::text, 'tecnologia'::text, 'juridico'::text, 'financeiro'::text, 'alimentacao'::text, 'beleza'::text, 'outro'::text])) OR business_sector ~~ 'outro:%'::text);

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_carteira_dos_vendedores_check" CHECK (carteira_dos_vendedores = ANY (ARRAY['propria'::text, 'todos'::text]));

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_crm_model_formato" CHECK (crm_model IS NULL OR jsonb_typeof(crm_model) = 'object'::text AND octet_length(crm_model::text) <= 8000);

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_distribuicao_leads_check" CHECK (distribuicao_leads = ANY (ARRAY['fila'::text, 'gestor'::text, 'rodizio'::text]));

ALTER TABLE "public"."organizations" ADD CONSTRAINT "organizations_sells_check" CHECK (sells = ANY (ARRAY['products'::text, 'services'::text, 'both'::text]));

ALTER TABLE "public"."pedidos_de_token" ADD CONSTRAINT "pedidos_de_token_chave_check" CHECK (char_length(chave) >= 1 AND char_length(chave) <= 200);

ALTER TABLE "public"."phone_numbers" ADD CONSTRAINT "phone_numbers_inbound_behavior_check" CHECK (inbound_behavior = ANY (ARRAY['ai_answer'::text, 'forward_to_agent'::text, 'voicemail'::text]));

ALTER TABLE "public"."phone_numbers" ADD CONSTRAINT "phone_numbers_provider_check" CHECK (provider = 'twilio'::text);

ALTER TABLE "public"."phone_numbers" ADD CONSTRAINT "phone_numbers_status_check" CHECK (status = ANY (ARRAY['active'::text, 'pending'::text, 'released'::text, 'error'::text]));

ALTER TABLE "public"."products" ADD CONSTRAINT "products_billing_check" CHECK (billing = ANY (ARRAY['one_time'::text, 'monthly'::text, 'yearly'::text, 'hourly'::text]));

ALTER TABLE "public"."products" ADD CONSTRAINT "products_kind_check" CHECK (kind = ANY (ARRAY['product'::text, 'service'::text, 'subscription'::text]));

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_status_check" CHECK (status = ANY (ARRAY['online'::text, 'offline'::text, 'away'::text, 'busy'::text]));

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_assign_type_check" CHECK (assign_type = ANY (ARRAY['individual'::text, 'team'::text]));

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_goal_type_check" CHECK (goal_type = ANY (ARRAY['revenue'::text, 'deals'::text, 'deals_created'::text, 'avg_ticket'::text, 'min_deal_value'::text, 'contacts'::text, 'activities'::text, 'conversion_rate'::text, 'lead_to_deal'::text, 'avg_response_time'::text]));

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_period_kind_check" CHECK (period_kind = ANY (ARRAY['semana'::text, 'mes'::text, 'trimestre'::text, 'semestre'::text, 'ano'::text, 'personalizado'::text]));

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_period_month_check" CHECK (period_month >= 1 AND period_month <= 12);

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_periodo_valido" CHECK (period_end >= period_start);

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'sending'::text, 'sent'::text, 'failed'::text, 'cancelled'::text]));

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_buffer_minutes_check" CHECK (buffer_minutes >= 0 AND buffer_minutes <= 120);

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_default_duration_minutes_check" CHECK (default_duration_minutes >= 15 AND default_duration_minutes <= 240);

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_max_days_ahead_check" CHECK (max_days_ahead >= 1 AND max_days_ahead <= 365);

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_min_notice_minutes_check" CHECK (min_notice_minutes >= 0 AND min_notice_minutes <= 10080);

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_no_show_after_minutes_check" CHECK (no_show_after_minutes >= 5 AND no_show_after_minutes <= 240);

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_reminder_minutes_before_check" CHECK (reminder_minutes_before >= 0 AND reminder_minutes_before <= 10080);

ALTER TABLE "public"."unanswered_questions" ADD CONSTRAINT "unanswered_questions_kind_check" CHECK (kind = ANY (ARRAY['question'::text, 'conflict'::text, 'unreadable_document'::text, 'expired_fact'::text]));

ALTER TABLE "public"."unanswered_questions" ADD CONSTRAINT "unanswered_questions_status_check" CHECK (status = ANY (ARRAY['open'::text, 'resolved'::text, 'ignored'::text]));

ALTER TABLE "public"."voice_agents" ADD CONSTRAINT "voice_agents_max_duration_seconds_check" CHECK (max_duration_seconds >= 60 AND max_duration_seconds <= 1800);

ALTER TABLE "public"."voice_campaign_contacts" ADD CONSTRAINT "voice_campaign_contacts_status_check" CHECK (status = ANY (ARRAY['queued'::text, 'placed'::text, 'completed'::text, 'failed'::text, 'no_answer'::text, 'canceled'::text]));

ALTER TABLE "public"."voice_campaigns" ADD CONSTRAINT "voice_campaigns_max_concurrent_check" CHECK (max_concurrent >= 1 AND max_concurrent <= 10);

ALTER TABLE "public"."voice_campaigns" ADD CONSTRAINT "voice_campaigns_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'running'::text, 'paused'::text, 'completed'::text, 'canceled'::text]));

ALTER TABLE "public"."webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_recipe_hash_check" CHECK (recipe_hash IS NULL OR recipe_hash ~ '^[0-9a-f]{64}$'::text);

ALTER TABLE "public"."webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'sending'::text, 'retrying'::text, 'success'::text, 'failed'::text]));

ALTER TABLE "public"."webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_format_check" CHECK (format = ANY (ARRAY['flowcrm'::text, 'painel_preditivo'::text, 'receita'::text]));

ALTER TABLE "public"."webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_url_check" CHECK (url ~* '^https?://'::text);

ALTER TABLE "public"."webhook_inbound_logs" ADD CONSTRAINT "webhook_inbound_logs_status_check" CHECK (status = ANY (ARRAY['processing'::text, 'success'::text, 'failed'::text, 'duplicate'::text]));

ALTER TABLE "public"."webhook_recipe_versions" ADD CONSTRAINT "webhook_recipe_versions_hash_check" CHECK (hash ~ '^[0-9a-f]{64}$'::text);

ALTER TABLE "public"."webhook_recipe_versions" ADD CONSTRAINT "webhook_recipe_versions_recipe_check" CHECK (jsonb_typeof(recipe) = 'object'::text AND octet_length(recipe::text) <= 262144);

ALTER TABLE "public"."whatsapp_inbound_queue" ADD CONSTRAINT "whatsapp_inbound_queue_reason_check" CHECK (reason = ANY (ARRAY['outside_working_hours'::text, 'ai_cooldown'::text, 'ai_error'::text]));

ALTER TABLE "public"."whatsapp_inbound_queue" ADD CONSTRAINT "whatsapp_inbound_queue_status_check" CHECK (status = ANY (ARRAY['pending'::text, 'processing'::text, 'processed'::text, 'cancelled'::text]));

ALTER TABLE "public"."whatsapp_template_drafts" ADD CONSTRAINT "whatsapp_template_drafts_category_check" CHECK (category = ANY (ARRAY['MARKETING'::text, 'UTILITY'::text, 'AUTHENTICATION'::text]));

ALTER TABLE "public"."whatsapp_template_drafts" ADD CONSTRAINT "whatsapp_template_drafts_status_check" CHECK (status = ANY (ARRAY['draft'::text, 'submitted'::text, 'error'::text]));

ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL;

ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_import_id_fkey" FOREIGN KEY (import_id) REFERENCES imports(id) ON DELETE SET NULL;

ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."activities" ADD CONSTRAINT "activities_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."agent_action_runs" ADD CONSTRAINT "agent_action_runs_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."agent_action_runs" ADD CONSTRAINT "agent_action_runs_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL;

ALTER TABLE "public"."agent_action_runs" ADD CONSTRAINT "agent_action_runs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."ai_knowledge_faqs" ADD CONSTRAINT "ai_knowledge_faqs_from_template_id_fkey" FOREIGN KEY (from_template_id) REFERENCES library_templates(id);

ALTER TABLE "public"."ai_knowledge_faqs" ADD CONSTRAINT "ai_knowledge_faqs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."ai_knowledge_objections" ADD CONSTRAINT "ai_knowledge_objections_from_template_id_fkey" FOREIGN KEY (from_template_id) REFERENCES library_templates(id);

ALTER TABLE "public"."ai_knowledge_objections" ADD CONSTRAINT "ai_knowledge_objections_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."ai_messaging_config" ADD CONSTRAINT "whatsapp_ai_config_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."ai_prompt_versions" ADD CONSTRAINT "ai_prompt_versions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."ai_prompt_versions" ADD CONSTRAINT "ai_prompt_versions_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."ai_source_profiles" ADD CONSTRAINT "ai_source_profiles_initial_stage_id_fkey" FOREIGN KEY (initial_stage_id) REFERENCES pipeline_stages(id) ON DELETE SET NULL;

ALTER TABLE "public"."ai_source_profiles" ADD CONSTRAINT "ai_source_profiles_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."api_keys" ADD CONSTRAINT "api_keys_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."api_keys" ADD CONSTRAINT "api_keys_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."api_keys_registry" ADD CONSTRAINT "api_keys_registry_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."api_keys_registry" ADD CONSTRAINT "api_keys_registry_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."api_rate_limits" ADD CONSTRAINT "api_rate_limits_key_id_fkey" FOREIGN KEY (key_id) REFERENCES api_keys(id) ON DELETE CASCADE;

ALTER TABLE "public"."api_request_logs" ADD CONSTRAINT "api_request_logs_key_id_fkey" FOREIGN KEY (key_id) REFERENCES api_keys(id) ON DELETE SET NULL;

ALTER TABLE "public"."api_request_logs" ADD CONSTRAINT "api_request_logs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_activity_id_fkey" FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE SET NULL;

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL;

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL;

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."appointments" ADD CONSTRAINT "appointments_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."assistente_conversas" ADD CONSTRAINT "assistente_conversas_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."assistente_conversas" ADD CONSTRAINT "assistente_conversas_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."assistente_propostas" ADD CONSTRAINT "assistente_propostas_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."assistente_uso" ADD CONSTRAINT "assistente_uso_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."automation_logs" ADD CONSTRAINT "automation_logs_automation_id_fkey" FOREIGN KEY (automation_id) REFERENCES automations(id) ON DELETE CASCADE;

ALTER TABLE "public"."automation_logs" ADD CONSTRAINT "automation_logs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."automations" ADD CONSTRAINT "automations_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."automations" ADD CONSTRAINT "automations_from_template_id_fkey" FOREIGN KEY (from_template_id) REFERENCES library_templates(id);

ALTER TABLE "public"."automations" ADD CONSTRAINT "automations_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."calendar_integrations" ADD CONSTRAINT "calendar_integrations_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."calendar_integrations" ADD CONSTRAINT "calendar_integrations_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."calendar_oauth_states" ADD CONSTRAINT "calendar_oauth_states_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_activity_id_fkey" FOREIGN KEY (activity_id) REFERENCES activities(id) ON DELETE SET NULL;

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL;

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."calls" ADD CONSTRAINT "calls_phone_number_id_fkey" FOREIGN KEY (phone_number_id) REFERENCES phone_numbers(id) ON DELETE SET NULL;

ALTER TABLE "public"."campaign_recipients" ADD CONSTRAINT "campaign_recipients_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE;

ALTER TABLE "public"."campaign_recipients" ADD CONSTRAINT "campaign_recipients_channel_account_id_fkey" FOREIGN KEY (channel_account_id) REFERENCES channel_accounts(id) ON DELETE SET NULL;

ALTER TABLE "public"."campaign_recipients" ADD CONSTRAINT "campaign_recipients_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."campaign_recipients" ADD CONSTRAINT "campaign_recipients_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL;

ALTER TABLE "public"."campaign_recipients" ADD CONSTRAINT "campaign_recipients_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_channel_account_id_fkey" FOREIGN KEY (channel_account_id) REFERENCES channel_accounts(id) ON DELETE SET NULL;

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."campaigns" ADD CONSTRAINT "campaigns_source_tag_id_fkey" FOREIGN KEY (source_tag_id) REFERENCES tags(id) ON DELETE SET NULL;

ALTER TABLE "public"."capture_forms" ADD CONSTRAINT "capture_forms_automation_id_fkey" FOREIGN KEY (automation_id) REFERENCES automations(id) ON DELETE SET NULL;

ALTER TABLE "public"."capture_forms" ADD CONSTRAINT "capture_forms_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."capture_forms" ADD CONSTRAINT "capture_forms_target_pipeline_id_fkey" FOREIGN KEY (target_pipeline_id) REFERENCES pipelines(id) ON DELETE SET NULL;

ALTER TABLE "public"."capture_forms" ADD CONSTRAINT "capture_forms_target_stage_id_fkey" FOREIGN KEY (target_stage_id) REFERENCES pipeline_stages(id) ON DELETE SET NULL;

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_evolution_config_id_fkey" FOREIGN KEY (evolution_config_id) REFERENCES evolution_configs(id) ON DELETE CASCADE;

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_meta_config_id_fkey" FOREIGN KEY (meta_config_id) REFERENCES meta_configs(id) ON DELETE CASCADE;

ALTER TABLE "public"."channel_accounts" ADD CONSTRAINT "channel_accounts_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."channel_distribution_configs" ADD CONSTRAINT "channel_distribution_configs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."companies" ADD CONSTRAINT "companies_import_id_fkey" FOREIGN KEY (import_id) REFERENCES imports(id) ON DELETE SET NULL;

ALTER TABLE "public"."companies" ADD CONSTRAINT "companies_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."companies" ADD CONSTRAINT "companies_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."conexao_oauth_estados" ADD CONSTRAINT "conexao_oauth_estados_ferramenta_fkey" FOREIGN KEY (ferramenta_id, org_id) REFERENCES ferramentas_da_empresa(id, org_id) ON DELETE CASCADE;

ALTER TABLE "public"."conexao_oauth_estados" ADD CONSTRAINT "conexao_oauth_estados_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_group_members" ADD CONSTRAINT "contact_group_members_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_group_members" ADD CONSTRAINT "contact_group_members_group_id_fkey" FOREIGN KEY (group_id) REFERENCES contact_groups(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_groups" ADD CONSTRAINT "contact_groups_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."contact_groups" ADD CONSTRAINT "contact_groups_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_merges" ADD CONSTRAINT "contact_merges_merged_by_fkey" FOREIGN KEY (merged_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."contact_merges" ADD CONSTRAINT "contact_merges_merged_contact_id_fkey" FOREIGN KEY (merged_contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_merges" ADD CONSTRAINT "contact_merges_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_merges" ADD CONSTRAINT "contact_merges_primary_contact_id_fkey" FOREIGN KEY (primary_contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_tags" ADD CONSTRAINT "contact_tags_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."contact_tags" ADD CONSTRAINT "contact_tags_tag_id_fkey" FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE;

ALTER TABLE "public"."contacts" ADD CONSTRAINT "contacts_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE "public"."contacts" ADD CONSTRAINT "contacts_import_id_fkey" FOREIGN KEY (import_id) REFERENCES imports(id) ON DELETE SET NULL;

ALTER TABLE "public"."contacts" ADD CONSTRAINT "contacts_merged_into_id_fkey" FOREIGN KEY (merged_into_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."contacts" ADD CONSTRAINT "contacts_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."contacts" ADD CONSTRAINT "contacts_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversation_imports" ADD CONSTRAINT "conversation_imports_imported_by_fkey" FOREIGN KEY (imported_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversation_imports" ADD CONSTRAINT "conversation_imports_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "conversation_messages_scheduled_message_id_fkey" FOREIGN KEY (scheduled_message_id) REFERENCES scheduled_messages(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "whatsapp_messages_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "whatsapp_messages_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."conversation_messages" ADD CONSTRAINT "whatsapp_messages_sent_by_fkey" FOREIGN KEY (sent_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversations" ADD CONSTRAINT "conversations_channel_account_id_fkey" FOREIGN KEY (channel_account_id) REFERENCES channel_accounts(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversations" ADD CONSTRAINT "conversations_import_id_fkey" FOREIGN KEY (import_id) REFERENCES conversation_imports(id);

ALTER TABLE "public"."conversations" ADD CONSTRAINT "whatsapp_conversations_assigned_to_fkey" FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversations" ADD CONSTRAINT "whatsapp_conversations_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversations" ADD CONSTRAINT "whatsapp_conversations_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL;

ALTER TABLE "public"."conversations" ADD CONSTRAINT "whatsapp_conversations_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."conversations" ADD CONSTRAINT "whatsapp_conversations_team_id_fkey" FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

ALTER TABLE "public"."convites" ADD CONSTRAINT "convites_aceito_por_fkey" FOREIGN KEY (aceito_por) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."convites" ADD CONSTRAINT "convites_convidado_por_fkey" FOREIGN KEY (convidado_por) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."convites" ADD CONSTRAINT "convites_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."convites" ADD CONSTRAINT "convites_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."crm_connections" ADD CONSTRAINT "crm_connections_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."crm_connections" ADD CONSTRAINT "crm_connections_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."crm_oauth_states" ADD CONSTRAINT "crm_oauth_states_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."deal_products" ADD CONSTRAINT "deal_products_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE;

ALTER TABLE "public"."deal_products" ADD CONSTRAINT "deal_products_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT;

ALTER TABLE "public"."deal_tags" ADD CONSTRAINT "deal_tags_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE CASCADE;

ALTER TABLE "public"."deal_tags" ADD CONSTRAINT "deal_tags_tag_id_fkey" FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE;

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_company_id_fkey" FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL;

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_import_id_fkey" FOREIGN KEY (import_id) REFERENCES imports(id) ON DELETE SET NULL;

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_loss_reason_id_fkey" FOREIGN KEY (loss_reason_id) REFERENCES loss_reasons(id) ON DELETE SET NULL;

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."deals" ADD CONSTRAINT "deals_stage_id_fkey" FOREIGN KEY (stage_id) REFERENCES pipeline_stages(id) ON DELETE SET NULL;

ALTER TABLE "public"."email_connections" ADD CONSTRAINT "email_connections_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_connections" ADD CONSTRAINT "email_connections_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_sequence_enrollments" ADD CONSTRAINT "email_sequence_enrollments_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_sequence_enrollments" ADD CONSTRAINT "email_sequence_enrollments_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_sequence_enrollments" ADD CONSTRAINT "email_sequence_enrollments_sequence_id_fkey" FOREIGN KEY (sequence_id) REFERENCES email_sequences(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_sequence_steps" ADD CONSTRAINT "email_sequence_steps_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_sequence_steps" ADD CONSTRAINT "email_sequence_steps_sequence_id_fkey" FOREIGN KEY (sequence_id) REFERENCES email_sequences(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_sequence_steps" ADD CONSTRAINT "email_sequence_steps_template_id_fkey" FOREIGN KEY (template_id) REFERENCES email_templates(id) ON DELETE SET NULL;

ALTER TABLE "public"."email_sequences" ADD CONSTRAINT "email_sequences_from_template_id_fkey" FOREIGN KEY (from_template_id) REFERENCES library_templates(id);

ALTER TABLE "public"."email_sequences" ADD CONSTRAINT "email_sequences_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_settings" ADD CONSTRAINT "email_settings_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."email_templates" ADD CONSTRAINT "email_templates_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."email_templates" ADD CONSTRAINT "email_templates_from_template_id_fkey" FOREIGN KEY (from_template_id) REFERENCES library_templates(id);

ALTER TABLE "public"."email_templates" ADD CONSTRAINT "email_templates_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."emails" ADD CONSTRAINT "emails_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."emails" ADD CONSTRAINT "emails_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL;

ALTER TABLE "public"."emails" ADD CONSTRAINT "emails_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."emails" ADD CONSTRAINT "emails_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."envios_do_crm" ADD CONSTRAINT "envios_do_crm_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."erp_integration_configs" ADD CONSTRAINT "erp_integration_configs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."erp_webhook_logs" ADD CONSTRAINT "erp_webhook_logs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."evolution_configs" ADD CONSTRAINT "evolution_instances_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."ferramentas_da_empresa" ADD CONSTRAINT "ferramentas_da_empresa_webhook_endpoint_id_fkey" FOREIGN KEY (webhook_endpoint_id) REFERENCES webhook_endpoints(id) ON DELETE SET NULL;

ALTER TABLE "public"."followup_configs" ADD CONSTRAINT "followup_configs_from_template_id_fkey" FOREIGN KEY (from_template_id) REFERENCES library_templates(id);

ALTER TABLE "public"."followup_configs" ADD CONSTRAINT "followup_configs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."followup_executions" ADD CONSTRAINT "followup_executions_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."followup_executions" ADD CONSTRAINT "followup_executions_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."followup_steps" ADD CONSTRAINT "followup_steps_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."google_oauth_tokens" ADD CONSTRAINT "google_oauth_tokens_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."import_rows" ADD CONSTRAINT "import_rows_import_id_fkey" FOREIGN KEY (import_id) REFERENCES imports(id) ON DELETE CASCADE;

ALTER TABLE "public"."import_rows" ADD CONSTRAINT "import_rows_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."imports" ADD CONSTRAINT "imports_connection_id_fkey" FOREIGN KEY (connection_id) REFERENCES crm_connections(id) ON DELETE SET NULL;

ALTER TABLE "public"."imports" ADD CONSTRAINT "imports_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."imports" ADD CONSTRAINT "imports_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."integration_configs" ADD CONSTRAINT "integration_configs_connected_by_fkey" FOREIGN KEY (connected_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."integration_configs" ADD CONSTRAINT "integration_configs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."integration_sandbox_captures" ADD CONSTRAINT "integration_sandbox_captures_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."integration_sandbox_captures" ADD CONSTRAINT "integration_sandbox_captures_session_id_fkey" FOREIGN KEY (session_id) REFERENCES integration_sandbox_sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."integration_sandbox_sessions" ADD CONSTRAINT "integration_sandbox_sessions_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_document_id_fkey" FOREIGN KEY (document_id) REFERENCES knowledge_documents(id) ON DELETE CASCADE;

ALTER TABLE "public"."knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."knowledge_documents" ADD CONSTRAINT "knowledge_documents_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."knowledge_documents" ADD CONSTRAINT "knowledge_documents_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."knowledge_facts" ADD CONSTRAINT "knowledge_facts_confirmed_by_fkey" FOREIGN KEY (confirmed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."knowledge_facts" ADD CONSTRAINT "knowledge_facts_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."lead_score_history" ADD CONSTRAINT "lead_score_history_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."lead_score_history" ADD CONSTRAINT "lead_score_history_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."lead_scoring_rules" ADD CONSTRAINT "lead_scoring_rules_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."loss_reasons" ADD CONSTRAINT "loss_reasons_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."messaging_config" ADD CONSTRAINT "whatsapp_config_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."meta_configs" ADD CONSTRAINT "meta_instances_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_fkey" FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE;

ALTER TABLE "public"."notification_deliveries" ADD CONSTRAINT "notification_deliveries_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."notification_deliveries" ADD CONSTRAINT "notification_deliveries_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."notification_preferences" ADD CONSTRAINT "notification_preferences_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."notification_templates" ADD CONSTRAINT "notification_templates_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."nps_configs" ADD CONSTRAINT "nps_configs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."nps_responses" ADD CONSTRAINT "nps_responses_agent_id_fkey" FOREIGN KEY (agent_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."nps_responses" ADD CONSTRAINT "nps_responses_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."nps_responses" ADD CONSTRAINT "nps_responses_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."nps_responses" ADD CONSTRAINT "nps_responses_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."onboarding_progress" ADD CONSTRAINT "onboarding_progress_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."phone_numbers" ADD CONSTRAINT "phone_numbers_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."pipeline_stages" ADD CONSTRAINT "pipeline_stages_move_on_reply_from_stage_id_fkey" FOREIGN KEY (move_on_reply_from_stage_id) REFERENCES pipeline_stages(id) ON DELETE SET NULL;

ALTER TABLE "public"."pipeline_stages" ADD CONSTRAINT "pipeline_stages_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."pipeline_stages" ADD CONSTRAINT "pipeline_stages_pipeline_id_fkey" FOREIGN KEY (pipeline_id) REFERENCES pipelines(id) ON DELETE CASCADE;

ALTER TABLE "public"."pipelines" ADD CONSTRAINT "pipelines_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."products" ADD CONSTRAINT "products_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."quick_replies" ADD CONSTRAINT "quick_replies_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."quick_replies" ADD CONSTRAINT "quick_replies_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."rodizio_de_leads_vez" ADD CONSTRAINT "rodizio_de_leads_vez_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."rodizio_de_leads_vez" ADD CONSTRAINT "rodizio_de_leads_vez_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_team_id_fkey" FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

ALTER TABLE "public"."sales_goals" ADD CONSTRAINT "sales_goals_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL;

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_deal_id_fkey" FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL;

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."scheduled_messages" ADD CONSTRAINT "scheduled_messages_pipeline_stage_id_fkey" FOREIGN KEY (pipeline_stage_id) REFERENCES pipeline_stages(id) ON DELETE SET NULL;

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_default_owner_id_fkey" FOREIGN KEY (default_owner_id) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."scheduling_policies" ADD CONSTRAINT "scheduling_policies_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."setup_progress" ADD CONSTRAINT "setup_progress_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."sla_configs" ADD CONSTRAINT "sla_configs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."subido_feed_settings" ADD CONSTRAINT "subido_feed_settings_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."subido_feed_settings" ADD CONSTRAINT "subido_feed_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."tags" ADD CONSTRAINT "tags_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."team_members" ADD CONSTRAINT "team_members_team_id_fkey" FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE;

ALTER TABLE "public"."team_members" ADD CONSTRAINT "team_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."teams" ADD CONSTRAINT "teams_manager_id_fkey" FOREIGN KEY (manager_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."teams" ADD CONSTRAINT "teams_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."tracking_events" ADD CONSTRAINT "tracking_events_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."tracking_events" ADD CONSTRAINT "tracking_events_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."unanswered_questions" ADD CONSTRAINT "unanswered_questions_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL;

ALTER TABLE "public"."unanswered_questions" ADD CONSTRAINT "unanswered_questions_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE SET NULL;

ALTER TABLE "public"."unanswered_questions" ADD CONSTRAINT "unanswered_questions_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."unanswered_questions" ADD CONSTRAINT "unanswered_questions_resolved_fact_id_fkey" FOREIGN KEY (resolved_fact_id) REFERENCES knowledge_facts(id) ON DELETE SET NULL;

ALTER TABLE "public"."user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."voice_agents" ADD CONSTRAINT "voice_agents_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."voice_campaign_contacts" ADD CONSTRAINT "voice_campaign_contacts_call_id_fkey" FOREIGN KEY (call_id) REFERENCES calls(id) ON DELETE SET NULL;

ALTER TABLE "public"."voice_campaign_contacts" ADD CONSTRAINT "voice_campaign_contacts_campaign_id_fkey" FOREIGN KEY (campaign_id) REFERENCES voice_campaigns(id) ON DELETE CASCADE;

ALTER TABLE "public"."voice_campaign_contacts" ADD CONSTRAINT "voice_campaign_contacts_contact_id_fkey" FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE;

ALTER TABLE "public"."voice_campaign_contacts" ADD CONSTRAINT "voice_campaign_contacts_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."voice_campaigns" ADD CONSTRAINT "voice_campaigns_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."voice_campaigns" ADD CONSTRAINT "voice_campaigns_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."voice_campaigns" ADD CONSTRAINT "voice_campaigns_phone_number_id_fkey" FOREIGN KEY (phone_number_id) REFERENCES phone_numbers(id) ON DELETE SET NULL;

ALTER TABLE "public"."webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_endpoint_id_fkey" FOREIGN KEY (endpoint_id) REFERENCES webhook_endpoints(id) ON DELETE CASCADE;

ALTER TABLE "public"."webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."webhook_inbound_keys" ADD CONSTRAINT "webhook_inbound_keys_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE "public"."webhook_inbound_keys" ADD CONSTRAINT "webhook_inbound_keys_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."webhook_inbound_logs" ADD CONSTRAINT "webhook_inbound_logs_key_id_fkey" FOREIGN KEY (key_id) REFERENCES webhook_inbound_keys(id) ON DELETE SET NULL;

ALTER TABLE "public"."webhook_inbound_logs" ADD CONSTRAINT "webhook_inbound_logs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."webhook_recipe_versions" ADD CONSTRAINT "webhook_recipe_versions_endpoint_id_fkey" FOREIGN KEY (endpoint_id) REFERENCES webhook_endpoints(id) ON DELETE CASCADE;

ALTER TABLE "public"."webhook_recipe_versions" ADD CONSTRAINT "webhook_recipe_versions_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."whatsapp_inbound_queue" ADD CONSTRAINT "whatsapp_inbound_queue_conversation_id_fkey" FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE;

ALTER TABLE "public"."whatsapp_inbound_queue" ADD CONSTRAINT "whatsapp_inbound_queue_message_id_fkey" FOREIGN KEY (message_id) REFERENCES conversation_messages(id) ON DELETE CASCADE;

ALTER TABLE "public"."whatsapp_inbound_queue" ADD CONSTRAINT "whatsapp_inbound_queue_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."whatsapp_template_drafts" ADD CONSTRAINT "whatsapp_template_drafts_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

ALTER TABLE "public"."zernio_configs" ADD CONSTRAINT "zernio_configs_org_id_fkey" FOREIGN KEY (org_id) REFERENCES organizations(id) ON DELETE CASCADE;

CREATE INDEX activities_demo_idx ON public.activities USING btree (org_id) WHERE is_demo;

CREATE INDEX activities_tarefa_aberta_idx ON public.activities USING btree (user_id) WHERE ((type = 'task'::activity_type) AND (completed_at IS NULL));

CREATE INDEX agent_action_runs_contato_idx ON public.agent_action_runs USING btree (contact_id) WHERE (contact_id IS NOT NULL);

CREATE INDEX agent_action_runs_conv_idx ON public.agent_action_runs USING btree (conversation_id, started_at DESC);

CREATE INDEX ai_knowledge_faqs_fts_idx ON public.ai_knowledge_faqs USING gin (fts);

CREATE INDEX ai_knowledge_faqs_trgm_idx ON public.ai_knowledge_faqs USING gin (question gin_trgm_ops);

CREATE INDEX ai_knowledge_objections_fts_idx ON public.ai_knowledge_objections USING gin (fts);

CREATE INDEX ai_knowledge_objections_trgm_idx ON public.ai_knowledge_objections USING gin (objection gin_trgm_ops);

CREATE INDEX api_keys_registry_org_service_idx ON public.api_keys_registry USING btree (org_id, service_name);

CREATE INDEX appointments_contato_idx ON public.appointments USING btree (contact_id, starts_at);

CREATE INDEX appointments_lembrete_idx ON public.appointments USING btree (starts_at) WHERE (status = ANY (ARRAY['scheduled'::text, 'confirmed'::text]));

CREATE INDEX appointments_org_inicio_idx ON public.appointments USING btree (org_id, starts_at);

CREATE INDEX appointments_owner_idx ON public.appointments USING btree (owner_id) WHERE (owner_id IS NOT NULL);

CREATE INDEX appointments_reserva_de_fora_idx ON public.appointments USING btree (org_id, external_event_id) WHERE (external_event_id IS NOT NULL);

CREATE INDEX assistente_conversas_usuario_idx ON public.assistente_conversas USING btree (user_id, updated_at DESC);

CREATE INDEX assistente_propostas_org_criada_em_idx ON public.assistente_propostas USING btree (org_id, criada_em DESC);

CREATE INDEX automation_logs_da_automacao_idx ON public.automation_logs USING btree (automation_id, ran_at DESC);

CREATE INDEX automation_logs_fila_idx ON public.automation_logs USING btree (ran_at) WHERE (status = 'queued'::text);

CREATE INDEX automation_logs_rodando_idx ON public.automation_logs USING btree (ran_at) WHERE (status = 'processing'::text);

CREATE INDEX calls_contact_idx ON public.calls USING btree (contact_id, created_at DESC);

CREATE INDEX calls_org_created_idx ON public.calls USING btree (org_id, created_at DESC);

CREATE INDEX campaign_recipients_contato_idx ON public.campaign_recipients USING btree (contact_id) WHERE (contact_id IS NOT NULL);

CREATE INDEX campaign_recipients_provider_idx ON public.campaign_recipients USING btree (provider_message_id) WHERE (provider_message_id IS NOT NULL);

CREATE INDEX campaign_recipients_sem_conversa_idx ON public.campaign_recipients USING btree (org_id, COALESCE(telefone_chave(phone_number), phone_number)) WHERE ((status = 'sent'::text) AND (conversation_id IS NULL));

CREATE INDEX companies_demo_idx ON public.companies USING btree (org_id) WHERE is_demo;

CREATE INDEX conexao_oauth_estados_created_at_idx ON public.conexao_oauth_estados USING btree (created_at);

CREATE INDEX conexao_oauth_estados_ferramenta_idx ON public.conexao_oauth_estados USING btree (ferramenta_id);

CREATE INDEX contact_group_members_contato_idx ON public.contact_group_members USING btree (contact_id);

CREATE INDEX contact_merges_juntado_idx ON public.contact_merges USING btree (merged_contact_id);

CREATE INDEX contact_merges_principal_idx ON public.contact_merges USING btree (primary_contact_id);

CREATE INDEX contacts_criacao_idx ON public.contacts USING btree (org_id, created_at, id);

CREATE INDEX contacts_demo_idx ON public.contacts USING btree (org_id) WHERE is_demo;

CREATE INDEX contacts_juntado_em_idx ON public.contacts USING btree (merged_into_id) WHERE (merged_into_id IS NOT NULL);

CREATE INDEX contacts_phone_chave_idx ON public.contacts USING btree (org_id, telefone_chave(phone)) WHERE (merged_into_id IS NULL);

CREATE INDEX contacts_sem_responsavel_idx ON public.contacts USING btree (org_id) WHERE (owner_id IS NULL);

CREATE INDEX contacts_whatsapp_chave_idx ON public.contacts USING btree (org_id, telefone_chave(whatsapp_phone)) WHERE (merged_into_id IS NULL);

CREATE INDEX conversation_messages_demo_idx ON public.conversation_messages USING btree (org_id) WHERE is_demo;

CREATE INDEX conversation_messages_falhas_idx ON public.conversation_messages USING btree (org_id, sent_at DESC) WHERE (status = 'failed'::text);

CREATE INDEX conversations_assigned_idx ON public.conversations USING btree (assigned_to) WHERE (assigned_to IS NOT NULL);

CREATE INDEX conversations_contact_idx ON public.conversations USING btree (contact_id);

CREATE INDEX conversations_demo_idx ON public.conversations USING btree (org_id) WHERE is_demo;

CREATE INDEX conversations_encerradas_sem_pesquisa_idx ON public.conversations USING btree (org_id, resolved_at) WHERE ((status = 'closed'::conversation_status) AND (nps_em IS NULL));

CREATE INDEX conversations_esperando_a_ia_idx ON public.conversations USING btree (aguardando_desde) WHERE ((status = 'ai_active'::conversation_status) AND (aguardando_desde IS NOT NULL));

CREATE INDEX conversations_id_no_canal_idx ON public.conversations USING btree (org_id, channel_contact_id) WHERE (channel_contact_id IS NOT NULL);

CREATE UNIQUE INDEX conversations_unica_por_conta ON public.conversations USING btree (org_id, channel, phone_number, COALESCE(channel_account_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE UNIQUE INDEX convites_um_aberto_por_email ON public.convites USING btree (org_id, email) WHERE ((aceito_em IS NULL) AND (cancelado_em IS NULL));

CREATE INDEX deals_alteracao_idx ON public.deals USING btree (org_id, updated_at, id);

CREATE INDEX deals_contact_idx ON public.deals USING btree (contact_id);

CREATE INDEX deals_demo_idx ON public.deals USING btree (org_id) WHERE is_demo;

CREATE INDEX email_sequence_enrollments_contato_idx ON public.email_sequence_enrollments USING btree (contact_id);

CREATE INDEX emails_demo_idx ON public.emails USING btree (org_id) WHERE is_demo;

CREATE INDEX envios_do_crm_enviado_em_idx ON public.envios_do_crm USING btree (enviado_em);

CREATE INDEX erp_webhook_logs_fila_idx ON public.erp_webhook_logs USING btree (created_at) WHERE ((direction = 'outbound'::text) AND (status = 'pending'::text));

CREATE INDEX erp_webhook_logs_pedido_idx ON public.erp_webhook_logs USING btree (org_id, event_type, ((payload ->> 'pedido_id'::text))) WHERE (status = 'success'::text);

CREATE INDEX ferramentas_da_empresa_org_status_idx ON public.ferramentas_da_empresa USING btree (org_id, status);

CREATE UNIQUE INDEX ferramentas_da_empresa_segredo_por_org ON public.ferramentas_da_empresa USING btree (org_id, segredo) WHERE (segredo IS NOT NULL);

CREATE UNIQUE INDEX ferramentas_da_empresa_sistema_por_org ON public.ferramentas_da_empresa USING btree (org_id, sistema) WHERE (sistema IS NOT NULL);

CREATE INDEX ferramentas_da_empresa_sync_idx ON public.ferramentas_da_empresa USING btree (sincronizada_em NULLS FIRST) WHERE ((status = 'conectada'::text) AND (segredo IS NOT NULL));

CREATE UNIQUE INDEX ferramentas_da_empresa_um_onboarding_por_org ON public.ferramentas_da_empresa USING btree (org_id) WHERE (origem = 'onboarding'::text);

CREATE UNIQUE INDEX ferramentas_da_empresa_webhook_endpoint_idx ON public.ferramentas_da_empresa USING btree (webhook_endpoint_id) WHERE (webhook_endpoint_id IS NOT NULL);

CREATE UNIQUE INDEX followup_executions_uma_por_silencio_idx ON public.followup_executions USING btree (conversation_id) WHERE (status <> 'replied'::text);

CREATE INDEX idx_activities_contact ON public.activities USING btree (contact_id);

CREATE INDEX idx_activities_contact_created ON public.activities USING btree (contact_id, created_at DESC) WHERE (contact_id IS NOT NULL);

CREATE INDEX idx_activities_deal ON public.activities USING btree (deal_id);

CREATE INDEX idx_activities_org ON public.activities USING btree (org_id);

CREATE INDEX idx_ai_source_profiles_lookup ON public.ai_source_profiles USING btree (org_id, lower(source)) WHERE is_active;

CREATE INDEX idx_api_request_logs_org ON public.api_request_logs USING btree (org_id, created_at DESC);

CREATE INDEX idx_audit_org ON public.audit_logs USING btree (org_id, created_at DESC);

CREATE INDEX idx_campaign_recipients ON public.campaign_recipients USING btree (campaign_id, status);

CREATE INDEX idx_campaigns_channel ON public.campaigns USING btree (org_id, channel, status);

CREATE INDEX idx_channel_accounts_org ON public.channel_accounts USING btree (org_id, provider, channel) WHERE is_active;

CREATE INDEX idx_channel_dist_org ON public.channel_distribution_configs USING btree (org_id, channel);

CREATE INDEX idx_companies_org ON public.companies USING btree (org_id);

CREATE INDEX idx_contacts_active ON public.contacts USING btree (org_id, is_active) WHERE (is_active = true);

CREATE INDEX idx_contacts_channel_contact_id ON public.contacts USING btree (org_id, ((custom_fields ->> 'channel'::text)), ((custom_fields ->> 'channel_contact_id'::text))) WHERE (merged_into_id IS NULL);

CREATE INDEX idx_contacts_merged_into ON public.contacts USING btree (merged_into_id) WHERE (merged_into_id IS NOT NULL);

CREATE INDEX idx_contacts_org ON public.contacts USING btree (org_id);

CREATE INDEX idx_contacts_owner ON public.contacts USING btree (owner_id);

CREATE INDEX idx_contacts_phone ON public.contacts USING btree (org_id, whatsapp_phone);

CREATE INDEX idx_conv_channel ON public.conversations USING btree (org_id, channel);

CREATE INDEX idx_conv_last ON public.conversations USING btree (org_id, last_message_at DESC);

CREATE INDEX idx_conv_msg_scheduled ON public.conversation_messages USING btree (scheduled_message_id) WHERE (scheduled_message_id IS NOT NULL);

CREATE INDEX idx_conv_org ON public.conversations USING btree (org_id);

CREATE INDEX idx_conv_phone ON public.conversations USING btree (org_id, phone_number);

CREATE INDEX idx_conversations_conta ON public.conversations USING btree (org_id, channel_account_id);

CREATE INDEX idx_deals_org ON public.deals USING btree (org_id);

CREATE INDEX idx_deals_org_closed_at ON public.deals USING btree (org_id, closed_at) WHERE (closed_at IS NOT NULL);

CREATE INDEX idx_deals_owner ON public.deals USING btree (owner_id);

CREATE INDEX idx_deals_stage ON public.deals USING btree (stage_id);

CREATE INDEX idx_email_sequence_enrollments_active ON public.email_sequence_enrollments USING btree (org_id, enrolled_at) WHERE (status = 'active'::text);

CREATE INDEX idx_emails_contact ON public.emails USING btree (contact_id, sent_at DESC) WHERE (contact_id IS NOT NULL);

CREATE INDEX idx_erp_logs_org ON public.erp_webhook_logs USING btree (org_id, created_at DESC);

CREATE INDEX idx_followup_next ON public.followup_executions USING btree (status, next_attempt_at);

CREATE INDEX idx_import_rows_import ON public.import_rows USING btree (import_id, row_number);

CREATE UNIQUE INDEX idx_lead_scoring_rules_event_channel ON public.lead_scoring_rules USING btree (org_id, event_type, channel) WHERE (channel IS NOT NULL);

CREATE UNIQUE INDEX idx_lead_scoring_rules_event_global ON public.lead_scoring_rules USING btree (org_id, event_type) WHERE (channel IS NULL);

CREATE INDEX idx_library_templates_category ON public.library_templates USING btree (category, is_active, sort_order);

CREATE UNIQUE INDEX idx_library_templates_unique ON public.library_templates USING btree (category, title);

CREATE INDEX idx_msg_conv ON public.conversation_messages USING btree (conversation_id, sent_at DESC);

CREATE INDEX idx_notification_deliveries_pending ON public.notification_deliveries USING btree (scheduled_at) WHERE (status = 'pending'::text);

CREATE INDEX idx_notifications ON public.notifications USING btree (user_id, is_read, created_at DESC);

CREATE INDEX idx_nps_responses_conversation ON public.nps_responses USING btree (conversation_id);

CREATE INDEX idx_nps_responses_pending ON public.nps_responses USING btree (org_id, conversation_id) WHERE (score IS NULL);

CREATE INDEX idx_profiles_org ON public.profiles USING btree (org_id);

CREATE INDEX idx_quick_replies_org ON public.quick_replies USING btree (org_id, shortcut);

CREATE INDEX idx_sales_goals_org_periodo ON public.sales_goals USING btree (org_id, period_start, period_end);

CREATE INDEX idx_scheduled_messages_pending ON public.scheduled_messages USING btree (org_id, scheduled_at) WHERE (status = 'pending'::text);

CREATE INDEX idx_setup_progress_org ON public.setup_progress USING btree (org_id);

CREATE INDEX idx_tracking_events_form ON public.tracking_events USING btree (org_id, ((meta ->> 'form_id'::text)), created_at) WHERE (event_type = 'form_submitted'::text);

CREATE INDEX idx_wpp_queue_pending ON public.whatsapp_inbound_queue USING btree (org_id, status, process_after);

CREATE INDEX integration_sandbox_captures_session_idx ON public.integration_sandbox_captures USING btree (session_id, created_at);

CREATE INDEX knowledge_chunks_document_idx ON public.knowledge_chunks USING btree (org_id, document_id, chunk_index);

CREATE INDEX knowledge_chunks_fts_idx ON public.knowledge_chunks USING gin (fts);

CREATE INDEX knowledge_chunks_trgm_idx ON public.knowledge_chunks USING gin (content gin_trgm_ops);

CREATE UNIQUE INDEX knowledge_documents_org_fingerprint_unique ON public.knowledge_documents USING btree (org_id, fingerprint) WHERE (fingerprint IS NOT NULL);

CREATE INDEX knowledge_documents_org_status_idx ON public.knowledge_documents USING btree (org_id, status, updated_at DESC);

CREATE INDEX knowledge_facts_fts_idx ON public.knowledge_facts USING gin (fts);

CREATE INDEX knowledge_facts_org_status_idx ON public.knowledge_facts USING btree (org_id, status, category, updated_at DESC);

CREATE INDEX knowledge_facts_trgm_idx ON public.knowledge_facts USING gin (fact gin_trgm_ops);

CREATE INDEX lead_score_history_contato_idx ON public.lead_score_history USING btree (contact_id, created_at DESC);

CREATE INDEX lead_score_history_demo_idx ON public.lead_score_history USING btree (org_id) WHERE is_demo;

CREATE INDEX nps_responses_agradecer_idx ON public.nps_responses USING btree (responded_at) WHERE ((score IS NOT NULL) AND (thanked_at IS NULL));

CREATE INDEX nps_responses_contato_idx ON public.nps_responses USING btree (contact_id) WHERE (contact_id IS NOT NULL);

CREATE INDEX pedidos_de_token_chave_criado_em_idx ON public.pedidos_de_token USING btree (chave, criado_em);

CREATE UNIQUE INDEX pipelines_um_padrao_por_org ON public.pipelines USING btree (org_id) WHERE is_default;

CREATE INDEX products_demo_idx ON public.products USING btree (org_id) WHERE is_demo;

CREATE INDEX products_org_external_id_idx ON public.products USING btree (org_id, ((custom_fields ->> 'external_id'::text))) WHERE ((custom_fields ->> 'external_id'::text) IS NOT NULL);

CREATE UNIQUE INDEX products_org_external_id_uq ON public.products USING btree (org_id, ((custom_fields ->> 'external_id'::text))) WHERE (custom_fields ? 'external_id'::text);

CREATE INDEX profiles_manager_idx ON public.profiles USING btree (manager_id) WHERE (manager_id IS NOT NULL);

CREATE INDEX sales_goals_demo_idx ON public.sales_goals USING btree (org_id) WHERE is_demo;

CREATE INDEX scheduled_messages_contato_idx ON public.scheduled_messages USING btree (contact_id);

CREATE INDEX scheduled_messages_fila_idx ON public.scheduled_messages USING btree (scheduled_at) WHERE (status = ANY (ARRAY['pending'::text, 'sending'::text]));

CREATE INDEX tracking_events_contato_idx ON public.tracking_events USING btree (contact_id) WHERE (contact_id IS NOT NULL);

CREATE INDEX unanswered_questions_contato_idx ON public.unanswered_questions USING btree (contact_id) WHERE (contact_id IS NOT NULL);

CREATE INDEX unanswered_questions_org_status_idx ON public.unanswered_questions USING btree (org_id, status, kind, created_at DESC);

CREATE UNIQUE INDEX uniq_channel_accounts_notificacoes ON public.channel_accounts USING btree (org_id) WHERE notifications_default;

CREATE UNIQUE INDEX uniq_contact_canal_por_org ON public.contacts USING btree (org_id, ((custom_fields ->> 'channel'::text)), ((custom_fields ->> 'channel_contact_id'::text))) WHERE (((custom_fields ->> 'channel_contact_id'::text) IS NOT NULL) AND ((custom_fields ->> 'channel'::text) IS DISTINCT FROM 'whatsapp'::text) AND (merged_into_id IS NULL));

CREATE UNIQUE INDEX uniq_contact_email_por_org ON public.contacts USING btree (org_id, lower(email)) WHERE ((email IS NOT NULL) AND (merged_into_id IS NULL));

CREATE UNIQUE INDEX uniq_contact_whatsapp_por_org ON public.contacts USING btree (org_id, whatsapp_phone) WHERE ((whatsapp_phone IS NOT NULL) AND (merged_into_id IS NULL));

CREATE INDEX voice_campaign_contacts_contato_idx ON public.voice_campaign_contacts USING btree (contact_id);

CREATE INDEX voice_campaign_contacts_fila_idx ON public.voice_campaign_contacts USING btree (campaign_id, status, dispatch_after);

CREATE INDEX webhook_deliveries_endpoint_idx ON public.webhook_deliveries USING btree (endpoint_id, created_at DESC);

CREATE INDEX webhook_deliveries_fila_idx ON public.webhook_deliveries USING btree (next_attempt_at) WHERE (status = ANY (ARRAY['pending'::text, 'retrying'::text, 'sending'::text]));

CREATE INDEX webhook_endpoints_org_idx ON public.webhook_endpoints USING btree (org_id) WHERE is_active;

CREATE UNIQUE INDEX webhook_inbound_logs_idempotencia ON public.webhook_inbound_logs USING btree (key_id, idempotency_key) WHERE ((idempotency_key IS NOT NULL) AND (status = ANY (ARRAY['processing'::text, 'success'::text])));

CREATE INDEX webhook_inbound_logs_org_idx ON public.webhook_inbound_logs USING btree (org_id, created_at DESC);

CREATE VIEW public.agent_conversation_load WITH (security_invoker=true) AS  SELECT org_id,
    assigned_to AS agent_id,
    channel,
    count(*) AS active_conversations,
    COALESCE(sum(unread_count), 0::bigint) AS total_unread
   FROM conversations c
  WHERE (status = ANY (ARRAY['ai_active'::conversation_status, 'human_takeover'::conversation_status])) AND assigned_to IS NOT NULL
  GROUP BY org_id, assigned_to, channel;

CREATE VIEW public.products_with_metrics WITH (security_invoker=on) AS  SELECT p.id,
    p.org_id,
    p.name,
    p.description,
    p.price,
    p.currency,
    p.is_active,
    p.custom_fields,
    p.created_at,
    p.updated_at,
    p.is_demo,
    p.stock_quantity,
    p.stock_minimum_alert,
    p.track_stock,
    count(dp.id) FILTER (WHERE d.status = 'open'::deal_status) AS deals_in_progress,
    count(dp.id) FILTER (WHERE d.status = 'won'::deal_status) AS deals_won,
    sum(dp.total_price) FILTER (WHERE d.status = 'won'::deal_status) AS total_revenue
   FROM products p
     LEFT JOIN deal_products dp ON dp.product_id = p.id
     LEFT JOIN deals d ON d.id = dp.deal_id
  GROUP BY p.id;

REVOKE ALL ON TABLE "drizzle"."__drizzle_migrations" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

ALTER TABLE "public"."activities" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."activities" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."activities" TO "anon";

GRANT SELECT ON TABLE "public"."activities" TO "anon";

GRANT UPDATE ON TABLE "public"."activities" TO "anon";

GRANT DELETE ON TABLE "public"."activities" TO "anon";

GRANT TRUNCATE ON TABLE "public"."activities" TO "anon";

GRANT REFERENCES ON TABLE "public"."activities" TO "anon";

GRANT TRIGGER ON TABLE "public"."activities" TO "anon";

GRANT MAINTAIN ON TABLE "public"."activities" TO "anon";

GRANT INSERT ON TABLE "public"."activities" TO "authenticated";

GRANT SELECT ON TABLE "public"."activities" TO "authenticated";

GRANT UPDATE ON TABLE "public"."activities" TO "authenticated";

GRANT DELETE ON TABLE "public"."activities" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."activities" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."activities" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."activities" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."activities" TO "authenticated";

GRANT INSERT ON TABLE "public"."activities" TO "service_role";

GRANT SELECT ON TABLE "public"."activities" TO "service_role";

GRANT UPDATE ON TABLE "public"."activities" TO "service_role";

GRANT DELETE ON TABLE "public"."activities" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."activities" TO "service_role";

GRANT REFERENCES ON TABLE "public"."activities" TO "service_role";

GRANT TRIGGER ON TABLE "public"."activities" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."activities" TO "service_role";

ALTER TABLE "public"."agent_action_runs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."agent_action_runs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."agent_action_runs" TO "anon";

GRANT SELECT ON TABLE "public"."agent_action_runs" TO "anon";

GRANT UPDATE ON TABLE "public"."agent_action_runs" TO "anon";

GRANT DELETE ON TABLE "public"."agent_action_runs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."agent_action_runs" TO "anon";

GRANT REFERENCES ON TABLE "public"."agent_action_runs" TO "anon";

GRANT TRIGGER ON TABLE "public"."agent_action_runs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."agent_action_runs" TO "anon";

GRANT INSERT ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT SELECT ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT DELETE ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."agent_action_runs" TO "authenticated";

GRANT INSERT ON TABLE "public"."agent_action_runs" TO "service_role";

GRANT SELECT ON TABLE "public"."agent_action_runs" TO "service_role";

GRANT UPDATE ON TABLE "public"."agent_action_runs" TO "service_role";

GRANT DELETE ON TABLE "public"."agent_action_runs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."agent_action_runs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."agent_action_runs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."agent_action_runs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."agent_action_runs" TO "service_role";

REVOKE ALL ON TABLE "public"."agent_conversation_load" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT SELECT ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT UPDATE ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT DELETE ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT TRUNCATE ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT REFERENCES ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT TRIGGER ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT MAINTAIN ON TABLE "public"."agent_conversation_load" TO "anon";

GRANT INSERT ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT SELECT ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT UPDATE ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT DELETE ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."agent_conversation_load" TO "authenticated";

GRANT INSERT ON TABLE "public"."agent_conversation_load" TO "service_role";

GRANT SELECT ON TABLE "public"."agent_conversation_load" TO "service_role";

GRANT UPDATE ON TABLE "public"."agent_conversation_load" TO "service_role";

GRANT DELETE ON TABLE "public"."agent_conversation_load" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."agent_conversation_load" TO "service_role";

GRANT REFERENCES ON TABLE "public"."agent_conversation_load" TO "service_role";

GRANT TRIGGER ON TABLE "public"."agent_conversation_load" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."agent_conversation_load" TO "service_role";

ALTER TABLE "public"."ai_knowledge_faqs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."ai_knowledge_faqs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT SELECT ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT UPDATE ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT DELETE ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT REFERENCES ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT TRIGGER ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."ai_knowledge_faqs" TO "anon";

GRANT INSERT ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT SELECT ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT DELETE ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."ai_knowledge_faqs" TO "authenticated";

GRANT INSERT ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

GRANT SELECT ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

GRANT UPDATE ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

GRANT DELETE ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."ai_knowledge_faqs" TO "service_role";

ALTER TABLE "public"."ai_knowledge_objections" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."ai_knowledge_objections" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT SELECT ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT UPDATE ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT DELETE ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT TRUNCATE ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT REFERENCES ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT TRIGGER ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT MAINTAIN ON TABLE "public"."ai_knowledge_objections" TO "anon";

GRANT INSERT ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT SELECT ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT UPDATE ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT DELETE ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."ai_knowledge_objections" TO "authenticated";

GRANT INSERT ON TABLE "public"."ai_knowledge_objections" TO "service_role";

GRANT SELECT ON TABLE "public"."ai_knowledge_objections" TO "service_role";

GRANT UPDATE ON TABLE "public"."ai_knowledge_objections" TO "service_role";

GRANT DELETE ON TABLE "public"."ai_knowledge_objections" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."ai_knowledge_objections" TO "service_role";

GRANT REFERENCES ON TABLE "public"."ai_knowledge_objections" TO "service_role";

GRANT TRIGGER ON TABLE "public"."ai_knowledge_objections" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."ai_knowledge_objections" TO "service_role";

ALTER TABLE "public"."ai_messaging_config" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."ai_messaging_config" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT SELECT ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT UPDATE ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT DELETE ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT TRUNCATE ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT REFERENCES ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT TRIGGER ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT MAINTAIN ON TABLE "public"."ai_messaging_config" TO "anon";

GRANT INSERT ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT SELECT ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT UPDATE ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT DELETE ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."ai_messaging_config" TO "authenticated";

GRANT INSERT ON TABLE "public"."ai_messaging_config" TO "service_role";

GRANT SELECT ON TABLE "public"."ai_messaging_config" TO "service_role";

GRANT UPDATE ON TABLE "public"."ai_messaging_config" TO "service_role";

GRANT DELETE ON TABLE "public"."ai_messaging_config" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."ai_messaging_config" TO "service_role";

GRANT REFERENCES ON TABLE "public"."ai_messaging_config" TO "service_role";

GRANT TRIGGER ON TABLE "public"."ai_messaging_config" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."ai_messaging_config" TO "service_role";

ALTER TABLE "public"."ai_prompt_versions" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."ai_prompt_versions" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT SELECT ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT UPDATE ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT DELETE ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT TRUNCATE ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT REFERENCES ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT TRIGGER ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT MAINTAIN ON TABLE "public"."ai_prompt_versions" TO "anon";

GRANT INSERT ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT SELECT ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT UPDATE ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT DELETE ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."ai_prompt_versions" TO "authenticated";

GRANT INSERT ON TABLE "public"."ai_prompt_versions" TO "service_role";

GRANT SELECT ON TABLE "public"."ai_prompt_versions" TO "service_role";

GRANT UPDATE ON TABLE "public"."ai_prompt_versions" TO "service_role";

GRANT DELETE ON TABLE "public"."ai_prompt_versions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."ai_prompt_versions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."ai_prompt_versions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."ai_prompt_versions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."ai_prompt_versions" TO "service_role";

ALTER TABLE "public"."ai_source_profiles" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."ai_source_profiles" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT SELECT ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT UPDATE ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT DELETE ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT TRUNCATE ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT REFERENCES ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT TRIGGER ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT MAINTAIN ON TABLE "public"."ai_source_profiles" TO "anon";

GRANT INSERT ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT SELECT ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT UPDATE ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT DELETE ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."ai_source_profiles" TO "authenticated";

GRANT INSERT ON TABLE "public"."ai_source_profiles" TO "service_role";

GRANT SELECT ON TABLE "public"."ai_source_profiles" TO "service_role";

GRANT UPDATE ON TABLE "public"."ai_source_profiles" TO "service_role";

GRANT DELETE ON TABLE "public"."ai_source_profiles" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."ai_source_profiles" TO "service_role";

GRANT REFERENCES ON TABLE "public"."ai_source_profiles" TO "service_role";

GRANT TRIGGER ON TABLE "public"."ai_source_profiles" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."ai_source_profiles" TO "service_role";

ALTER TABLE "public"."api_keys" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."api_keys" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."api_keys" TO "anon";

GRANT SELECT ON TABLE "public"."api_keys" TO "anon";

GRANT UPDATE ON TABLE "public"."api_keys" TO "anon";

GRANT DELETE ON TABLE "public"."api_keys" TO "anon";

GRANT TRUNCATE ON TABLE "public"."api_keys" TO "anon";

GRANT REFERENCES ON TABLE "public"."api_keys" TO "anon";

GRANT TRIGGER ON TABLE "public"."api_keys" TO "anon";

GRANT MAINTAIN ON TABLE "public"."api_keys" TO "anon";

GRANT INSERT ON TABLE "public"."api_keys" TO "authenticated";

GRANT SELECT ON TABLE "public"."api_keys" TO "authenticated";

GRANT UPDATE ON TABLE "public"."api_keys" TO "authenticated";

GRANT DELETE ON TABLE "public"."api_keys" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."api_keys" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."api_keys" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."api_keys" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."api_keys" TO "authenticated";

GRANT INSERT ON TABLE "public"."api_keys" TO "service_role";

GRANT SELECT ON TABLE "public"."api_keys" TO "service_role";

GRANT UPDATE ON TABLE "public"."api_keys" TO "service_role";

GRANT DELETE ON TABLE "public"."api_keys" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."api_keys" TO "service_role";

GRANT REFERENCES ON TABLE "public"."api_keys" TO "service_role";

GRANT TRIGGER ON TABLE "public"."api_keys" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."api_keys" TO "service_role";

ALTER TABLE "public"."api_keys_registry" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."api_keys_registry" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT SELECT ON TABLE "public"."api_keys_registry" TO "authenticated";

GRANT DELETE ON TABLE "public"."api_keys_registry" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."api_keys_registry" TO "authenticated";

GRANT INSERT ON TABLE "public"."api_keys_registry" TO "service_role";

GRANT SELECT ON TABLE "public"."api_keys_registry" TO "service_role";

GRANT UPDATE ON TABLE "public"."api_keys_registry" TO "service_role";

GRANT DELETE ON TABLE "public"."api_keys_registry" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."api_keys_registry" TO "service_role";

GRANT REFERENCES ON TABLE "public"."api_keys_registry" TO "service_role";

GRANT TRIGGER ON TABLE "public"."api_keys_registry" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."api_keys_registry" TO "service_role";

ALTER TABLE "public"."api_rate_limits" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."api_rate_limits" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."api_rate_limits" TO "anon";

GRANT SELECT ON TABLE "public"."api_rate_limits" TO "anon";

GRANT UPDATE ON TABLE "public"."api_rate_limits" TO "anon";

GRANT DELETE ON TABLE "public"."api_rate_limits" TO "anon";

GRANT TRUNCATE ON TABLE "public"."api_rate_limits" TO "anon";

GRANT REFERENCES ON TABLE "public"."api_rate_limits" TO "anon";

GRANT TRIGGER ON TABLE "public"."api_rate_limits" TO "anon";

GRANT MAINTAIN ON TABLE "public"."api_rate_limits" TO "anon";

GRANT INSERT ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT SELECT ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT UPDATE ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT DELETE ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."api_rate_limits" TO "authenticated";

GRANT INSERT ON TABLE "public"."api_rate_limits" TO "service_role";

GRANT SELECT ON TABLE "public"."api_rate_limits" TO "service_role";

GRANT UPDATE ON TABLE "public"."api_rate_limits" TO "service_role";

GRANT DELETE ON TABLE "public"."api_rate_limits" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."api_rate_limits" TO "service_role";

GRANT REFERENCES ON TABLE "public"."api_rate_limits" TO "service_role";

GRANT TRIGGER ON TABLE "public"."api_rate_limits" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."api_rate_limits" TO "service_role";

ALTER TABLE "public"."api_request_logs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."api_request_logs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."api_request_logs" TO "anon";

GRANT SELECT ON TABLE "public"."api_request_logs" TO "anon";

GRANT UPDATE ON TABLE "public"."api_request_logs" TO "anon";

GRANT DELETE ON TABLE "public"."api_request_logs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."api_request_logs" TO "anon";

GRANT REFERENCES ON TABLE "public"."api_request_logs" TO "anon";

GRANT TRIGGER ON TABLE "public"."api_request_logs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."api_request_logs" TO "anon";

GRANT INSERT ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT SELECT ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT DELETE ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."api_request_logs" TO "authenticated";

GRANT INSERT ON TABLE "public"."api_request_logs" TO "service_role";

GRANT SELECT ON TABLE "public"."api_request_logs" TO "service_role";

GRANT UPDATE ON TABLE "public"."api_request_logs" TO "service_role";

GRANT DELETE ON TABLE "public"."api_request_logs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."api_request_logs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."api_request_logs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."api_request_logs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."api_request_logs" TO "service_role";

ALTER TABLE "public"."appointments" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."appointments" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."appointments" TO "anon";

GRANT SELECT ON TABLE "public"."appointments" TO "anon";

GRANT UPDATE ON TABLE "public"."appointments" TO "anon";

GRANT DELETE ON TABLE "public"."appointments" TO "anon";

GRANT TRUNCATE ON TABLE "public"."appointments" TO "anon";

GRANT REFERENCES ON TABLE "public"."appointments" TO "anon";

GRANT TRIGGER ON TABLE "public"."appointments" TO "anon";

GRANT MAINTAIN ON TABLE "public"."appointments" TO "anon";

GRANT INSERT ON TABLE "public"."appointments" TO "authenticated";

GRANT SELECT ON TABLE "public"."appointments" TO "authenticated";

GRANT UPDATE ON TABLE "public"."appointments" TO "authenticated";

GRANT DELETE ON TABLE "public"."appointments" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."appointments" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."appointments" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."appointments" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."appointments" TO "authenticated";

GRANT INSERT ON TABLE "public"."appointments" TO "service_role";

GRANT SELECT ON TABLE "public"."appointments" TO "service_role";

GRANT UPDATE ON TABLE "public"."appointments" TO "service_role";

GRANT DELETE ON TABLE "public"."appointments" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."appointments" TO "service_role";

GRANT REFERENCES ON TABLE "public"."appointments" TO "service_role";

GRANT TRIGGER ON TABLE "public"."appointments" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."appointments" TO "service_role";

ALTER TABLE "public"."assistente_conversas" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."assistente_conversas" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT SELECT ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT UPDATE ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT DELETE ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."assistente_conversas" TO "authenticated";

GRANT INSERT ON TABLE "public"."assistente_conversas" TO "service_role";

GRANT SELECT ON TABLE "public"."assistente_conversas" TO "service_role";

GRANT UPDATE ON TABLE "public"."assistente_conversas" TO "service_role";

GRANT DELETE ON TABLE "public"."assistente_conversas" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."assistente_conversas" TO "service_role";

GRANT REFERENCES ON TABLE "public"."assistente_conversas" TO "service_role";

GRANT TRIGGER ON TABLE "public"."assistente_conversas" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."assistente_conversas" TO "service_role";

ALTER TABLE "public"."assistente_propostas" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."assistente_propostas" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT SELECT ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT UPDATE ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT DELETE ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT REFERENCES ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT TRIGGER ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."assistente_propostas" TO "service_role";

GRANT SELECT ON TABLE "public"."assistente_propostas" TO "authenticated";

ALTER TABLE "public"."assistente_uso" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."assistente_uso" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."assistente_uso" TO "anon";

GRANT SELECT ON TABLE "public"."assistente_uso" TO "anon";

GRANT UPDATE ON TABLE "public"."assistente_uso" TO "anon";

GRANT DELETE ON TABLE "public"."assistente_uso" TO "anon";

GRANT TRUNCATE ON TABLE "public"."assistente_uso" TO "anon";

GRANT REFERENCES ON TABLE "public"."assistente_uso" TO "anon";

GRANT TRIGGER ON TABLE "public"."assistente_uso" TO "anon";

GRANT MAINTAIN ON TABLE "public"."assistente_uso" TO "anon";

GRANT INSERT ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT SELECT ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT UPDATE ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT DELETE ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."assistente_uso" TO "authenticated";

GRANT INSERT ON TABLE "public"."assistente_uso" TO "service_role";

GRANT SELECT ON TABLE "public"."assistente_uso" TO "service_role";

GRANT UPDATE ON TABLE "public"."assistente_uso" TO "service_role";

GRANT DELETE ON TABLE "public"."assistente_uso" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."assistente_uso" TO "service_role";

GRANT REFERENCES ON TABLE "public"."assistente_uso" TO "service_role";

GRANT TRIGGER ON TABLE "public"."assistente_uso" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."assistente_uso" TO "service_role";

ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."audit_logs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."audit_logs" TO "anon";

GRANT SELECT ON TABLE "public"."audit_logs" TO "anon";

GRANT UPDATE ON TABLE "public"."audit_logs" TO "anon";

GRANT DELETE ON TABLE "public"."audit_logs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."audit_logs" TO "anon";

GRANT REFERENCES ON TABLE "public"."audit_logs" TO "anon";

GRANT TRIGGER ON TABLE "public"."audit_logs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."audit_logs" TO "anon";

GRANT INSERT ON TABLE "public"."audit_logs" TO "authenticated";

GRANT SELECT ON TABLE "public"."audit_logs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."audit_logs" TO "authenticated";

GRANT DELETE ON TABLE "public"."audit_logs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."audit_logs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."audit_logs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."audit_logs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."audit_logs" TO "authenticated";

GRANT INSERT ON TABLE "public"."audit_logs" TO "service_role";

GRANT SELECT ON TABLE "public"."audit_logs" TO "service_role";

GRANT UPDATE ON TABLE "public"."audit_logs" TO "service_role";

GRANT DELETE ON TABLE "public"."audit_logs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."audit_logs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."audit_logs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."audit_logs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."audit_logs" TO "service_role";

ALTER TABLE "public"."automation_logs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."automation_logs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."automation_logs" TO "anon";

GRANT SELECT ON TABLE "public"."automation_logs" TO "anon";

GRANT UPDATE ON TABLE "public"."automation_logs" TO "anon";

GRANT DELETE ON TABLE "public"."automation_logs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."automation_logs" TO "anon";

GRANT REFERENCES ON TABLE "public"."automation_logs" TO "anon";

GRANT TRIGGER ON TABLE "public"."automation_logs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."automation_logs" TO "anon";

GRANT INSERT ON TABLE "public"."automation_logs" TO "authenticated";

GRANT SELECT ON TABLE "public"."automation_logs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."automation_logs" TO "authenticated";

GRANT DELETE ON TABLE "public"."automation_logs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."automation_logs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."automation_logs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."automation_logs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."automation_logs" TO "authenticated";

GRANT INSERT ON TABLE "public"."automation_logs" TO "service_role";

GRANT SELECT ON TABLE "public"."automation_logs" TO "service_role";

GRANT UPDATE ON TABLE "public"."automation_logs" TO "service_role";

GRANT DELETE ON TABLE "public"."automation_logs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."automation_logs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."automation_logs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."automation_logs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."automation_logs" TO "service_role";

ALTER TABLE "public"."automations" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."automations" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."automations" TO "anon";

GRANT SELECT ON TABLE "public"."automations" TO "anon";

GRANT UPDATE ON TABLE "public"."automations" TO "anon";

GRANT DELETE ON TABLE "public"."automations" TO "anon";

GRANT TRUNCATE ON TABLE "public"."automations" TO "anon";

GRANT REFERENCES ON TABLE "public"."automations" TO "anon";

GRANT TRIGGER ON TABLE "public"."automations" TO "anon";

GRANT MAINTAIN ON TABLE "public"."automations" TO "anon";

GRANT INSERT ON TABLE "public"."automations" TO "authenticated";

GRANT SELECT ON TABLE "public"."automations" TO "authenticated";

GRANT UPDATE ON TABLE "public"."automations" TO "authenticated";

GRANT DELETE ON TABLE "public"."automations" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."automations" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."automations" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."automations" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."automations" TO "authenticated";

GRANT INSERT ON TABLE "public"."automations" TO "service_role";

GRANT SELECT ON TABLE "public"."automations" TO "service_role";

GRANT UPDATE ON TABLE "public"."automations" TO "service_role";

GRANT DELETE ON TABLE "public"."automations" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."automations" TO "service_role";

GRANT REFERENCES ON TABLE "public"."automations" TO "service_role";

GRANT TRIGGER ON TABLE "public"."automations" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."automations" TO "service_role";

ALTER TABLE "public"."calendar_integrations" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."calendar_integrations" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT SELECT ON TABLE "public"."calendar_integrations" TO "anon";

GRANT TRUNCATE ON TABLE "public"."calendar_integrations" TO "anon";

GRANT REFERENCES ON TABLE "public"."calendar_integrations" TO "anon";

GRANT TRIGGER ON TABLE "public"."calendar_integrations" TO "anon";

GRANT MAINTAIN ON TABLE "public"."calendar_integrations" TO "anon";

GRANT SELECT ON TABLE "public"."calendar_integrations" TO "authenticated";

GRANT DELETE ON TABLE "public"."calendar_integrations" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."calendar_integrations" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."calendar_integrations" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."calendar_integrations" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."calendar_integrations" TO "authenticated";

GRANT INSERT ON TABLE "public"."calendar_integrations" TO "service_role";

GRANT SELECT ON TABLE "public"."calendar_integrations" TO "service_role";

GRANT UPDATE ON TABLE "public"."calendar_integrations" TO "service_role";

GRANT DELETE ON TABLE "public"."calendar_integrations" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."calendar_integrations" TO "service_role";

GRANT REFERENCES ON TABLE "public"."calendar_integrations" TO "service_role";

GRANT TRIGGER ON TABLE "public"."calendar_integrations" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."calendar_integrations" TO "service_role";

ALTER TABLE "public"."calendar_oauth_states" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."calendar_oauth_states" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT SELECT ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT UPDATE ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT DELETE ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT TRUNCATE ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT REFERENCES ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT TRIGGER ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT MAINTAIN ON TABLE "public"."calendar_oauth_states" TO "anon";

GRANT INSERT ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT SELECT ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT UPDATE ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT DELETE ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."calendar_oauth_states" TO "authenticated";

GRANT INSERT ON TABLE "public"."calendar_oauth_states" TO "service_role";

GRANT SELECT ON TABLE "public"."calendar_oauth_states" TO "service_role";

GRANT UPDATE ON TABLE "public"."calendar_oauth_states" TO "service_role";

GRANT DELETE ON TABLE "public"."calendar_oauth_states" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."calendar_oauth_states" TO "service_role";

GRANT REFERENCES ON TABLE "public"."calendar_oauth_states" TO "service_role";

GRANT TRIGGER ON TABLE "public"."calendar_oauth_states" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."calendar_oauth_states" TO "service_role";

ALTER TABLE "public"."calls" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."calls" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."calls" TO "anon";

GRANT SELECT ON TABLE "public"."calls" TO "anon";

GRANT UPDATE ON TABLE "public"."calls" TO "anon";

GRANT DELETE ON TABLE "public"."calls" TO "anon";

GRANT TRUNCATE ON TABLE "public"."calls" TO "anon";

GRANT REFERENCES ON TABLE "public"."calls" TO "anon";

GRANT TRIGGER ON TABLE "public"."calls" TO "anon";

GRANT MAINTAIN ON TABLE "public"."calls" TO "anon";

GRANT INSERT ON TABLE "public"."calls" TO "authenticated";

GRANT SELECT ON TABLE "public"."calls" TO "authenticated";

GRANT UPDATE ON TABLE "public"."calls" TO "authenticated";

GRANT DELETE ON TABLE "public"."calls" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."calls" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."calls" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."calls" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."calls" TO "authenticated";

GRANT INSERT ON TABLE "public"."calls" TO "service_role";

GRANT SELECT ON TABLE "public"."calls" TO "service_role";

GRANT UPDATE ON TABLE "public"."calls" TO "service_role";

GRANT DELETE ON TABLE "public"."calls" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."calls" TO "service_role";

GRANT REFERENCES ON TABLE "public"."calls" TO "service_role";

GRANT TRIGGER ON TABLE "public"."calls" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."calls" TO "service_role";

ALTER TABLE "public"."campaign_recipients" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."campaign_recipients" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."campaign_recipients" TO "anon";

GRANT SELECT ON TABLE "public"."campaign_recipients" TO "anon";

GRANT UPDATE ON TABLE "public"."campaign_recipients" TO "anon";

GRANT DELETE ON TABLE "public"."campaign_recipients" TO "anon";

GRANT TRUNCATE ON TABLE "public"."campaign_recipients" TO "anon";

GRANT REFERENCES ON TABLE "public"."campaign_recipients" TO "anon";

GRANT TRIGGER ON TABLE "public"."campaign_recipients" TO "anon";

GRANT MAINTAIN ON TABLE "public"."campaign_recipients" TO "anon";

GRANT INSERT ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT SELECT ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT UPDATE ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT DELETE ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."campaign_recipients" TO "authenticated";

GRANT INSERT ON TABLE "public"."campaign_recipients" TO "service_role";

GRANT SELECT ON TABLE "public"."campaign_recipients" TO "service_role";

GRANT UPDATE ON TABLE "public"."campaign_recipients" TO "service_role";

GRANT DELETE ON TABLE "public"."campaign_recipients" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."campaign_recipients" TO "service_role";

GRANT REFERENCES ON TABLE "public"."campaign_recipients" TO "service_role";

GRANT TRIGGER ON TABLE "public"."campaign_recipients" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."campaign_recipients" TO "service_role";

ALTER TABLE "public"."campaigns" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."campaigns" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."campaigns" TO "anon";

GRANT SELECT ON TABLE "public"."campaigns" TO "anon";

GRANT UPDATE ON TABLE "public"."campaigns" TO "anon";

GRANT DELETE ON TABLE "public"."campaigns" TO "anon";

GRANT TRUNCATE ON TABLE "public"."campaigns" TO "anon";

GRANT REFERENCES ON TABLE "public"."campaigns" TO "anon";

GRANT TRIGGER ON TABLE "public"."campaigns" TO "anon";

GRANT MAINTAIN ON TABLE "public"."campaigns" TO "anon";

GRANT INSERT ON TABLE "public"."campaigns" TO "authenticated";

GRANT SELECT ON TABLE "public"."campaigns" TO "authenticated";

GRANT UPDATE ON TABLE "public"."campaigns" TO "authenticated";

GRANT DELETE ON TABLE "public"."campaigns" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."campaigns" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."campaigns" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."campaigns" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."campaigns" TO "authenticated";

GRANT INSERT ON TABLE "public"."campaigns" TO "service_role";

GRANT SELECT ON TABLE "public"."campaigns" TO "service_role";

GRANT UPDATE ON TABLE "public"."campaigns" TO "service_role";

GRANT DELETE ON TABLE "public"."campaigns" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."campaigns" TO "service_role";

GRANT REFERENCES ON TABLE "public"."campaigns" TO "service_role";

GRANT TRIGGER ON TABLE "public"."campaigns" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."campaigns" TO "service_role";

ALTER TABLE "public"."capture_forms" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."capture_forms" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."capture_forms" TO "anon";

GRANT SELECT ON TABLE "public"."capture_forms" TO "anon";

GRANT UPDATE ON TABLE "public"."capture_forms" TO "anon";

GRANT DELETE ON TABLE "public"."capture_forms" TO "anon";

GRANT TRUNCATE ON TABLE "public"."capture_forms" TO "anon";

GRANT REFERENCES ON TABLE "public"."capture_forms" TO "anon";

GRANT TRIGGER ON TABLE "public"."capture_forms" TO "anon";

GRANT MAINTAIN ON TABLE "public"."capture_forms" TO "anon";

GRANT INSERT ON TABLE "public"."capture_forms" TO "authenticated";

GRANT SELECT ON TABLE "public"."capture_forms" TO "authenticated";

GRANT UPDATE ON TABLE "public"."capture_forms" TO "authenticated";

GRANT DELETE ON TABLE "public"."capture_forms" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."capture_forms" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."capture_forms" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."capture_forms" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."capture_forms" TO "authenticated";

GRANT INSERT ON TABLE "public"."capture_forms" TO "service_role";

GRANT SELECT ON TABLE "public"."capture_forms" TO "service_role";

GRANT UPDATE ON TABLE "public"."capture_forms" TO "service_role";

GRANT DELETE ON TABLE "public"."capture_forms" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."capture_forms" TO "service_role";

GRANT REFERENCES ON TABLE "public"."capture_forms" TO "service_role";

GRANT TRIGGER ON TABLE "public"."capture_forms" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."capture_forms" TO "service_role";

ALTER TABLE "public"."channel_accounts" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."channel_accounts" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."channel_accounts" TO "anon";

GRANT SELECT ON TABLE "public"."channel_accounts" TO "anon";

GRANT UPDATE ON TABLE "public"."channel_accounts" TO "anon";

GRANT DELETE ON TABLE "public"."channel_accounts" TO "anon";

GRANT TRUNCATE ON TABLE "public"."channel_accounts" TO "anon";

GRANT REFERENCES ON TABLE "public"."channel_accounts" TO "anon";

GRANT TRIGGER ON TABLE "public"."channel_accounts" TO "anon";

GRANT MAINTAIN ON TABLE "public"."channel_accounts" TO "anon";

GRANT INSERT ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT SELECT ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT UPDATE ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT DELETE ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."channel_accounts" TO "authenticated";

GRANT INSERT ON TABLE "public"."channel_accounts" TO "service_role";

GRANT SELECT ON TABLE "public"."channel_accounts" TO "service_role";

GRANT UPDATE ON TABLE "public"."channel_accounts" TO "service_role";

GRANT DELETE ON TABLE "public"."channel_accounts" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."channel_accounts" TO "service_role";

GRANT REFERENCES ON TABLE "public"."channel_accounts" TO "service_role";

GRANT TRIGGER ON TABLE "public"."channel_accounts" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."channel_accounts" TO "service_role";

ALTER TABLE "public"."channel_distribution_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."channel_distribution_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT SELECT ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT DELETE ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."channel_distribution_configs" TO "anon";

GRANT INSERT ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT SELECT ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."channel_distribution_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."channel_distribution_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."channel_distribution_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."channel_distribution_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."channel_distribution_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."channel_distribution_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."channel_distribution_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."channel_distribution_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."channel_distribution_configs" TO "service_role";

ALTER TABLE "public"."companies" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."companies" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."companies" TO "anon";

GRANT SELECT ON TABLE "public"."companies" TO "anon";

GRANT UPDATE ON TABLE "public"."companies" TO "anon";

GRANT DELETE ON TABLE "public"."companies" TO "anon";

GRANT TRUNCATE ON TABLE "public"."companies" TO "anon";

GRANT REFERENCES ON TABLE "public"."companies" TO "anon";

GRANT TRIGGER ON TABLE "public"."companies" TO "anon";

GRANT MAINTAIN ON TABLE "public"."companies" TO "anon";

GRANT INSERT ON TABLE "public"."companies" TO "authenticated";

GRANT SELECT ON TABLE "public"."companies" TO "authenticated";

GRANT UPDATE ON TABLE "public"."companies" TO "authenticated";

GRANT DELETE ON TABLE "public"."companies" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."companies" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."companies" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."companies" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."companies" TO "authenticated";

GRANT INSERT ON TABLE "public"."companies" TO "service_role";

GRANT SELECT ON TABLE "public"."companies" TO "service_role";

GRANT UPDATE ON TABLE "public"."companies" TO "service_role";

GRANT DELETE ON TABLE "public"."companies" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."companies" TO "service_role";

GRANT REFERENCES ON TABLE "public"."companies" TO "service_role";

GRANT TRIGGER ON TABLE "public"."companies" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."companies" TO "service_role";

ALTER TABLE "public"."conexao_oauth_estados" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."conexao_oauth_estados" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."conexao_oauth_estados" TO "service_role";

GRANT SELECT ON TABLE "public"."conexao_oauth_estados" TO "service_role";

GRANT UPDATE ON TABLE "public"."conexao_oauth_estados" TO "service_role";

GRANT DELETE ON TABLE "public"."conexao_oauth_estados" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."conexao_oauth_estados" TO "service_role";

GRANT REFERENCES ON TABLE "public"."conexao_oauth_estados" TO "service_role";

GRANT TRIGGER ON TABLE "public"."conexao_oauth_estados" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."conexao_oauth_estados" TO "service_role";

ALTER TABLE "public"."contact_group_members" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."contact_group_members" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."contact_group_members" TO "anon";

GRANT SELECT ON TABLE "public"."contact_group_members" TO "anon";

GRANT UPDATE ON TABLE "public"."contact_group_members" TO "anon";

GRANT DELETE ON TABLE "public"."contact_group_members" TO "anon";

GRANT TRUNCATE ON TABLE "public"."contact_group_members" TO "anon";

GRANT REFERENCES ON TABLE "public"."contact_group_members" TO "anon";

GRANT TRIGGER ON TABLE "public"."contact_group_members" TO "anon";

GRANT MAINTAIN ON TABLE "public"."contact_group_members" TO "anon";

GRANT INSERT ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT SELECT ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT UPDATE ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT DELETE ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."contact_group_members" TO "authenticated";

GRANT INSERT ON TABLE "public"."contact_group_members" TO "service_role";

GRANT SELECT ON TABLE "public"."contact_group_members" TO "service_role";

GRANT UPDATE ON TABLE "public"."contact_group_members" TO "service_role";

GRANT DELETE ON TABLE "public"."contact_group_members" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."contact_group_members" TO "service_role";

GRANT REFERENCES ON TABLE "public"."contact_group_members" TO "service_role";

GRANT TRIGGER ON TABLE "public"."contact_group_members" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."contact_group_members" TO "service_role";

ALTER TABLE "public"."contact_groups" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."contact_groups" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."contact_groups" TO "anon";

GRANT SELECT ON TABLE "public"."contact_groups" TO "anon";

GRANT UPDATE ON TABLE "public"."contact_groups" TO "anon";

GRANT DELETE ON TABLE "public"."contact_groups" TO "anon";

GRANT TRUNCATE ON TABLE "public"."contact_groups" TO "anon";

GRANT REFERENCES ON TABLE "public"."contact_groups" TO "anon";

GRANT TRIGGER ON TABLE "public"."contact_groups" TO "anon";

GRANT MAINTAIN ON TABLE "public"."contact_groups" TO "anon";

GRANT INSERT ON TABLE "public"."contact_groups" TO "authenticated";

GRANT SELECT ON TABLE "public"."contact_groups" TO "authenticated";

GRANT UPDATE ON TABLE "public"."contact_groups" TO "authenticated";

GRANT DELETE ON TABLE "public"."contact_groups" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."contact_groups" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."contact_groups" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."contact_groups" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."contact_groups" TO "authenticated";

GRANT INSERT ON TABLE "public"."contact_groups" TO "service_role";

GRANT SELECT ON TABLE "public"."contact_groups" TO "service_role";

GRANT UPDATE ON TABLE "public"."contact_groups" TO "service_role";

GRANT DELETE ON TABLE "public"."contact_groups" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."contact_groups" TO "service_role";

GRANT REFERENCES ON TABLE "public"."contact_groups" TO "service_role";

GRANT TRIGGER ON TABLE "public"."contact_groups" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."contact_groups" TO "service_role";

ALTER TABLE "public"."contact_merges" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."contact_merges" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."contact_merges" TO "anon";

GRANT SELECT ON TABLE "public"."contact_merges" TO "anon";

GRANT UPDATE ON TABLE "public"."contact_merges" TO "anon";

GRANT DELETE ON TABLE "public"."contact_merges" TO "anon";

GRANT TRUNCATE ON TABLE "public"."contact_merges" TO "anon";

GRANT REFERENCES ON TABLE "public"."contact_merges" TO "anon";

GRANT TRIGGER ON TABLE "public"."contact_merges" TO "anon";

GRANT MAINTAIN ON TABLE "public"."contact_merges" TO "anon";

GRANT INSERT ON TABLE "public"."contact_merges" TO "authenticated";

GRANT SELECT ON TABLE "public"."contact_merges" TO "authenticated";

GRANT UPDATE ON TABLE "public"."contact_merges" TO "authenticated";

GRANT DELETE ON TABLE "public"."contact_merges" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."contact_merges" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."contact_merges" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."contact_merges" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."contact_merges" TO "authenticated";

GRANT INSERT ON TABLE "public"."contact_merges" TO "service_role";

GRANT SELECT ON TABLE "public"."contact_merges" TO "service_role";

GRANT UPDATE ON TABLE "public"."contact_merges" TO "service_role";

GRANT DELETE ON TABLE "public"."contact_merges" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."contact_merges" TO "service_role";

GRANT REFERENCES ON TABLE "public"."contact_merges" TO "service_role";

GRANT TRIGGER ON TABLE "public"."contact_merges" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."contact_merges" TO "service_role";

ALTER TABLE "public"."contact_tags" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."contact_tags" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."contact_tags" TO "anon";

GRANT SELECT ON TABLE "public"."contact_tags" TO "anon";

GRANT UPDATE ON TABLE "public"."contact_tags" TO "anon";

GRANT DELETE ON TABLE "public"."contact_tags" TO "anon";

GRANT TRUNCATE ON TABLE "public"."contact_tags" TO "anon";

GRANT REFERENCES ON TABLE "public"."contact_tags" TO "anon";

GRANT TRIGGER ON TABLE "public"."contact_tags" TO "anon";

GRANT MAINTAIN ON TABLE "public"."contact_tags" TO "anon";

GRANT INSERT ON TABLE "public"."contact_tags" TO "authenticated";

GRANT SELECT ON TABLE "public"."contact_tags" TO "authenticated";

GRANT UPDATE ON TABLE "public"."contact_tags" TO "authenticated";

GRANT DELETE ON TABLE "public"."contact_tags" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."contact_tags" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."contact_tags" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."contact_tags" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."contact_tags" TO "authenticated";

GRANT INSERT ON TABLE "public"."contact_tags" TO "service_role";

GRANT SELECT ON TABLE "public"."contact_tags" TO "service_role";

GRANT UPDATE ON TABLE "public"."contact_tags" TO "service_role";

GRANT DELETE ON TABLE "public"."contact_tags" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."contact_tags" TO "service_role";

GRANT REFERENCES ON TABLE "public"."contact_tags" TO "service_role";

GRANT TRIGGER ON TABLE "public"."contact_tags" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."contact_tags" TO "service_role";

ALTER TABLE "public"."contacts" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."contacts" REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE "public"."contacts" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."contacts" TO "anon";

GRANT SELECT ON TABLE "public"."contacts" TO "anon";

GRANT UPDATE ON TABLE "public"."contacts" TO "anon";

GRANT DELETE ON TABLE "public"."contacts" TO "anon";

GRANT TRUNCATE ON TABLE "public"."contacts" TO "anon";

GRANT REFERENCES ON TABLE "public"."contacts" TO "anon";

GRANT TRIGGER ON TABLE "public"."contacts" TO "anon";

GRANT MAINTAIN ON TABLE "public"."contacts" TO "anon";

GRANT INSERT ON TABLE "public"."contacts" TO "authenticated";

GRANT SELECT ON TABLE "public"."contacts" TO "authenticated";

GRANT UPDATE ON TABLE "public"."contacts" TO "authenticated";

GRANT DELETE ON TABLE "public"."contacts" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."contacts" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."contacts" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."contacts" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."contacts" TO "authenticated";

GRANT INSERT ON TABLE "public"."contacts" TO "service_role";

GRANT SELECT ON TABLE "public"."contacts" TO "service_role";

GRANT UPDATE ON TABLE "public"."contacts" TO "service_role";

GRANT DELETE ON TABLE "public"."contacts" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."contacts" TO "service_role";

GRANT REFERENCES ON TABLE "public"."contacts" TO "service_role";

GRANT TRIGGER ON TABLE "public"."contacts" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."contacts" TO "service_role";

ALTER TABLE "public"."conversation_imports" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."conversation_imports" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."conversation_imports" TO "anon";

GRANT SELECT ON TABLE "public"."conversation_imports" TO "anon";

GRANT UPDATE ON TABLE "public"."conversation_imports" TO "anon";

GRANT DELETE ON TABLE "public"."conversation_imports" TO "anon";

GRANT TRUNCATE ON TABLE "public"."conversation_imports" TO "anon";

GRANT REFERENCES ON TABLE "public"."conversation_imports" TO "anon";

GRANT TRIGGER ON TABLE "public"."conversation_imports" TO "anon";

GRANT MAINTAIN ON TABLE "public"."conversation_imports" TO "anon";

GRANT INSERT ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT SELECT ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT UPDATE ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT DELETE ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."conversation_imports" TO "authenticated";

GRANT INSERT ON TABLE "public"."conversation_imports" TO "service_role";

GRANT SELECT ON TABLE "public"."conversation_imports" TO "service_role";

GRANT UPDATE ON TABLE "public"."conversation_imports" TO "service_role";

GRANT DELETE ON TABLE "public"."conversation_imports" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."conversation_imports" TO "service_role";

GRANT REFERENCES ON TABLE "public"."conversation_imports" TO "service_role";

GRANT TRIGGER ON TABLE "public"."conversation_imports" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."conversation_imports" TO "service_role";

ALTER TABLE "public"."conversation_messages" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."conversation_messages" REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE "public"."conversation_messages" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."conversation_messages" TO "anon";

GRANT SELECT ON TABLE "public"."conversation_messages" TO "anon";

GRANT UPDATE ON TABLE "public"."conversation_messages" TO "anon";

GRANT DELETE ON TABLE "public"."conversation_messages" TO "anon";

GRANT TRUNCATE ON TABLE "public"."conversation_messages" TO "anon";

GRANT REFERENCES ON TABLE "public"."conversation_messages" TO "anon";

GRANT TRIGGER ON TABLE "public"."conversation_messages" TO "anon";

GRANT MAINTAIN ON TABLE "public"."conversation_messages" TO "anon";

GRANT INSERT ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT SELECT ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT UPDATE ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT DELETE ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."conversation_messages" TO "authenticated";

GRANT INSERT ON TABLE "public"."conversation_messages" TO "service_role";

GRANT SELECT ON TABLE "public"."conversation_messages" TO "service_role";

GRANT UPDATE ON TABLE "public"."conversation_messages" TO "service_role";

GRANT DELETE ON TABLE "public"."conversation_messages" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."conversation_messages" TO "service_role";

GRANT REFERENCES ON TABLE "public"."conversation_messages" TO "service_role";

GRANT TRIGGER ON TABLE "public"."conversation_messages" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."conversation_messages" TO "service_role";

ALTER TABLE "public"."conversations" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."conversations" REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE "public"."conversations" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."conversations" TO "anon";

GRANT SELECT ON TABLE "public"."conversations" TO "anon";

GRANT UPDATE ON TABLE "public"."conversations" TO "anon";

GRANT DELETE ON TABLE "public"."conversations" TO "anon";

GRANT TRUNCATE ON TABLE "public"."conversations" TO "anon";

GRANT REFERENCES ON TABLE "public"."conversations" TO "anon";

GRANT TRIGGER ON TABLE "public"."conversations" TO "anon";

GRANT MAINTAIN ON TABLE "public"."conversations" TO "anon";

GRANT INSERT ON TABLE "public"."conversations" TO "authenticated";

GRANT SELECT ON TABLE "public"."conversations" TO "authenticated";

GRANT UPDATE ON TABLE "public"."conversations" TO "authenticated";

GRANT DELETE ON TABLE "public"."conversations" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."conversations" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."conversations" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."conversations" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."conversations" TO "authenticated";

GRANT INSERT ON TABLE "public"."conversations" TO "service_role";

GRANT SELECT ON TABLE "public"."conversations" TO "service_role";

GRANT UPDATE ON TABLE "public"."conversations" TO "service_role";

GRANT DELETE ON TABLE "public"."conversations" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."conversations" TO "service_role";

GRANT REFERENCES ON TABLE "public"."conversations" TO "service_role";

GRANT TRIGGER ON TABLE "public"."conversations" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."conversations" TO "service_role";

ALTER TABLE "public"."convites" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."convites" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."convites" TO "service_role";

GRANT SELECT ON TABLE "public"."convites" TO "service_role";

GRANT UPDATE ON TABLE "public"."convites" TO "service_role";

GRANT DELETE ON TABLE "public"."convites" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."convites" TO "service_role";

GRANT REFERENCES ON TABLE "public"."convites" TO "service_role";

GRANT TRIGGER ON TABLE "public"."convites" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."convites" TO "service_role";

GRANT SELECT ON TABLE "public"."convites" TO "authenticated";

ALTER TABLE "public"."crm_connections" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."crm_connections" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT SELECT ON TABLE "public"."crm_connections" TO "anon";

GRANT TRUNCATE ON TABLE "public"."crm_connections" TO "anon";

GRANT REFERENCES ON TABLE "public"."crm_connections" TO "anon";

GRANT TRIGGER ON TABLE "public"."crm_connections" TO "anon";

GRANT MAINTAIN ON TABLE "public"."crm_connections" TO "anon";

GRANT SELECT ON TABLE "public"."crm_connections" TO "authenticated";

GRANT DELETE ON TABLE "public"."crm_connections" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."crm_connections" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."crm_connections" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."crm_connections" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."crm_connections" TO "authenticated";

GRANT INSERT ON TABLE "public"."crm_connections" TO "service_role";

GRANT SELECT ON TABLE "public"."crm_connections" TO "service_role";

GRANT UPDATE ON TABLE "public"."crm_connections" TO "service_role";

GRANT DELETE ON TABLE "public"."crm_connections" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."crm_connections" TO "service_role";

GRANT REFERENCES ON TABLE "public"."crm_connections" TO "service_role";

GRANT TRIGGER ON TABLE "public"."crm_connections" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."crm_connections" TO "service_role";

ALTER TABLE "public"."crm_oauth_states" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."crm_oauth_states" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT SELECT ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT UPDATE ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT DELETE ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT TRUNCATE ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT REFERENCES ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT TRIGGER ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT MAINTAIN ON TABLE "public"."crm_oauth_states" TO "anon";

GRANT INSERT ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT SELECT ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT UPDATE ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT DELETE ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."crm_oauth_states" TO "authenticated";

GRANT INSERT ON TABLE "public"."crm_oauth_states" TO "service_role";

GRANT SELECT ON TABLE "public"."crm_oauth_states" TO "service_role";

GRANT UPDATE ON TABLE "public"."crm_oauth_states" TO "service_role";

GRANT DELETE ON TABLE "public"."crm_oauth_states" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."crm_oauth_states" TO "service_role";

GRANT REFERENCES ON TABLE "public"."crm_oauth_states" TO "service_role";

GRANT TRIGGER ON TABLE "public"."crm_oauth_states" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."crm_oauth_states" TO "service_role";

ALTER TABLE "public"."custom_field_definitions" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."custom_field_definitions" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT SELECT ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT UPDATE ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT DELETE ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT TRUNCATE ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT REFERENCES ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT TRIGGER ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT MAINTAIN ON TABLE "public"."custom_field_definitions" TO "anon";

GRANT INSERT ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT SELECT ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT UPDATE ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT DELETE ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."custom_field_definitions" TO "authenticated";

GRANT INSERT ON TABLE "public"."custom_field_definitions" TO "service_role";

GRANT SELECT ON TABLE "public"."custom_field_definitions" TO "service_role";

GRANT UPDATE ON TABLE "public"."custom_field_definitions" TO "service_role";

GRANT DELETE ON TABLE "public"."custom_field_definitions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."custom_field_definitions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."custom_field_definitions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."custom_field_definitions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."custom_field_definitions" TO "service_role";

ALTER TABLE "public"."deal_products" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."deal_products" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."deal_products" TO "anon";

GRANT SELECT ON TABLE "public"."deal_products" TO "anon";

GRANT UPDATE ON TABLE "public"."deal_products" TO "anon";

GRANT DELETE ON TABLE "public"."deal_products" TO "anon";

GRANT TRUNCATE ON TABLE "public"."deal_products" TO "anon";

GRANT REFERENCES ON TABLE "public"."deal_products" TO "anon";

GRANT TRIGGER ON TABLE "public"."deal_products" TO "anon";

GRANT MAINTAIN ON TABLE "public"."deal_products" TO "anon";

GRANT INSERT ON TABLE "public"."deal_products" TO "authenticated";

GRANT SELECT ON TABLE "public"."deal_products" TO "authenticated";

GRANT UPDATE ON TABLE "public"."deal_products" TO "authenticated";

GRANT DELETE ON TABLE "public"."deal_products" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."deal_products" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."deal_products" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."deal_products" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."deal_products" TO "authenticated";

GRANT INSERT ON TABLE "public"."deal_products" TO "service_role";

GRANT SELECT ON TABLE "public"."deal_products" TO "service_role";

GRANT UPDATE ON TABLE "public"."deal_products" TO "service_role";

GRANT DELETE ON TABLE "public"."deal_products" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."deal_products" TO "service_role";

GRANT REFERENCES ON TABLE "public"."deal_products" TO "service_role";

GRANT TRIGGER ON TABLE "public"."deal_products" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."deal_products" TO "service_role";

ALTER TABLE "public"."deal_tags" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."deal_tags" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."deal_tags" TO "anon";

GRANT SELECT ON TABLE "public"."deal_tags" TO "anon";

GRANT UPDATE ON TABLE "public"."deal_tags" TO "anon";

GRANT DELETE ON TABLE "public"."deal_tags" TO "anon";

GRANT TRUNCATE ON TABLE "public"."deal_tags" TO "anon";

GRANT REFERENCES ON TABLE "public"."deal_tags" TO "anon";

GRANT TRIGGER ON TABLE "public"."deal_tags" TO "anon";

GRANT MAINTAIN ON TABLE "public"."deal_tags" TO "anon";

GRANT INSERT ON TABLE "public"."deal_tags" TO "authenticated";

GRANT SELECT ON TABLE "public"."deal_tags" TO "authenticated";

GRANT UPDATE ON TABLE "public"."deal_tags" TO "authenticated";

GRANT DELETE ON TABLE "public"."deal_tags" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."deal_tags" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."deal_tags" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."deal_tags" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."deal_tags" TO "authenticated";

GRANT INSERT ON TABLE "public"."deal_tags" TO "service_role";

GRANT SELECT ON TABLE "public"."deal_tags" TO "service_role";

GRANT UPDATE ON TABLE "public"."deal_tags" TO "service_role";

GRANT DELETE ON TABLE "public"."deal_tags" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."deal_tags" TO "service_role";

GRANT REFERENCES ON TABLE "public"."deal_tags" TO "service_role";

GRANT TRIGGER ON TABLE "public"."deal_tags" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."deal_tags" TO "service_role";

ALTER TABLE "public"."deals" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."deals" REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE "public"."deals" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."deals" TO "anon";

GRANT SELECT ON TABLE "public"."deals" TO "anon";

GRANT UPDATE ON TABLE "public"."deals" TO "anon";

GRANT DELETE ON TABLE "public"."deals" TO "anon";

GRANT TRUNCATE ON TABLE "public"."deals" TO "anon";

GRANT REFERENCES ON TABLE "public"."deals" TO "anon";

GRANT TRIGGER ON TABLE "public"."deals" TO "anon";

GRANT MAINTAIN ON TABLE "public"."deals" TO "anon";

GRANT INSERT ON TABLE "public"."deals" TO "authenticated";

GRANT SELECT ON TABLE "public"."deals" TO "authenticated";

GRANT UPDATE ON TABLE "public"."deals" TO "authenticated";

GRANT DELETE ON TABLE "public"."deals" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."deals" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."deals" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."deals" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."deals" TO "authenticated";

GRANT INSERT ON TABLE "public"."deals" TO "service_role";

GRANT SELECT ON TABLE "public"."deals" TO "service_role";

GRANT UPDATE ON TABLE "public"."deals" TO "service_role";

GRANT DELETE ON TABLE "public"."deals" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."deals" TO "service_role";

GRANT REFERENCES ON TABLE "public"."deals" TO "service_role";

GRANT TRIGGER ON TABLE "public"."deals" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."deals" TO "service_role";

ALTER TABLE "public"."distribuicao" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."distribuicao" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

ALTER TABLE "public"."email_connections" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."email_connections" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT TRUNCATE ON TABLE "public"."email_connections" TO "anon";

GRANT REFERENCES ON TABLE "public"."email_connections" TO "anon";

GRANT TRIGGER ON TABLE "public"."email_connections" TO "anon";

GRANT MAINTAIN ON TABLE "public"."email_connections" TO "anon";

GRANT TRUNCATE ON TABLE "public"."email_connections" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."email_connections" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."email_connections" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."email_connections" TO "authenticated";

GRANT INSERT ON TABLE "public"."email_connections" TO "service_role";

GRANT SELECT ON TABLE "public"."email_connections" TO "service_role";

GRANT UPDATE ON TABLE "public"."email_connections" TO "service_role";

GRANT DELETE ON TABLE "public"."email_connections" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."email_connections" TO "service_role";

GRANT REFERENCES ON TABLE "public"."email_connections" TO "service_role";

GRANT TRIGGER ON TABLE "public"."email_connections" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."email_connections" TO "service_role";

GRANT SELECT ("id") ON TABLE "public"."email_connections" TO "authenticated";

GRANT SELECT ("org_id") ON TABLE "public"."email_connections" TO "authenticated";

GRANT SELECT ("user_id") ON TABLE "public"."email_connections" TO "authenticated";

GRANT SELECT ("provider") ON TABLE "public"."email_connections" TO "authenticated";

GRANT SELECT ("email") ON TABLE "public"."email_connections" TO "authenticated";

GRANT SELECT ("token_expiry") ON TABLE "public"."email_connections" TO "authenticated";

GRANT SELECT ("is_active") ON TABLE "public"."email_connections" TO "authenticated";

GRANT SELECT ("created_at") ON TABLE "public"."email_connections" TO "authenticated";

ALTER TABLE "public"."email_sequence_enrollments" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."email_sequence_enrollments" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT SELECT ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT UPDATE ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT DELETE ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT TRUNCATE ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT REFERENCES ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT TRIGGER ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT MAINTAIN ON TABLE "public"."email_sequence_enrollments" TO "anon";

GRANT INSERT ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT SELECT ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT UPDATE ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT DELETE ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."email_sequence_enrollments" TO "authenticated";

GRANT INSERT ON TABLE "public"."email_sequence_enrollments" TO "service_role";

GRANT SELECT ON TABLE "public"."email_sequence_enrollments" TO "service_role";

GRANT UPDATE ON TABLE "public"."email_sequence_enrollments" TO "service_role";

GRANT DELETE ON TABLE "public"."email_sequence_enrollments" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."email_sequence_enrollments" TO "service_role";

GRANT REFERENCES ON TABLE "public"."email_sequence_enrollments" TO "service_role";

GRANT TRIGGER ON TABLE "public"."email_sequence_enrollments" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."email_sequence_enrollments" TO "service_role";

ALTER TABLE "public"."email_sequence_steps" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."email_sequence_steps" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT SELECT ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT UPDATE ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT DELETE ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT TRUNCATE ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT REFERENCES ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT TRIGGER ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT MAINTAIN ON TABLE "public"."email_sequence_steps" TO "anon";

GRANT INSERT ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT SELECT ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT UPDATE ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT DELETE ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."email_sequence_steps" TO "authenticated";

GRANT INSERT ON TABLE "public"."email_sequence_steps" TO "service_role";

GRANT SELECT ON TABLE "public"."email_sequence_steps" TO "service_role";

GRANT UPDATE ON TABLE "public"."email_sequence_steps" TO "service_role";

GRANT DELETE ON TABLE "public"."email_sequence_steps" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."email_sequence_steps" TO "service_role";

GRANT REFERENCES ON TABLE "public"."email_sequence_steps" TO "service_role";

GRANT TRIGGER ON TABLE "public"."email_sequence_steps" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."email_sequence_steps" TO "service_role";

ALTER TABLE "public"."email_sequences" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."email_sequences" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."email_sequences" TO "anon";

GRANT SELECT ON TABLE "public"."email_sequences" TO "anon";

GRANT UPDATE ON TABLE "public"."email_sequences" TO "anon";

GRANT DELETE ON TABLE "public"."email_sequences" TO "anon";

GRANT TRUNCATE ON TABLE "public"."email_sequences" TO "anon";

GRANT REFERENCES ON TABLE "public"."email_sequences" TO "anon";

GRANT TRIGGER ON TABLE "public"."email_sequences" TO "anon";

GRANT MAINTAIN ON TABLE "public"."email_sequences" TO "anon";

GRANT INSERT ON TABLE "public"."email_sequences" TO "authenticated";

GRANT SELECT ON TABLE "public"."email_sequences" TO "authenticated";

GRANT UPDATE ON TABLE "public"."email_sequences" TO "authenticated";

GRANT DELETE ON TABLE "public"."email_sequences" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."email_sequences" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."email_sequences" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."email_sequences" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."email_sequences" TO "authenticated";

GRANT INSERT ON TABLE "public"."email_sequences" TO "service_role";

GRANT SELECT ON TABLE "public"."email_sequences" TO "service_role";

GRANT UPDATE ON TABLE "public"."email_sequences" TO "service_role";

GRANT DELETE ON TABLE "public"."email_sequences" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."email_sequences" TO "service_role";

GRANT REFERENCES ON TABLE "public"."email_sequences" TO "service_role";

GRANT TRIGGER ON TABLE "public"."email_sequences" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."email_sequences" TO "service_role";

ALTER TABLE "public"."email_settings" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."email_settings" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."email_settings" TO "anon";

GRANT SELECT ON TABLE "public"."email_settings" TO "anon";

GRANT UPDATE ON TABLE "public"."email_settings" TO "anon";

GRANT DELETE ON TABLE "public"."email_settings" TO "anon";

GRANT TRUNCATE ON TABLE "public"."email_settings" TO "anon";

GRANT REFERENCES ON TABLE "public"."email_settings" TO "anon";

GRANT TRIGGER ON TABLE "public"."email_settings" TO "anon";

GRANT MAINTAIN ON TABLE "public"."email_settings" TO "anon";

GRANT INSERT ON TABLE "public"."email_settings" TO "authenticated";

GRANT SELECT ON TABLE "public"."email_settings" TO "authenticated";

GRANT UPDATE ON TABLE "public"."email_settings" TO "authenticated";

GRANT DELETE ON TABLE "public"."email_settings" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."email_settings" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."email_settings" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."email_settings" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."email_settings" TO "authenticated";

GRANT INSERT ON TABLE "public"."email_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."email_settings" TO "service_role";

GRANT UPDATE ON TABLE "public"."email_settings" TO "service_role";

GRANT DELETE ON TABLE "public"."email_settings" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."email_settings" TO "service_role";

GRANT REFERENCES ON TABLE "public"."email_settings" TO "service_role";

GRANT TRIGGER ON TABLE "public"."email_settings" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."email_settings" TO "service_role";

ALTER TABLE "public"."email_templates" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."email_templates" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."email_templates" TO "anon";

GRANT SELECT ON TABLE "public"."email_templates" TO "anon";

GRANT UPDATE ON TABLE "public"."email_templates" TO "anon";

GRANT DELETE ON TABLE "public"."email_templates" TO "anon";

GRANT TRUNCATE ON TABLE "public"."email_templates" TO "anon";

GRANT REFERENCES ON TABLE "public"."email_templates" TO "anon";

GRANT TRIGGER ON TABLE "public"."email_templates" TO "anon";

GRANT MAINTAIN ON TABLE "public"."email_templates" TO "anon";

GRANT INSERT ON TABLE "public"."email_templates" TO "authenticated";

GRANT SELECT ON TABLE "public"."email_templates" TO "authenticated";

GRANT UPDATE ON TABLE "public"."email_templates" TO "authenticated";

GRANT DELETE ON TABLE "public"."email_templates" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."email_templates" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."email_templates" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."email_templates" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."email_templates" TO "authenticated";

GRANT INSERT ON TABLE "public"."email_templates" TO "service_role";

GRANT SELECT ON TABLE "public"."email_templates" TO "service_role";

GRANT UPDATE ON TABLE "public"."email_templates" TO "service_role";

GRANT DELETE ON TABLE "public"."email_templates" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."email_templates" TO "service_role";

GRANT REFERENCES ON TABLE "public"."email_templates" TO "service_role";

GRANT TRIGGER ON TABLE "public"."email_templates" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."email_templates" TO "service_role";

ALTER TABLE "public"."emails" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."emails" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."emails" TO "anon";

GRANT SELECT ON TABLE "public"."emails" TO "anon";

GRANT UPDATE ON TABLE "public"."emails" TO "anon";

GRANT DELETE ON TABLE "public"."emails" TO "anon";

GRANT TRUNCATE ON TABLE "public"."emails" TO "anon";

GRANT REFERENCES ON TABLE "public"."emails" TO "anon";

GRANT TRIGGER ON TABLE "public"."emails" TO "anon";

GRANT MAINTAIN ON TABLE "public"."emails" TO "anon";

GRANT INSERT ON TABLE "public"."emails" TO "authenticated";

GRANT SELECT ON TABLE "public"."emails" TO "authenticated";

GRANT UPDATE ON TABLE "public"."emails" TO "authenticated";

GRANT DELETE ON TABLE "public"."emails" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."emails" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."emails" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."emails" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."emails" TO "authenticated";

GRANT INSERT ON TABLE "public"."emails" TO "service_role";

GRANT SELECT ON TABLE "public"."emails" TO "service_role";

GRANT UPDATE ON TABLE "public"."emails" TO "service_role";

GRANT DELETE ON TABLE "public"."emails" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."emails" TO "service_role";

GRANT REFERENCES ON TABLE "public"."emails" TO "service_role";

GRANT TRIGGER ON TABLE "public"."emails" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."emails" TO "service_role";

ALTER TABLE "public"."envios_do_crm" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."envios_do_crm" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."envios_do_crm" TO "service_role";

GRANT SELECT ON TABLE "public"."envios_do_crm" TO "service_role";

GRANT UPDATE ON TABLE "public"."envios_do_crm" TO "service_role";

GRANT DELETE ON TABLE "public"."envios_do_crm" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."envios_do_crm" TO "service_role";

GRANT REFERENCES ON TABLE "public"."envios_do_crm" TO "service_role";

GRANT TRIGGER ON TABLE "public"."envios_do_crm" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."envios_do_crm" TO "service_role";

ALTER TABLE "public"."erp_integration_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."erp_integration_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."erp_integration_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."erp_integration_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."erp_integration_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."erp_integration_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."erp_integration_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."erp_integration_configs" TO "anon";

GRANT INSERT ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."erp_integration_configs" TO "service_role";

GRANT SELECT ("id") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("org_id") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("outbound_url") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("outbound_auth_type") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("outbound_events") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("outbound_field_mappings") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("inbound_token") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("inbound_event_handlers") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("is_active") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("last_outbound_at") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("last_inbound_at") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("created_at") ON TABLE "public"."erp_integration_configs" TO "authenticated";

GRANT SELECT ("updated_at") ON TABLE "public"."erp_integration_configs" TO "authenticated";

ALTER TABLE "public"."erp_webhook_logs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."erp_webhook_logs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT SELECT ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT UPDATE ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT DELETE ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT REFERENCES ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT TRIGGER ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."erp_webhook_logs" TO "anon";

GRANT INSERT ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT SELECT ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT DELETE ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."erp_webhook_logs" TO "authenticated";

GRANT INSERT ON TABLE "public"."erp_webhook_logs" TO "service_role";

GRANT SELECT ON TABLE "public"."erp_webhook_logs" TO "service_role";

GRANT UPDATE ON TABLE "public"."erp_webhook_logs" TO "service_role";

GRANT DELETE ON TABLE "public"."erp_webhook_logs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."erp_webhook_logs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."erp_webhook_logs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."erp_webhook_logs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."erp_webhook_logs" TO "service_role";

ALTER TABLE "public"."evolution_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."evolution_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."evolution_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."evolution_configs" TO "anon";

GRANT DELETE ON TABLE "public"."evolution_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."evolution_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."evolution_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."evolution_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."evolution_configs" TO "anon";

GRANT INSERT ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."evolution_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."evolution_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."evolution_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."evolution_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."evolution_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."evolution_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."evolution_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."evolution_configs" TO "service_role";

GRANT SELECT ("id") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("org_id") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("instance_name") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("display_name") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("server_url") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("status") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("phone_number") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("qr_code") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("is_active") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("connected_at") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("created_at") ON TABLE "public"."evolution_configs" TO "authenticated";

GRANT SELECT ("updated_at") ON TABLE "public"."evolution_configs" TO "authenticated";

ALTER TABLE "public"."ferramentas_da_empresa" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."ferramentas_da_empresa" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT SELECT ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT UPDATE ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT DELETE ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT REFERENCES ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT TRIGGER ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."ferramentas_da_empresa" TO "service_role";

GRANT INSERT ON TABLE "public"."ferramentas_da_empresa" TO "authenticated";

GRANT SELECT ON TABLE "public"."ferramentas_da_empresa" TO "authenticated";

GRANT UPDATE ON TABLE "public"."ferramentas_da_empresa" TO "authenticated";

GRANT DELETE ON TABLE "public"."ferramentas_da_empresa" TO "authenticated";

ALTER TABLE "public"."followup_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."followup_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."followup_configs" TO "anon";

GRANT SELECT ON TABLE "public"."followup_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."followup_configs" TO "anon";

GRANT DELETE ON TABLE "public"."followup_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."followup_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."followup_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."followup_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."followup_configs" TO "anon";

GRANT INSERT ON TABLE "public"."followup_configs" TO "authenticated";

GRANT SELECT ON TABLE "public"."followup_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."followup_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."followup_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."followup_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."followup_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."followup_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."followup_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."followup_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."followup_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."followup_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."followup_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."followup_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."followup_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."followup_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."followup_configs" TO "service_role";

ALTER TABLE "public"."followup_executions" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."followup_executions" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."followup_executions" TO "anon";

GRANT SELECT ON TABLE "public"."followup_executions" TO "anon";

GRANT UPDATE ON TABLE "public"."followup_executions" TO "anon";

GRANT DELETE ON TABLE "public"."followup_executions" TO "anon";

GRANT TRUNCATE ON TABLE "public"."followup_executions" TO "anon";

GRANT REFERENCES ON TABLE "public"."followup_executions" TO "anon";

GRANT TRIGGER ON TABLE "public"."followup_executions" TO "anon";

GRANT MAINTAIN ON TABLE "public"."followup_executions" TO "anon";

GRANT INSERT ON TABLE "public"."followup_executions" TO "authenticated";

GRANT SELECT ON TABLE "public"."followup_executions" TO "authenticated";

GRANT UPDATE ON TABLE "public"."followup_executions" TO "authenticated";

GRANT DELETE ON TABLE "public"."followup_executions" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."followup_executions" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."followup_executions" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."followup_executions" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."followup_executions" TO "authenticated";

GRANT INSERT ON TABLE "public"."followup_executions" TO "service_role";

GRANT SELECT ON TABLE "public"."followup_executions" TO "service_role";

GRANT UPDATE ON TABLE "public"."followup_executions" TO "service_role";

GRANT DELETE ON TABLE "public"."followup_executions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."followup_executions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."followup_executions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."followup_executions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."followup_executions" TO "service_role";

ALTER TABLE "public"."followup_steps" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."followup_steps" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."followup_steps" TO "anon";

GRANT SELECT ON TABLE "public"."followup_steps" TO "anon";

GRANT UPDATE ON TABLE "public"."followup_steps" TO "anon";

GRANT DELETE ON TABLE "public"."followup_steps" TO "anon";

GRANT TRUNCATE ON TABLE "public"."followup_steps" TO "anon";

GRANT REFERENCES ON TABLE "public"."followup_steps" TO "anon";

GRANT TRIGGER ON TABLE "public"."followup_steps" TO "anon";

GRANT MAINTAIN ON TABLE "public"."followup_steps" TO "anon";

GRANT INSERT ON TABLE "public"."followup_steps" TO "authenticated";

GRANT SELECT ON TABLE "public"."followup_steps" TO "authenticated";

GRANT UPDATE ON TABLE "public"."followup_steps" TO "authenticated";

GRANT DELETE ON TABLE "public"."followup_steps" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."followup_steps" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."followup_steps" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."followup_steps" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."followup_steps" TO "authenticated";

GRANT INSERT ON TABLE "public"."followup_steps" TO "service_role";

GRANT SELECT ON TABLE "public"."followup_steps" TO "service_role";

GRANT UPDATE ON TABLE "public"."followup_steps" TO "service_role";

GRANT DELETE ON TABLE "public"."followup_steps" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."followup_steps" TO "service_role";

GRANT REFERENCES ON TABLE "public"."followup_steps" TO "service_role";

GRANT TRIGGER ON TABLE "public"."followup_steps" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."followup_steps" TO "service_role";

ALTER TABLE "public"."google_oauth_tokens" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."google_oauth_tokens" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."google_oauth_tokens" TO "service_role";

GRANT SELECT ON TABLE "public"."google_oauth_tokens" TO "service_role";

GRANT UPDATE ON TABLE "public"."google_oauth_tokens" TO "service_role";

GRANT DELETE ON TABLE "public"."google_oauth_tokens" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."google_oauth_tokens" TO "service_role";

GRANT REFERENCES ON TABLE "public"."google_oauth_tokens" TO "service_role";

GRANT TRIGGER ON TABLE "public"."google_oauth_tokens" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."google_oauth_tokens" TO "service_role";

ALTER TABLE "public"."import_rows" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."import_rows" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."import_rows" TO "anon";

GRANT SELECT ON TABLE "public"."import_rows" TO "anon";

GRANT UPDATE ON TABLE "public"."import_rows" TO "anon";

GRANT DELETE ON TABLE "public"."import_rows" TO "anon";

GRANT TRUNCATE ON TABLE "public"."import_rows" TO "anon";

GRANT REFERENCES ON TABLE "public"."import_rows" TO "anon";

GRANT TRIGGER ON TABLE "public"."import_rows" TO "anon";

GRANT MAINTAIN ON TABLE "public"."import_rows" TO "anon";

GRANT INSERT ON TABLE "public"."import_rows" TO "authenticated";

GRANT SELECT ON TABLE "public"."import_rows" TO "authenticated";

GRANT UPDATE ON TABLE "public"."import_rows" TO "authenticated";

GRANT DELETE ON TABLE "public"."import_rows" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."import_rows" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."import_rows" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."import_rows" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."import_rows" TO "authenticated";

GRANT INSERT ON TABLE "public"."import_rows" TO "service_role";

GRANT SELECT ON TABLE "public"."import_rows" TO "service_role";

GRANT UPDATE ON TABLE "public"."import_rows" TO "service_role";

GRANT DELETE ON TABLE "public"."import_rows" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."import_rows" TO "service_role";

GRANT REFERENCES ON TABLE "public"."import_rows" TO "service_role";

GRANT TRIGGER ON TABLE "public"."import_rows" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."import_rows" TO "service_role";

ALTER TABLE "public"."imports" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."imports" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."imports" TO "anon";

GRANT SELECT ON TABLE "public"."imports" TO "anon";

GRANT UPDATE ON TABLE "public"."imports" TO "anon";

GRANT DELETE ON TABLE "public"."imports" TO "anon";

GRANT TRUNCATE ON TABLE "public"."imports" TO "anon";

GRANT REFERENCES ON TABLE "public"."imports" TO "anon";

GRANT TRIGGER ON TABLE "public"."imports" TO "anon";

GRANT MAINTAIN ON TABLE "public"."imports" TO "anon";

GRANT INSERT ON TABLE "public"."imports" TO "authenticated";

GRANT SELECT ON TABLE "public"."imports" TO "authenticated";

GRANT UPDATE ON TABLE "public"."imports" TO "authenticated";

GRANT DELETE ON TABLE "public"."imports" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."imports" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."imports" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."imports" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."imports" TO "authenticated";

GRANT INSERT ON TABLE "public"."imports" TO "service_role";

GRANT SELECT ON TABLE "public"."imports" TO "service_role";

GRANT UPDATE ON TABLE "public"."imports" TO "service_role";

GRANT DELETE ON TABLE "public"."imports" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."imports" TO "service_role";

GRANT REFERENCES ON TABLE "public"."imports" TO "service_role";

GRANT TRIGGER ON TABLE "public"."imports" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."imports" TO "service_role";

ALTER TABLE "public"."integration_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."integration_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."integration_configs" TO "anon";

GRANT SELECT ON TABLE "public"."integration_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."integration_configs" TO "anon";

GRANT DELETE ON TABLE "public"."integration_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."integration_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."integration_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."integration_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."integration_configs" TO "anon";

GRANT INSERT ON TABLE "public"."integration_configs" TO "authenticated";

GRANT SELECT ON TABLE "public"."integration_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."integration_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."integration_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."integration_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."integration_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."integration_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."integration_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."integration_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."integration_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."integration_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."integration_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."integration_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."integration_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."integration_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."integration_configs" TO "service_role";

ALTER TABLE "public"."integration_sandbox_captures" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."integration_sandbox_captures" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT SELECT ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT UPDATE ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT DELETE ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT TRUNCATE ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT REFERENCES ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT TRIGGER ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT MAINTAIN ON TABLE "public"."integration_sandbox_captures" TO "anon";

GRANT INSERT ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT SELECT ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT UPDATE ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT DELETE ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."integration_sandbox_captures" TO "authenticated";

GRANT INSERT ON TABLE "public"."integration_sandbox_captures" TO "service_role";

GRANT SELECT ON TABLE "public"."integration_sandbox_captures" TO "service_role";

GRANT UPDATE ON TABLE "public"."integration_sandbox_captures" TO "service_role";

GRANT DELETE ON TABLE "public"."integration_sandbox_captures" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."integration_sandbox_captures" TO "service_role";

GRANT REFERENCES ON TABLE "public"."integration_sandbox_captures" TO "service_role";

GRANT TRIGGER ON TABLE "public"."integration_sandbox_captures" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."integration_sandbox_captures" TO "service_role";

ALTER TABLE "public"."integration_sandbox_sessions" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."integration_sandbox_sessions" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT SELECT ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT UPDATE ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT DELETE ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT TRUNCATE ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT REFERENCES ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT TRIGGER ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT MAINTAIN ON TABLE "public"."integration_sandbox_sessions" TO "anon";

GRANT INSERT ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT SELECT ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT UPDATE ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT DELETE ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."integration_sandbox_sessions" TO "authenticated";

GRANT INSERT ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

GRANT SELECT ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

GRANT UPDATE ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

GRANT DELETE ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."integration_sandbox_sessions" TO "service_role";

ALTER TABLE "public"."knowledge_chunks" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."knowledge_chunks" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT SELECT ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT UPDATE ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT DELETE ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT TRUNCATE ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT REFERENCES ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT TRIGGER ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT MAINTAIN ON TABLE "public"."knowledge_chunks" TO "anon";

GRANT INSERT ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT SELECT ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT UPDATE ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT DELETE ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."knowledge_chunks" TO "authenticated";

GRANT INSERT ON TABLE "public"."knowledge_chunks" TO "service_role";

GRANT SELECT ON TABLE "public"."knowledge_chunks" TO "service_role";

GRANT UPDATE ON TABLE "public"."knowledge_chunks" TO "service_role";

GRANT DELETE ON TABLE "public"."knowledge_chunks" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."knowledge_chunks" TO "service_role";

GRANT REFERENCES ON TABLE "public"."knowledge_chunks" TO "service_role";

GRANT TRIGGER ON TABLE "public"."knowledge_chunks" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."knowledge_chunks" TO "service_role";

ALTER TABLE "public"."knowledge_documents" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."knowledge_documents" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."knowledge_documents" TO "anon";

GRANT SELECT ON TABLE "public"."knowledge_documents" TO "anon";

GRANT UPDATE ON TABLE "public"."knowledge_documents" TO "anon";

GRANT DELETE ON TABLE "public"."knowledge_documents" TO "anon";

GRANT TRUNCATE ON TABLE "public"."knowledge_documents" TO "anon";

GRANT REFERENCES ON TABLE "public"."knowledge_documents" TO "anon";

GRANT TRIGGER ON TABLE "public"."knowledge_documents" TO "anon";

GRANT MAINTAIN ON TABLE "public"."knowledge_documents" TO "anon";

GRANT INSERT ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT SELECT ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT UPDATE ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT DELETE ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."knowledge_documents" TO "authenticated";

GRANT INSERT ON TABLE "public"."knowledge_documents" TO "service_role";

GRANT SELECT ON TABLE "public"."knowledge_documents" TO "service_role";

GRANT UPDATE ON TABLE "public"."knowledge_documents" TO "service_role";

GRANT DELETE ON TABLE "public"."knowledge_documents" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."knowledge_documents" TO "service_role";

GRANT REFERENCES ON TABLE "public"."knowledge_documents" TO "service_role";

GRANT TRIGGER ON TABLE "public"."knowledge_documents" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."knowledge_documents" TO "service_role";

ALTER TABLE "public"."knowledge_facts" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."knowledge_facts" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."knowledge_facts" TO "anon";

GRANT SELECT ON TABLE "public"."knowledge_facts" TO "anon";

GRANT UPDATE ON TABLE "public"."knowledge_facts" TO "anon";

GRANT DELETE ON TABLE "public"."knowledge_facts" TO "anon";

GRANT TRUNCATE ON TABLE "public"."knowledge_facts" TO "anon";

GRANT REFERENCES ON TABLE "public"."knowledge_facts" TO "anon";

GRANT TRIGGER ON TABLE "public"."knowledge_facts" TO "anon";

GRANT MAINTAIN ON TABLE "public"."knowledge_facts" TO "anon";

GRANT INSERT ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT SELECT ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT UPDATE ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT DELETE ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."knowledge_facts" TO "authenticated";

GRANT INSERT ON TABLE "public"."knowledge_facts" TO "service_role";

GRANT SELECT ON TABLE "public"."knowledge_facts" TO "service_role";

GRANT UPDATE ON TABLE "public"."knowledge_facts" TO "service_role";

GRANT DELETE ON TABLE "public"."knowledge_facts" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."knowledge_facts" TO "service_role";

GRANT REFERENCES ON TABLE "public"."knowledge_facts" TO "service_role";

GRANT TRIGGER ON TABLE "public"."knowledge_facts" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."knowledge_facts" TO "service_role";

ALTER TABLE "public"."lead_score_history" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."lead_score_history" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."lead_score_history" TO "anon";

GRANT SELECT ON TABLE "public"."lead_score_history" TO "anon";

GRANT UPDATE ON TABLE "public"."lead_score_history" TO "anon";

GRANT DELETE ON TABLE "public"."lead_score_history" TO "anon";

GRANT TRUNCATE ON TABLE "public"."lead_score_history" TO "anon";

GRANT REFERENCES ON TABLE "public"."lead_score_history" TO "anon";

GRANT TRIGGER ON TABLE "public"."lead_score_history" TO "anon";

GRANT MAINTAIN ON TABLE "public"."lead_score_history" TO "anon";

GRANT INSERT ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT SELECT ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT UPDATE ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT DELETE ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."lead_score_history" TO "authenticated";

GRANT INSERT ON TABLE "public"."lead_score_history" TO "service_role";

GRANT SELECT ON TABLE "public"."lead_score_history" TO "service_role";

GRANT UPDATE ON TABLE "public"."lead_score_history" TO "service_role";

GRANT DELETE ON TABLE "public"."lead_score_history" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."lead_score_history" TO "service_role";

GRANT REFERENCES ON TABLE "public"."lead_score_history" TO "service_role";

GRANT TRIGGER ON TABLE "public"."lead_score_history" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."lead_score_history" TO "service_role";

ALTER TABLE "public"."lead_scoring_rules" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."lead_scoring_rules" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT SELECT ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT UPDATE ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT DELETE ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT TRUNCATE ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT REFERENCES ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT TRIGGER ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT MAINTAIN ON TABLE "public"."lead_scoring_rules" TO "anon";

GRANT INSERT ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT SELECT ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT UPDATE ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT DELETE ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."lead_scoring_rules" TO "authenticated";

GRANT INSERT ON TABLE "public"."lead_scoring_rules" TO "service_role";

GRANT SELECT ON TABLE "public"."lead_scoring_rules" TO "service_role";

GRANT UPDATE ON TABLE "public"."lead_scoring_rules" TO "service_role";

GRANT DELETE ON TABLE "public"."lead_scoring_rules" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."lead_scoring_rules" TO "service_role";

GRANT REFERENCES ON TABLE "public"."lead_scoring_rules" TO "service_role";

GRANT TRIGGER ON TABLE "public"."lead_scoring_rules" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."lead_scoring_rules" TO "service_role";

ALTER TABLE "public"."library_templates" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."library_templates" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."library_templates" TO "anon";

GRANT SELECT ON TABLE "public"."library_templates" TO "anon";

GRANT UPDATE ON TABLE "public"."library_templates" TO "anon";

GRANT DELETE ON TABLE "public"."library_templates" TO "anon";

GRANT TRUNCATE ON TABLE "public"."library_templates" TO "anon";

GRANT REFERENCES ON TABLE "public"."library_templates" TO "anon";

GRANT TRIGGER ON TABLE "public"."library_templates" TO "anon";

GRANT MAINTAIN ON TABLE "public"."library_templates" TO "anon";

GRANT INSERT ON TABLE "public"."library_templates" TO "authenticated";

GRANT SELECT ON TABLE "public"."library_templates" TO "authenticated";

GRANT UPDATE ON TABLE "public"."library_templates" TO "authenticated";

GRANT DELETE ON TABLE "public"."library_templates" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."library_templates" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."library_templates" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."library_templates" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."library_templates" TO "authenticated";

GRANT INSERT ON TABLE "public"."library_templates" TO "service_role";

GRANT SELECT ON TABLE "public"."library_templates" TO "service_role";

GRANT UPDATE ON TABLE "public"."library_templates" TO "service_role";

GRANT DELETE ON TABLE "public"."library_templates" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."library_templates" TO "service_role";

GRANT REFERENCES ON TABLE "public"."library_templates" TO "service_role";

GRANT TRIGGER ON TABLE "public"."library_templates" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."library_templates" TO "service_role";

ALTER TABLE "public"."loss_reasons" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."loss_reasons" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."loss_reasons" TO "anon";

GRANT SELECT ON TABLE "public"."loss_reasons" TO "anon";

GRANT UPDATE ON TABLE "public"."loss_reasons" TO "anon";

GRANT DELETE ON TABLE "public"."loss_reasons" TO "anon";

GRANT TRUNCATE ON TABLE "public"."loss_reasons" TO "anon";

GRANT REFERENCES ON TABLE "public"."loss_reasons" TO "anon";

GRANT TRIGGER ON TABLE "public"."loss_reasons" TO "anon";

GRANT MAINTAIN ON TABLE "public"."loss_reasons" TO "anon";

GRANT INSERT ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT SELECT ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT UPDATE ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT DELETE ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."loss_reasons" TO "authenticated";

GRANT INSERT ON TABLE "public"."loss_reasons" TO "service_role";

GRANT SELECT ON TABLE "public"."loss_reasons" TO "service_role";

GRANT UPDATE ON TABLE "public"."loss_reasons" TO "service_role";

GRANT DELETE ON TABLE "public"."loss_reasons" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."loss_reasons" TO "service_role";

GRANT REFERENCES ON TABLE "public"."loss_reasons" TO "service_role";

GRANT TRIGGER ON TABLE "public"."loss_reasons" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."loss_reasons" TO "service_role";

ALTER TABLE "public"."messaging_config" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."messaging_config" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."messaging_config" TO "anon";

GRANT SELECT ON TABLE "public"."messaging_config" TO "anon";

GRANT UPDATE ON TABLE "public"."messaging_config" TO "anon";

GRANT DELETE ON TABLE "public"."messaging_config" TO "anon";

GRANT TRUNCATE ON TABLE "public"."messaging_config" TO "anon";

GRANT REFERENCES ON TABLE "public"."messaging_config" TO "anon";

GRANT TRIGGER ON TABLE "public"."messaging_config" TO "anon";

GRANT MAINTAIN ON TABLE "public"."messaging_config" TO "anon";

GRANT INSERT ON TABLE "public"."messaging_config" TO "authenticated";

GRANT SELECT ON TABLE "public"."messaging_config" TO "authenticated";

GRANT UPDATE ON TABLE "public"."messaging_config" TO "authenticated";

GRANT DELETE ON TABLE "public"."messaging_config" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."messaging_config" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."messaging_config" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."messaging_config" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."messaging_config" TO "authenticated";

GRANT INSERT ON TABLE "public"."messaging_config" TO "service_role";

GRANT SELECT ON TABLE "public"."messaging_config" TO "service_role";

GRANT UPDATE ON TABLE "public"."messaging_config" TO "service_role";

GRANT DELETE ON TABLE "public"."messaging_config" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."messaging_config" TO "service_role";

GRANT REFERENCES ON TABLE "public"."messaging_config" TO "service_role";

GRANT TRIGGER ON TABLE "public"."messaging_config" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."messaging_config" TO "service_role";

ALTER TABLE "public"."meta_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."meta_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."meta_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."meta_configs" TO "anon";

GRANT DELETE ON TABLE "public"."meta_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."meta_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."meta_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."meta_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."meta_configs" TO "anon";

GRANT INSERT ON TABLE "public"."meta_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."meta_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."meta_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."meta_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."meta_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."meta_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."meta_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."meta_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."meta_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."meta_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."meta_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."meta_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."meta_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."meta_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."meta_configs" TO "service_role";

GRANT SELECT ("id") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("org_id") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("display_name") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("phone_number_id") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("business_account_id") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("phone_number") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("status") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("is_active") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("settings") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("webhook_verified") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("created_at") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("updated_at") ON TABLE "public"."meta_configs" TO "authenticated";

GRANT SELECT ("webhook_verify_token") ON TABLE "public"."meta_configs" TO "authenticated";

ALTER TABLE "public"."notification_deliveries" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."notification_deliveries" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."notification_deliveries" TO "anon";

GRANT SELECT ON TABLE "public"."notification_deliveries" TO "anon";

GRANT UPDATE ON TABLE "public"."notification_deliveries" TO "anon";

GRANT DELETE ON TABLE "public"."notification_deliveries" TO "anon";

GRANT TRUNCATE ON TABLE "public"."notification_deliveries" TO "anon";

GRANT REFERENCES ON TABLE "public"."notification_deliveries" TO "anon";

GRANT TRIGGER ON TABLE "public"."notification_deliveries" TO "anon";

GRANT MAINTAIN ON TABLE "public"."notification_deliveries" TO "anon";

GRANT INSERT ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT SELECT ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT UPDATE ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT DELETE ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."notification_deliveries" TO "authenticated";

GRANT INSERT ON TABLE "public"."notification_deliveries" TO "service_role";

GRANT SELECT ON TABLE "public"."notification_deliveries" TO "service_role";

GRANT UPDATE ON TABLE "public"."notification_deliveries" TO "service_role";

GRANT DELETE ON TABLE "public"."notification_deliveries" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."notification_deliveries" TO "service_role";

GRANT REFERENCES ON TABLE "public"."notification_deliveries" TO "service_role";

GRANT TRIGGER ON TABLE "public"."notification_deliveries" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."notification_deliveries" TO "service_role";

ALTER TABLE "public"."notification_preferences" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."notification_preferences" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."notification_preferences" TO "anon";

GRANT SELECT ON TABLE "public"."notification_preferences" TO "anon";

GRANT UPDATE ON TABLE "public"."notification_preferences" TO "anon";

GRANT DELETE ON TABLE "public"."notification_preferences" TO "anon";

GRANT TRUNCATE ON TABLE "public"."notification_preferences" TO "anon";

GRANT REFERENCES ON TABLE "public"."notification_preferences" TO "anon";

GRANT TRIGGER ON TABLE "public"."notification_preferences" TO "anon";

GRANT MAINTAIN ON TABLE "public"."notification_preferences" TO "anon";

GRANT INSERT ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT SELECT ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT UPDATE ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT DELETE ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."notification_preferences" TO "authenticated";

GRANT INSERT ON TABLE "public"."notification_preferences" TO "service_role";

GRANT SELECT ON TABLE "public"."notification_preferences" TO "service_role";

GRANT UPDATE ON TABLE "public"."notification_preferences" TO "service_role";

GRANT DELETE ON TABLE "public"."notification_preferences" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."notification_preferences" TO "service_role";

GRANT REFERENCES ON TABLE "public"."notification_preferences" TO "service_role";

GRANT TRIGGER ON TABLE "public"."notification_preferences" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."notification_preferences" TO "service_role";

ALTER TABLE "public"."notification_templates" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."notification_templates" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."notification_templates" TO "anon";

GRANT SELECT ON TABLE "public"."notification_templates" TO "anon";

GRANT UPDATE ON TABLE "public"."notification_templates" TO "anon";

GRANT DELETE ON TABLE "public"."notification_templates" TO "anon";

GRANT TRUNCATE ON TABLE "public"."notification_templates" TO "anon";

GRANT REFERENCES ON TABLE "public"."notification_templates" TO "anon";

GRANT TRIGGER ON TABLE "public"."notification_templates" TO "anon";

GRANT MAINTAIN ON TABLE "public"."notification_templates" TO "anon";

GRANT INSERT ON TABLE "public"."notification_templates" TO "authenticated";

GRANT SELECT ON TABLE "public"."notification_templates" TO "authenticated";

GRANT UPDATE ON TABLE "public"."notification_templates" TO "authenticated";

GRANT DELETE ON TABLE "public"."notification_templates" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."notification_templates" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."notification_templates" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."notification_templates" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."notification_templates" TO "authenticated";

GRANT INSERT ON TABLE "public"."notification_templates" TO "service_role";

GRANT SELECT ON TABLE "public"."notification_templates" TO "service_role";

GRANT UPDATE ON TABLE "public"."notification_templates" TO "service_role";

GRANT DELETE ON TABLE "public"."notification_templates" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."notification_templates" TO "service_role";

GRANT REFERENCES ON TABLE "public"."notification_templates" TO "service_role";

GRANT TRIGGER ON TABLE "public"."notification_templates" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."notification_templates" TO "service_role";

ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "public"."notifications" REPLICA IDENTITY FULL;

REVOKE ALL ON TABLE "public"."notifications" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."notifications" TO "anon";

GRANT SELECT ON TABLE "public"."notifications" TO "anon";

GRANT UPDATE ON TABLE "public"."notifications" TO "anon";

GRANT DELETE ON TABLE "public"."notifications" TO "anon";

GRANT TRUNCATE ON TABLE "public"."notifications" TO "anon";

GRANT REFERENCES ON TABLE "public"."notifications" TO "anon";

GRANT TRIGGER ON TABLE "public"."notifications" TO "anon";

GRANT MAINTAIN ON TABLE "public"."notifications" TO "anon";

GRANT INSERT ON TABLE "public"."notifications" TO "authenticated";

GRANT SELECT ON TABLE "public"."notifications" TO "authenticated";

GRANT UPDATE ON TABLE "public"."notifications" TO "authenticated";

GRANT DELETE ON TABLE "public"."notifications" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."notifications" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."notifications" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."notifications" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."notifications" TO "authenticated";

GRANT INSERT ON TABLE "public"."notifications" TO "service_role";

GRANT SELECT ON TABLE "public"."notifications" TO "service_role";

GRANT UPDATE ON TABLE "public"."notifications" TO "service_role";

GRANT DELETE ON TABLE "public"."notifications" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."notifications" TO "service_role";

GRANT REFERENCES ON TABLE "public"."notifications" TO "service_role";

GRANT TRIGGER ON TABLE "public"."notifications" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."notifications" TO "service_role";

ALTER TABLE "public"."nps_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."nps_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."nps_configs" TO "anon";

GRANT SELECT ON TABLE "public"."nps_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."nps_configs" TO "anon";

GRANT DELETE ON TABLE "public"."nps_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."nps_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."nps_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."nps_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."nps_configs" TO "anon";

GRANT INSERT ON TABLE "public"."nps_configs" TO "authenticated";

GRANT SELECT ON TABLE "public"."nps_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."nps_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."nps_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."nps_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."nps_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."nps_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."nps_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."nps_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."nps_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."nps_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."nps_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."nps_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."nps_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."nps_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."nps_configs" TO "service_role";

ALTER TABLE "public"."nps_responses" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."nps_responses" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."nps_responses" TO "anon";

GRANT SELECT ON TABLE "public"."nps_responses" TO "anon";

GRANT UPDATE ON TABLE "public"."nps_responses" TO "anon";

GRANT DELETE ON TABLE "public"."nps_responses" TO "anon";

GRANT TRUNCATE ON TABLE "public"."nps_responses" TO "anon";

GRANT REFERENCES ON TABLE "public"."nps_responses" TO "anon";

GRANT TRIGGER ON TABLE "public"."nps_responses" TO "anon";

GRANT MAINTAIN ON TABLE "public"."nps_responses" TO "anon";

GRANT INSERT ON TABLE "public"."nps_responses" TO "authenticated";

GRANT SELECT ON TABLE "public"."nps_responses" TO "authenticated";

GRANT UPDATE ON TABLE "public"."nps_responses" TO "authenticated";

GRANT DELETE ON TABLE "public"."nps_responses" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."nps_responses" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."nps_responses" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."nps_responses" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."nps_responses" TO "authenticated";

GRANT INSERT ON TABLE "public"."nps_responses" TO "service_role";

GRANT SELECT ON TABLE "public"."nps_responses" TO "service_role";

GRANT UPDATE ON TABLE "public"."nps_responses" TO "service_role";

GRANT DELETE ON TABLE "public"."nps_responses" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."nps_responses" TO "service_role";

GRANT REFERENCES ON TABLE "public"."nps_responses" TO "service_role";

GRANT TRIGGER ON TABLE "public"."nps_responses" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."nps_responses" TO "service_role";

ALTER TABLE "public"."onboarding_progress" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."onboarding_progress" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."onboarding_progress" TO "anon";

GRANT SELECT ON TABLE "public"."onboarding_progress" TO "anon";

GRANT UPDATE ON TABLE "public"."onboarding_progress" TO "anon";

GRANT DELETE ON TABLE "public"."onboarding_progress" TO "anon";

GRANT TRUNCATE ON TABLE "public"."onboarding_progress" TO "anon";

GRANT REFERENCES ON TABLE "public"."onboarding_progress" TO "anon";

GRANT TRIGGER ON TABLE "public"."onboarding_progress" TO "anon";

GRANT MAINTAIN ON TABLE "public"."onboarding_progress" TO "anon";

GRANT INSERT ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT SELECT ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT UPDATE ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT DELETE ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."onboarding_progress" TO "authenticated";

GRANT INSERT ON TABLE "public"."onboarding_progress" TO "service_role";

GRANT SELECT ON TABLE "public"."onboarding_progress" TO "service_role";

GRANT UPDATE ON TABLE "public"."onboarding_progress" TO "service_role";

GRANT DELETE ON TABLE "public"."onboarding_progress" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."onboarding_progress" TO "service_role";

GRANT REFERENCES ON TABLE "public"."onboarding_progress" TO "service_role";

GRANT TRIGGER ON TABLE "public"."onboarding_progress" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."onboarding_progress" TO "service_role";

ALTER TABLE "public"."organizations" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."organizations" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."organizations" TO "anon";

GRANT SELECT ON TABLE "public"."organizations" TO "anon";

GRANT UPDATE ON TABLE "public"."organizations" TO "anon";

GRANT DELETE ON TABLE "public"."organizations" TO "anon";

GRANT TRUNCATE ON TABLE "public"."organizations" TO "anon";

GRANT REFERENCES ON TABLE "public"."organizations" TO "anon";

GRANT TRIGGER ON TABLE "public"."organizations" TO "anon";

GRANT MAINTAIN ON TABLE "public"."organizations" TO "anon";

GRANT INSERT ON TABLE "public"."organizations" TO "authenticated";

GRANT SELECT ON TABLE "public"."organizations" TO "authenticated";

GRANT UPDATE ON TABLE "public"."organizations" TO "authenticated";

GRANT DELETE ON TABLE "public"."organizations" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."organizations" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."organizations" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."organizations" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."organizations" TO "authenticated";

GRANT INSERT ON TABLE "public"."organizations" TO "service_role";

GRANT SELECT ON TABLE "public"."organizations" TO "service_role";

GRANT UPDATE ON TABLE "public"."organizations" TO "service_role";

GRANT DELETE ON TABLE "public"."organizations" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."organizations" TO "service_role";

GRANT REFERENCES ON TABLE "public"."organizations" TO "service_role";

GRANT TRIGGER ON TABLE "public"."organizations" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."organizations" TO "service_role";

ALTER TABLE "public"."pedidos_de_token" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."pedidos_de_token" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."pedidos_de_token" TO "service_role";

GRANT SELECT ON TABLE "public"."pedidos_de_token" TO "service_role";

GRANT UPDATE ON TABLE "public"."pedidos_de_token" TO "service_role";

GRANT DELETE ON TABLE "public"."pedidos_de_token" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."pedidos_de_token" TO "service_role";

GRANT REFERENCES ON TABLE "public"."pedidos_de_token" TO "service_role";

GRANT TRIGGER ON TABLE "public"."pedidos_de_token" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."pedidos_de_token" TO "service_role";

ALTER TABLE "public"."phone_numbers" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."phone_numbers" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."phone_numbers" TO "anon";

GRANT SELECT ON TABLE "public"."phone_numbers" TO "anon";

GRANT UPDATE ON TABLE "public"."phone_numbers" TO "anon";

GRANT DELETE ON TABLE "public"."phone_numbers" TO "anon";

GRANT TRUNCATE ON TABLE "public"."phone_numbers" TO "anon";

GRANT REFERENCES ON TABLE "public"."phone_numbers" TO "anon";

GRANT TRIGGER ON TABLE "public"."phone_numbers" TO "anon";

GRANT MAINTAIN ON TABLE "public"."phone_numbers" TO "anon";

GRANT INSERT ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT SELECT ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT UPDATE ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT DELETE ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."phone_numbers" TO "authenticated";

GRANT INSERT ON TABLE "public"."phone_numbers" TO "service_role";

GRANT SELECT ON TABLE "public"."phone_numbers" TO "service_role";

GRANT UPDATE ON TABLE "public"."phone_numbers" TO "service_role";

GRANT DELETE ON TABLE "public"."phone_numbers" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."phone_numbers" TO "service_role";

GRANT REFERENCES ON TABLE "public"."phone_numbers" TO "service_role";

GRANT TRIGGER ON TABLE "public"."phone_numbers" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."phone_numbers" TO "service_role";

ALTER TABLE "public"."pipeline_stages" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."pipeline_stages" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."pipeline_stages" TO "anon";

GRANT SELECT ON TABLE "public"."pipeline_stages" TO "anon";

GRANT UPDATE ON TABLE "public"."pipeline_stages" TO "anon";

GRANT DELETE ON TABLE "public"."pipeline_stages" TO "anon";

GRANT TRUNCATE ON TABLE "public"."pipeline_stages" TO "anon";

GRANT REFERENCES ON TABLE "public"."pipeline_stages" TO "anon";

GRANT TRIGGER ON TABLE "public"."pipeline_stages" TO "anon";

GRANT MAINTAIN ON TABLE "public"."pipeline_stages" TO "anon";

GRANT INSERT ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT SELECT ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT UPDATE ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT DELETE ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."pipeline_stages" TO "authenticated";

GRANT INSERT ON TABLE "public"."pipeline_stages" TO "service_role";

GRANT SELECT ON TABLE "public"."pipeline_stages" TO "service_role";

GRANT UPDATE ON TABLE "public"."pipeline_stages" TO "service_role";

GRANT DELETE ON TABLE "public"."pipeline_stages" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."pipeline_stages" TO "service_role";

GRANT REFERENCES ON TABLE "public"."pipeline_stages" TO "service_role";

GRANT TRIGGER ON TABLE "public"."pipeline_stages" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."pipeline_stages" TO "service_role";

ALTER TABLE "public"."pipelines" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."pipelines" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."pipelines" TO "anon";

GRANT SELECT ON TABLE "public"."pipelines" TO "anon";

GRANT UPDATE ON TABLE "public"."pipelines" TO "anon";

GRANT DELETE ON TABLE "public"."pipelines" TO "anon";

GRANT TRUNCATE ON TABLE "public"."pipelines" TO "anon";

GRANT REFERENCES ON TABLE "public"."pipelines" TO "anon";

GRANT TRIGGER ON TABLE "public"."pipelines" TO "anon";

GRANT MAINTAIN ON TABLE "public"."pipelines" TO "anon";

GRANT INSERT ON TABLE "public"."pipelines" TO "authenticated";

GRANT SELECT ON TABLE "public"."pipelines" TO "authenticated";

GRANT UPDATE ON TABLE "public"."pipelines" TO "authenticated";

GRANT DELETE ON TABLE "public"."pipelines" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."pipelines" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."pipelines" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."pipelines" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."pipelines" TO "authenticated";

GRANT INSERT ON TABLE "public"."pipelines" TO "service_role";

GRANT SELECT ON TABLE "public"."pipelines" TO "service_role";

GRANT UPDATE ON TABLE "public"."pipelines" TO "service_role";

GRANT DELETE ON TABLE "public"."pipelines" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."pipelines" TO "service_role";

GRANT REFERENCES ON TABLE "public"."pipelines" TO "service_role";

GRANT TRIGGER ON TABLE "public"."pipelines" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."pipelines" TO "service_role";

ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."products" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."products" TO "anon";

GRANT SELECT ON TABLE "public"."products" TO "anon";

GRANT UPDATE ON TABLE "public"."products" TO "anon";

GRANT DELETE ON TABLE "public"."products" TO "anon";

GRANT TRUNCATE ON TABLE "public"."products" TO "anon";

GRANT REFERENCES ON TABLE "public"."products" TO "anon";

GRANT TRIGGER ON TABLE "public"."products" TO "anon";

GRANT MAINTAIN ON TABLE "public"."products" TO "anon";

GRANT INSERT ON TABLE "public"."products" TO "authenticated";

GRANT SELECT ON TABLE "public"."products" TO "authenticated";

GRANT UPDATE ON TABLE "public"."products" TO "authenticated";

GRANT DELETE ON TABLE "public"."products" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."products" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."products" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."products" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."products" TO "authenticated";

GRANT INSERT ON TABLE "public"."products" TO "service_role";

GRANT SELECT ON TABLE "public"."products" TO "service_role";

GRANT UPDATE ON TABLE "public"."products" TO "service_role";

GRANT DELETE ON TABLE "public"."products" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."products" TO "service_role";

GRANT REFERENCES ON TABLE "public"."products" TO "service_role";

GRANT TRIGGER ON TABLE "public"."products" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."products" TO "service_role";

REVOKE ALL ON TABLE "public"."products_with_metrics" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."products_with_metrics" TO "anon";

GRANT SELECT ON TABLE "public"."products_with_metrics" TO "anon";

GRANT UPDATE ON TABLE "public"."products_with_metrics" TO "anon";

GRANT DELETE ON TABLE "public"."products_with_metrics" TO "anon";

GRANT TRUNCATE ON TABLE "public"."products_with_metrics" TO "anon";

GRANT REFERENCES ON TABLE "public"."products_with_metrics" TO "anon";

GRANT TRIGGER ON TABLE "public"."products_with_metrics" TO "anon";

GRANT MAINTAIN ON TABLE "public"."products_with_metrics" TO "anon";

GRANT INSERT ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT SELECT ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT UPDATE ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT DELETE ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."products_with_metrics" TO "authenticated";

GRANT INSERT ON TABLE "public"."products_with_metrics" TO "service_role";

GRANT SELECT ON TABLE "public"."products_with_metrics" TO "service_role";

GRANT UPDATE ON TABLE "public"."products_with_metrics" TO "service_role";

GRANT DELETE ON TABLE "public"."products_with_metrics" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."products_with_metrics" TO "service_role";

GRANT REFERENCES ON TABLE "public"."products_with_metrics" TO "service_role";

GRANT TRIGGER ON TABLE "public"."products_with_metrics" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."products_with_metrics" TO "service_role";

ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."profiles" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."profiles" TO "anon";

GRANT SELECT ON TABLE "public"."profiles" TO "anon";

GRANT UPDATE ON TABLE "public"."profiles" TO "anon";

GRANT DELETE ON TABLE "public"."profiles" TO "anon";

GRANT TRUNCATE ON TABLE "public"."profiles" TO "anon";

GRANT REFERENCES ON TABLE "public"."profiles" TO "anon";

GRANT TRIGGER ON TABLE "public"."profiles" TO "anon";

GRANT MAINTAIN ON TABLE "public"."profiles" TO "anon";

GRANT INSERT ON TABLE "public"."profiles" TO "authenticated";

GRANT SELECT ON TABLE "public"."profiles" TO "authenticated";

GRANT UPDATE ON TABLE "public"."profiles" TO "authenticated";

GRANT DELETE ON TABLE "public"."profiles" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."profiles" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."profiles" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."profiles" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."profiles" TO "authenticated";

GRANT INSERT ON TABLE "public"."profiles" TO "service_role";

GRANT SELECT ON TABLE "public"."profiles" TO "service_role";

GRANT UPDATE ON TABLE "public"."profiles" TO "service_role";

GRANT DELETE ON TABLE "public"."profiles" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."profiles" TO "service_role";

GRANT REFERENCES ON TABLE "public"."profiles" TO "service_role";

GRANT TRIGGER ON TABLE "public"."profiles" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."profiles" TO "service_role";

ALTER TABLE "public"."project_config" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."project_config" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."project_config" TO "anon";

GRANT SELECT ON TABLE "public"."project_config" TO "anon";

GRANT UPDATE ON TABLE "public"."project_config" TO "anon";

GRANT DELETE ON TABLE "public"."project_config" TO "anon";

GRANT TRUNCATE ON TABLE "public"."project_config" TO "anon";

GRANT REFERENCES ON TABLE "public"."project_config" TO "anon";

GRANT TRIGGER ON TABLE "public"."project_config" TO "anon";

GRANT MAINTAIN ON TABLE "public"."project_config" TO "anon";

GRANT INSERT ON TABLE "public"."project_config" TO "authenticated";

GRANT SELECT ON TABLE "public"."project_config" TO "authenticated";

GRANT UPDATE ON TABLE "public"."project_config" TO "authenticated";

GRANT DELETE ON TABLE "public"."project_config" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."project_config" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."project_config" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."project_config" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."project_config" TO "authenticated";

GRANT INSERT ON TABLE "public"."project_config" TO "service_role";

GRANT SELECT ON TABLE "public"."project_config" TO "service_role";

GRANT UPDATE ON TABLE "public"."project_config" TO "service_role";

GRANT DELETE ON TABLE "public"."project_config" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."project_config" TO "service_role";

GRANT REFERENCES ON TABLE "public"."project_config" TO "service_role";

GRANT TRIGGER ON TABLE "public"."project_config" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."project_config" TO "service_role";

ALTER TABLE "public"."quick_replies" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."quick_replies" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."quick_replies" TO "anon";

GRANT SELECT ON TABLE "public"."quick_replies" TO "anon";

GRANT UPDATE ON TABLE "public"."quick_replies" TO "anon";

GRANT DELETE ON TABLE "public"."quick_replies" TO "anon";

GRANT TRUNCATE ON TABLE "public"."quick_replies" TO "anon";

GRANT REFERENCES ON TABLE "public"."quick_replies" TO "anon";

GRANT TRIGGER ON TABLE "public"."quick_replies" TO "anon";

GRANT MAINTAIN ON TABLE "public"."quick_replies" TO "anon";

GRANT INSERT ON TABLE "public"."quick_replies" TO "authenticated";

GRANT SELECT ON TABLE "public"."quick_replies" TO "authenticated";

GRANT UPDATE ON TABLE "public"."quick_replies" TO "authenticated";

GRANT DELETE ON TABLE "public"."quick_replies" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."quick_replies" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."quick_replies" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."quick_replies" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."quick_replies" TO "authenticated";

GRANT INSERT ON TABLE "public"."quick_replies" TO "service_role";

GRANT SELECT ON TABLE "public"."quick_replies" TO "service_role";

GRANT UPDATE ON TABLE "public"."quick_replies" TO "service_role";

GRANT DELETE ON TABLE "public"."quick_replies" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."quick_replies" TO "service_role";

GRANT REFERENCES ON TABLE "public"."quick_replies" TO "service_role";

GRANT TRIGGER ON TABLE "public"."quick_replies" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."quick_replies" TO "service_role";

ALTER TABLE "public"."rodizio_de_leads_vez" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."rodizio_de_leads_vez" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

GRANT SELECT ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

GRANT UPDATE ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

GRANT DELETE ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

GRANT REFERENCES ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

GRANT TRIGGER ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."rodizio_de_leads_vez" TO "service_role";

ALTER TABLE "public"."sales_goals" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."sales_goals" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."sales_goals" TO "anon";

GRANT SELECT ON TABLE "public"."sales_goals" TO "anon";

GRANT UPDATE ON TABLE "public"."sales_goals" TO "anon";

GRANT DELETE ON TABLE "public"."sales_goals" TO "anon";

GRANT TRUNCATE ON TABLE "public"."sales_goals" TO "anon";

GRANT REFERENCES ON TABLE "public"."sales_goals" TO "anon";

GRANT TRIGGER ON TABLE "public"."sales_goals" TO "anon";

GRANT MAINTAIN ON TABLE "public"."sales_goals" TO "anon";

GRANT INSERT ON TABLE "public"."sales_goals" TO "authenticated";

GRANT SELECT ON TABLE "public"."sales_goals" TO "authenticated";

GRANT UPDATE ON TABLE "public"."sales_goals" TO "authenticated";

GRANT DELETE ON TABLE "public"."sales_goals" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."sales_goals" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."sales_goals" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."sales_goals" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."sales_goals" TO "authenticated";

GRANT INSERT ON TABLE "public"."sales_goals" TO "service_role";

GRANT SELECT ON TABLE "public"."sales_goals" TO "service_role";

GRANT UPDATE ON TABLE "public"."sales_goals" TO "service_role";

GRANT DELETE ON TABLE "public"."sales_goals" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."sales_goals" TO "service_role";

GRANT REFERENCES ON TABLE "public"."sales_goals" TO "service_role";

GRANT TRIGGER ON TABLE "public"."sales_goals" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."sales_goals" TO "service_role";

ALTER TABLE "public"."scheduled_messages" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."scheduled_messages" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."scheduled_messages" TO "anon";

GRANT SELECT ON TABLE "public"."scheduled_messages" TO "anon";

GRANT UPDATE ON TABLE "public"."scheduled_messages" TO "anon";

GRANT DELETE ON TABLE "public"."scheduled_messages" TO "anon";

GRANT TRUNCATE ON TABLE "public"."scheduled_messages" TO "anon";

GRANT REFERENCES ON TABLE "public"."scheduled_messages" TO "anon";

GRANT TRIGGER ON TABLE "public"."scheduled_messages" TO "anon";

GRANT MAINTAIN ON TABLE "public"."scheduled_messages" TO "anon";

GRANT INSERT ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT SELECT ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT UPDATE ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT DELETE ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."scheduled_messages" TO "authenticated";

GRANT INSERT ON TABLE "public"."scheduled_messages" TO "service_role";

GRANT SELECT ON TABLE "public"."scheduled_messages" TO "service_role";

GRANT UPDATE ON TABLE "public"."scheduled_messages" TO "service_role";

GRANT DELETE ON TABLE "public"."scheduled_messages" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."scheduled_messages" TO "service_role";

GRANT REFERENCES ON TABLE "public"."scheduled_messages" TO "service_role";

GRANT TRIGGER ON TABLE "public"."scheduled_messages" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."scheduled_messages" TO "service_role";

ALTER TABLE "public"."scheduling_policies" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."scheduling_policies" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."scheduling_policies" TO "anon";

GRANT SELECT ON TABLE "public"."scheduling_policies" TO "anon";

GRANT UPDATE ON TABLE "public"."scheduling_policies" TO "anon";

GRANT DELETE ON TABLE "public"."scheduling_policies" TO "anon";

GRANT TRUNCATE ON TABLE "public"."scheduling_policies" TO "anon";

GRANT REFERENCES ON TABLE "public"."scheduling_policies" TO "anon";

GRANT TRIGGER ON TABLE "public"."scheduling_policies" TO "anon";

GRANT MAINTAIN ON TABLE "public"."scheduling_policies" TO "anon";

GRANT INSERT ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT SELECT ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT UPDATE ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT DELETE ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."scheduling_policies" TO "authenticated";

GRANT INSERT ON TABLE "public"."scheduling_policies" TO "service_role";

GRANT SELECT ON TABLE "public"."scheduling_policies" TO "service_role";

GRANT UPDATE ON TABLE "public"."scheduling_policies" TO "service_role";

GRANT DELETE ON TABLE "public"."scheduling_policies" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."scheduling_policies" TO "service_role";

GRANT REFERENCES ON TABLE "public"."scheduling_policies" TO "service_role";

GRANT TRIGGER ON TABLE "public"."scheduling_policies" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."scheduling_policies" TO "service_role";

ALTER TABLE "public"."setup_progress" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."setup_progress" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."setup_progress" TO "anon";

GRANT SELECT ON TABLE "public"."setup_progress" TO "anon";

GRANT UPDATE ON TABLE "public"."setup_progress" TO "anon";

GRANT DELETE ON TABLE "public"."setup_progress" TO "anon";

GRANT TRUNCATE ON TABLE "public"."setup_progress" TO "anon";

GRANT REFERENCES ON TABLE "public"."setup_progress" TO "anon";

GRANT TRIGGER ON TABLE "public"."setup_progress" TO "anon";

GRANT MAINTAIN ON TABLE "public"."setup_progress" TO "anon";

GRANT INSERT ON TABLE "public"."setup_progress" TO "authenticated";

GRANT SELECT ON TABLE "public"."setup_progress" TO "authenticated";

GRANT UPDATE ON TABLE "public"."setup_progress" TO "authenticated";

GRANT DELETE ON TABLE "public"."setup_progress" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."setup_progress" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."setup_progress" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."setup_progress" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."setup_progress" TO "authenticated";

GRANT INSERT ON TABLE "public"."setup_progress" TO "service_role";

GRANT SELECT ON TABLE "public"."setup_progress" TO "service_role";

GRANT UPDATE ON TABLE "public"."setup_progress" TO "service_role";

GRANT DELETE ON TABLE "public"."setup_progress" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."setup_progress" TO "service_role";

GRANT REFERENCES ON TABLE "public"."setup_progress" TO "service_role";

GRANT TRIGGER ON TABLE "public"."setup_progress" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."setup_progress" TO "service_role";

ALTER TABLE "public"."sla_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."sla_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."sla_configs" TO "anon";

GRANT SELECT ON TABLE "public"."sla_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."sla_configs" TO "anon";

GRANT DELETE ON TABLE "public"."sla_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."sla_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."sla_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."sla_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."sla_configs" TO "anon";

GRANT INSERT ON TABLE "public"."sla_configs" TO "authenticated";

GRANT SELECT ON TABLE "public"."sla_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."sla_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."sla_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."sla_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."sla_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."sla_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."sla_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."sla_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."sla_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."sla_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."sla_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."sla_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."sla_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."sla_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."sla_configs" TO "service_role";

ALTER TABLE "public"."subido_feed_settings" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."subido_feed_settings" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT SELECT ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT UPDATE ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT DELETE ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT REFERENCES ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT TRIGGER ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."subido_feed_settings" TO "service_role";

GRANT SELECT ("org_id") ON TABLE "public"."subido_feed_settings" TO "authenticated";

GRANT SELECT ("api_key_last4") ON TABLE "public"."subido_feed_settings" TO "authenticated";

GRANT SELECT ("updated_at") ON TABLE "public"."subido_feed_settings" TO "authenticated";

GRANT SELECT ("last_read_at") ON TABLE "public"."subido_feed_settings" TO "authenticated";

ALTER TABLE "public"."tags" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."tags" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."tags" TO "anon";

GRANT SELECT ON TABLE "public"."tags" TO "anon";

GRANT UPDATE ON TABLE "public"."tags" TO "anon";

GRANT DELETE ON TABLE "public"."tags" TO "anon";

GRANT TRUNCATE ON TABLE "public"."tags" TO "anon";

GRANT REFERENCES ON TABLE "public"."tags" TO "anon";

GRANT TRIGGER ON TABLE "public"."tags" TO "anon";

GRANT MAINTAIN ON TABLE "public"."tags" TO "anon";

GRANT INSERT ON TABLE "public"."tags" TO "authenticated";

GRANT SELECT ON TABLE "public"."tags" TO "authenticated";

GRANT UPDATE ON TABLE "public"."tags" TO "authenticated";

GRANT DELETE ON TABLE "public"."tags" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."tags" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."tags" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."tags" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."tags" TO "authenticated";

GRANT INSERT ON TABLE "public"."tags" TO "service_role";

GRANT SELECT ON TABLE "public"."tags" TO "service_role";

GRANT UPDATE ON TABLE "public"."tags" TO "service_role";

GRANT DELETE ON TABLE "public"."tags" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."tags" TO "service_role";

GRANT REFERENCES ON TABLE "public"."tags" TO "service_role";

GRANT TRIGGER ON TABLE "public"."tags" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."tags" TO "service_role";

ALTER TABLE "public"."team_members" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."team_members" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."team_members" TO "anon";

GRANT SELECT ON TABLE "public"."team_members" TO "anon";

GRANT UPDATE ON TABLE "public"."team_members" TO "anon";

GRANT DELETE ON TABLE "public"."team_members" TO "anon";

GRANT TRUNCATE ON TABLE "public"."team_members" TO "anon";

GRANT REFERENCES ON TABLE "public"."team_members" TO "anon";

GRANT TRIGGER ON TABLE "public"."team_members" TO "anon";

GRANT MAINTAIN ON TABLE "public"."team_members" TO "anon";

GRANT INSERT ON TABLE "public"."team_members" TO "authenticated";

GRANT SELECT ON TABLE "public"."team_members" TO "authenticated";

GRANT UPDATE ON TABLE "public"."team_members" TO "authenticated";

GRANT DELETE ON TABLE "public"."team_members" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."team_members" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."team_members" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."team_members" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."team_members" TO "authenticated";

GRANT INSERT ON TABLE "public"."team_members" TO "service_role";

GRANT SELECT ON TABLE "public"."team_members" TO "service_role";

GRANT UPDATE ON TABLE "public"."team_members" TO "service_role";

GRANT DELETE ON TABLE "public"."team_members" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."team_members" TO "service_role";

GRANT REFERENCES ON TABLE "public"."team_members" TO "service_role";

GRANT TRIGGER ON TABLE "public"."team_members" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."team_members" TO "service_role";

ALTER TABLE "public"."teams" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."teams" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."teams" TO "anon";

GRANT SELECT ON TABLE "public"."teams" TO "anon";

GRANT UPDATE ON TABLE "public"."teams" TO "anon";

GRANT DELETE ON TABLE "public"."teams" TO "anon";

GRANT TRUNCATE ON TABLE "public"."teams" TO "anon";

GRANT REFERENCES ON TABLE "public"."teams" TO "anon";

GRANT TRIGGER ON TABLE "public"."teams" TO "anon";

GRANT MAINTAIN ON TABLE "public"."teams" TO "anon";

GRANT INSERT ON TABLE "public"."teams" TO "authenticated";

GRANT SELECT ON TABLE "public"."teams" TO "authenticated";

GRANT UPDATE ON TABLE "public"."teams" TO "authenticated";

GRANT DELETE ON TABLE "public"."teams" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."teams" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."teams" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."teams" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."teams" TO "authenticated";

GRANT INSERT ON TABLE "public"."teams" TO "service_role";

GRANT SELECT ON TABLE "public"."teams" TO "service_role";

GRANT UPDATE ON TABLE "public"."teams" TO "service_role";

GRANT DELETE ON TABLE "public"."teams" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."teams" TO "service_role";

GRANT REFERENCES ON TABLE "public"."teams" TO "service_role";

GRANT TRIGGER ON TABLE "public"."teams" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."teams" TO "service_role";

ALTER TABLE "public"."tracking_events" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."tracking_events" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."tracking_events" TO "anon";

GRANT SELECT ON TABLE "public"."tracking_events" TO "anon";

GRANT UPDATE ON TABLE "public"."tracking_events" TO "anon";

GRANT DELETE ON TABLE "public"."tracking_events" TO "anon";

GRANT TRUNCATE ON TABLE "public"."tracking_events" TO "anon";

GRANT REFERENCES ON TABLE "public"."tracking_events" TO "anon";

GRANT TRIGGER ON TABLE "public"."tracking_events" TO "anon";

GRANT MAINTAIN ON TABLE "public"."tracking_events" TO "anon";

GRANT INSERT ON TABLE "public"."tracking_events" TO "authenticated";

GRANT SELECT ON TABLE "public"."tracking_events" TO "authenticated";

GRANT UPDATE ON TABLE "public"."tracking_events" TO "authenticated";

GRANT DELETE ON TABLE "public"."tracking_events" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."tracking_events" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."tracking_events" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."tracking_events" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."tracking_events" TO "authenticated";

GRANT INSERT ON TABLE "public"."tracking_events" TO "service_role";

GRANT SELECT ON TABLE "public"."tracking_events" TO "service_role";

GRANT UPDATE ON TABLE "public"."tracking_events" TO "service_role";

GRANT DELETE ON TABLE "public"."tracking_events" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."tracking_events" TO "service_role";

GRANT REFERENCES ON TABLE "public"."tracking_events" TO "service_role";

GRANT TRIGGER ON TABLE "public"."tracking_events" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."tracking_events" TO "service_role";

ALTER TABLE "public"."unanswered_questions" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."unanswered_questions" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."unanswered_questions" TO "anon";

GRANT SELECT ON TABLE "public"."unanswered_questions" TO "anon";

GRANT UPDATE ON TABLE "public"."unanswered_questions" TO "anon";

GRANT DELETE ON TABLE "public"."unanswered_questions" TO "anon";

GRANT TRUNCATE ON TABLE "public"."unanswered_questions" TO "anon";

GRANT REFERENCES ON TABLE "public"."unanswered_questions" TO "anon";

GRANT TRIGGER ON TABLE "public"."unanswered_questions" TO "anon";

GRANT MAINTAIN ON TABLE "public"."unanswered_questions" TO "anon";

GRANT INSERT ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT SELECT ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT UPDATE ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT DELETE ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."unanswered_questions" TO "authenticated";

GRANT INSERT ON TABLE "public"."unanswered_questions" TO "service_role";

GRANT SELECT ON TABLE "public"."unanswered_questions" TO "service_role";

GRANT UPDATE ON TABLE "public"."unanswered_questions" TO "service_role";

GRANT DELETE ON TABLE "public"."unanswered_questions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."unanswered_questions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."unanswered_questions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."unanswered_questions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."unanswered_questions" TO "service_role";

ALTER TABLE "public"."user_roles" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."user_roles" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."user_roles" TO "anon";

GRANT SELECT ON TABLE "public"."user_roles" TO "anon";

GRANT UPDATE ON TABLE "public"."user_roles" TO "anon";

GRANT DELETE ON TABLE "public"."user_roles" TO "anon";

GRANT TRUNCATE ON TABLE "public"."user_roles" TO "anon";

GRANT REFERENCES ON TABLE "public"."user_roles" TO "anon";

GRANT TRIGGER ON TABLE "public"."user_roles" TO "anon";

GRANT MAINTAIN ON TABLE "public"."user_roles" TO "anon";

GRANT INSERT ON TABLE "public"."user_roles" TO "authenticated";

GRANT SELECT ON TABLE "public"."user_roles" TO "authenticated";

GRANT UPDATE ON TABLE "public"."user_roles" TO "authenticated";

GRANT DELETE ON TABLE "public"."user_roles" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."user_roles" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."user_roles" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."user_roles" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."user_roles" TO "authenticated";

GRANT INSERT ON TABLE "public"."user_roles" TO "service_role";

GRANT SELECT ON TABLE "public"."user_roles" TO "service_role";

GRANT UPDATE ON TABLE "public"."user_roles" TO "service_role";

GRANT DELETE ON TABLE "public"."user_roles" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."user_roles" TO "service_role";

GRANT REFERENCES ON TABLE "public"."user_roles" TO "service_role";

GRANT TRIGGER ON TABLE "public"."user_roles" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."user_roles" TO "service_role";

ALTER TABLE "public"."voice_agents" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."voice_agents" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT TRUNCATE ON TABLE "public"."voice_agents" TO "anon";

GRANT REFERENCES ON TABLE "public"."voice_agents" TO "anon";

GRANT TRIGGER ON TABLE "public"."voice_agents" TO "anon";

GRANT MAINTAIN ON TABLE "public"."voice_agents" TO "anon";

GRANT DELETE ON TABLE "public"."voice_agents" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."voice_agents" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."voice_agents" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."voice_agents" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."voice_agents" TO "authenticated";

GRANT INSERT ON TABLE "public"."voice_agents" TO "service_role";

GRANT SELECT ON TABLE "public"."voice_agents" TO "service_role";

GRANT UPDATE ON TABLE "public"."voice_agents" TO "service_role";

GRANT DELETE ON TABLE "public"."voice_agents" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."voice_agents" TO "service_role";

GRANT REFERENCES ON TABLE "public"."voice_agents" TO "service_role";

GRANT TRIGGER ON TABLE "public"."voice_agents" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."voice_agents" TO "service_role";

GRANT INSERT ("org_id") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("org_id") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("elevenlabs_agent_id") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT INSERT ("voice_id") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("voice_id") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT UPDATE ("voice_id") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT INSERT ("first_message") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("first_message") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT UPDATE ("first_message") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("language") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT INSERT ("max_duration_seconds") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("max_duration_seconds") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT UPDATE ("max_duration_seconds") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT INSERT ("prompt_extra") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("prompt_extra") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT UPDATE ("prompt_extra") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("synced_at") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("last_error") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT SELECT ("updated_at") ON TABLE "public"."voice_agents" TO "authenticated";

GRANT UPDATE ("updated_at") ON TABLE "public"."voice_agents" TO "authenticated";

ALTER TABLE "public"."voice_campaign_contacts" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."voice_campaign_contacts" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT SELECT ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT UPDATE ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT DELETE ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT TRUNCATE ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT REFERENCES ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT TRIGGER ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT MAINTAIN ON TABLE "public"."voice_campaign_contacts" TO "anon";

GRANT INSERT ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT SELECT ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT UPDATE ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT DELETE ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."voice_campaign_contacts" TO "authenticated";

GRANT INSERT ON TABLE "public"."voice_campaign_contacts" TO "service_role";

GRANT SELECT ON TABLE "public"."voice_campaign_contacts" TO "service_role";

GRANT UPDATE ON TABLE "public"."voice_campaign_contacts" TO "service_role";

GRANT DELETE ON TABLE "public"."voice_campaign_contacts" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."voice_campaign_contacts" TO "service_role";

GRANT REFERENCES ON TABLE "public"."voice_campaign_contacts" TO "service_role";

GRANT TRIGGER ON TABLE "public"."voice_campaign_contacts" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."voice_campaign_contacts" TO "service_role";

ALTER TABLE "public"."voice_campaigns" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."voice_campaigns" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."voice_campaigns" TO "anon";

GRANT SELECT ON TABLE "public"."voice_campaigns" TO "anon";

GRANT UPDATE ON TABLE "public"."voice_campaigns" TO "anon";

GRANT DELETE ON TABLE "public"."voice_campaigns" TO "anon";

GRANT TRUNCATE ON TABLE "public"."voice_campaigns" TO "anon";

GRANT REFERENCES ON TABLE "public"."voice_campaigns" TO "anon";

GRANT TRIGGER ON TABLE "public"."voice_campaigns" TO "anon";

GRANT MAINTAIN ON TABLE "public"."voice_campaigns" TO "anon";

GRANT INSERT ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT SELECT ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT UPDATE ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT DELETE ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."voice_campaigns" TO "authenticated";

GRANT INSERT ON TABLE "public"."voice_campaigns" TO "service_role";

GRANT SELECT ON TABLE "public"."voice_campaigns" TO "service_role";

GRANT UPDATE ON TABLE "public"."voice_campaigns" TO "service_role";

GRANT DELETE ON TABLE "public"."voice_campaigns" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."voice_campaigns" TO "service_role";

GRANT REFERENCES ON TABLE "public"."voice_campaigns" TO "service_role";

GRANT TRIGGER ON TABLE "public"."voice_campaigns" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."voice_campaigns" TO "service_role";

ALTER TABLE "public"."webhook_deliveries" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."webhook_deliveries" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT SELECT ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT UPDATE ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT DELETE ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT TRUNCATE ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT REFERENCES ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT TRIGGER ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT MAINTAIN ON TABLE "public"."webhook_deliveries" TO "anon";

GRANT INSERT ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT SELECT ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT UPDATE ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT DELETE ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."webhook_deliveries" TO "authenticated";

GRANT INSERT ON TABLE "public"."webhook_deliveries" TO "service_role";

GRANT SELECT ON TABLE "public"."webhook_deliveries" TO "service_role";

GRANT UPDATE ON TABLE "public"."webhook_deliveries" TO "service_role";

GRANT DELETE ON TABLE "public"."webhook_deliveries" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."webhook_deliveries" TO "service_role";

GRANT REFERENCES ON TABLE "public"."webhook_deliveries" TO "service_role";

GRANT TRIGGER ON TABLE "public"."webhook_deliveries" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."webhook_deliveries" TO "service_role";

ALTER TABLE "public"."webhook_endpoints" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."webhook_endpoints" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT SELECT ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT UPDATE ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT DELETE ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT TRUNCATE ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT REFERENCES ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT TRIGGER ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT MAINTAIN ON TABLE "public"."webhook_endpoints" TO "anon";

GRANT INSERT ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT SELECT ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT UPDATE ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT DELETE ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."webhook_endpoints" TO "authenticated";

GRANT INSERT ON TABLE "public"."webhook_endpoints" TO "service_role";

GRANT SELECT ON TABLE "public"."webhook_endpoints" TO "service_role";

GRANT UPDATE ON TABLE "public"."webhook_endpoints" TO "service_role";

GRANT DELETE ON TABLE "public"."webhook_endpoints" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."webhook_endpoints" TO "service_role";

GRANT REFERENCES ON TABLE "public"."webhook_endpoints" TO "service_role";

GRANT TRIGGER ON TABLE "public"."webhook_endpoints" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."webhook_endpoints" TO "service_role";

ALTER TABLE "public"."webhook_inbound_keys" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."webhook_inbound_keys" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT SELECT ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT UPDATE ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT DELETE ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT TRUNCATE ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT REFERENCES ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT TRIGGER ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT MAINTAIN ON TABLE "public"."webhook_inbound_keys" TO "anon";

GRANT INSERT ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT SELECT ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT UPDATE ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT DELETE ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."webhook_inbound_keys" TO "authenticated";

GRANT INSERT ON TABLE "public"."webhook_inbound_keys" TO "service_role";

GRANT SELECT ON TABLE "public"."webhook_inbound_keys" TO "service_role";

GRANT UPDATE ON TABLE "public"."webhook_inbound_keys" TO "service_role";

GRANT DELETE ON TABLE "public"."webhook_inbound_keys" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."webhook_inbound_keys" TO "service_role";

GRANT REFERENCES ON TABLE "public"."webhook_inbound_keys" TO "service_role";

GRANT TRIGGER ON TABLE "public"."webhook_inbound_keys" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."webhook_inbound_keys" TO "service_role";

ALTER TABLE "public"."webhook_inbound_logs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."webhook_inbound_logs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT SELECT ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT UPDATE ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT DELETE ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT REFERENCES ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT TRIGGER ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."webhook_inbound_logs" TO "anon";

GRANT INSERT ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT SELECT ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT DELETE ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."webhook_inbound_logs" TO "authenticated";

GRANT INSERT ON TABLE "public"."webhook_inbound_logs" TO "service_role";

GRANT SELECT ON TABLE "public"."webhook_inbound_logs" TO "service_role";

GRANT UPDATE ON TABLE "public"."webhook_inbound_logs" TO "service_role";

GRANT DELETE ON TABLE "public"."webhook_inbound_logs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."webhook_inbound_logs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."webhook_inbound_logs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."webhook_inbound_logs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."webhook_inbound_logs" TO "service_role";

ALTER TABLE "public"."webhook_recipe_versions" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."webhook_recipe_versions" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT SELECT ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT UPDATE ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT DELETE ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT REFERENCES ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT TRIGGER ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."webhook_recipe_versions" TO "service_role";

GRANT SELECT ON TABLE "public"."webhook_recipe_versions" TO "authenticated";

ALTER TABLE "public"."whatsapp_inbound_queue" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."whatsapp_inbound_queue" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT SELECT ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT UPDATE ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT DELETE ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT TRUNCATE ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT REFERENCES ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT TRIGGER ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT MAINTAIN ON TABLE "public"."whatsapp_inbound_queue" TO "anon";

GRANT INSERT ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT SELECT ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT UPDATE ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT DELETE ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."whatsapp_inbound_queue" TO "authenticated";

GRANT INSERT ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

GRANT SELECT ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

GRANT UPDATE ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

GRANT DELETE ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

GRANT REFERENCES ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

GRANT TRIGGER ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."whatsapp_inbound_queue" TO "service_role";

ALTER TABLE "public"."whatsapp_template_drafts" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."whatsapp_template_drafts" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT SELECT ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT UPDATE ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT DELETE ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT TRUNCATE ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT REFERENCES ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT TRIGGER ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT MAINTAIN ON TABLE "public"."whatsapp_template_drafts" TO "anon";

GRANT INSERT ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT SELECT ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT UPDATE ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT DELETE ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."whatsapp_template_drafts" TO "authenticated";

GRANT INSERT ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

GRANT SELECT ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

GRANT UPDATE ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

GRANT DELETE ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

GRANT REFERENCES ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

GRANT TRIGGER ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."whatsapp_template_drafts" TO "service_role";

ALTER TABLE "public"."zernio_configs" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."zernio_configs" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT INSERT ON TABLE "public"."zernio_configs" TO "anon";

GRANT UPDATE ON TABLE "public"."zernio_configs" TO "anon";

GRANT DELETE ON TABLE "public"."zernio_configs" TO "anon";

GRANT TRUNCATE ON TABLE "public"."zernio_configs" TO "anon";

GRANT REFERENCES ON TABLE "public"."zernio_configs" TO "anon";

GRANT TRIGGER ON TABLE "public"."zernio_configs" TO "anon";

GRANT MAINTAIN ON TABLE "public"."zernio_configs" TO "anon";

GRANT INSERT ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT UPDATE ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT DELETE ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT TRUNCATE ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT REFERENCES ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT TRIGGER ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT MAINTAIN ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT INSERT ON TABLE "public"."zernio_configs" TO "service_role";

GRANT SELECT ON TABLE "public"."zernio_configs" TO "service_role";

GRANT UPDATE ON TABLE "public"."zernio_configs" TO "service_role";

GRANT DELETE ON TABLE "public"."zernio_configs" TO "service_role";

GRANT TRUNCATE ON TABLE "public"."zernio_configs" TO "service_role";

GRANT REFERENCES ON TABLE "public"."zernio_configs" TO "service_role";

GRANT TRIGGER ON TABLE "public"."zernio_configs" TO "service_role";

GRANT MAINTAIN ON TABLE "public"."zernio_configs" TO "service_role";

GRANT SELECT ("id") ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT SELECT ("org_id") ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT SELECT ("profile_id") ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT SELECT ("active_channels") ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT SELECT ("status") ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT SELECT ("created_at") ON TABLE "public"."zernio_configs" TO "authenticated";

GRANT SELECT ("updated_at") ON TABLE "public"."zernio_configs" TO "authenticated";

REVOKE ALL ON SEQUENCE "drizzle"."__drizzle_migrations_id_seq" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

REVOKE ALL ON SEQUENCE "public"."pedidos_de_token_id_seq" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT SELECT ON SEQUENCE "public"."pedidos_de_token_id_seq" TO "service_role";

GRANT UPDATE ON SEQUENCE "public"."pedidos_de_token_id_seq" TO "service_role";

GRANT USAGE ON SEQUENCE "public"."pedidos_de_token_id_seq" TO "service_role";

REVOKE ALL ON TYPE "public"."activity_type" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."activity_type" TO PUBLIC;

REVOKE ALL ON TYPE "public"."app_role" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."app_role" TO PUBLIC;

REVOKE ALL ON TYPE "public"."contact_status" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."contact_status" TO PUBLIC;

REVOKE ALL ON TYPE "public"."conversation_status" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."conversation_status" TO PUBLIC;

REVOKE ALL ON TYPE "public"."crm_role" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."crm_role" TO PUBLIC;

REVOKE ALL ON TYPE "public"."deal_status" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."deal_status" TO PUBLIC;

REVOKE ALL ON TYPE "public"."distribution_mode" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."distribution_mode" TO PUBLIC;

REVOKE ALL ON TYPE "public"."messaging_provider" FROM PUBLIC, anon, authenticated, dashboard_user, service_role, supabase_read_only_user;

GRANT USAGE ON TYPE "public"."messaging_provider" TO PUBLIC;

CREATE POLICY "carteira" ON "public"."activities" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (user_id = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR (deal_id IN ( SELECT negocios_que_vejo() AS negocios_que_vejo)) OR contact_id IS NULL AND deal_id IS NULL AND company_id IS NOT NULL);

CREATE POLICY "org_members_all" ON "public"."activities" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "agent_action_runs_read" ON "public"."agent_action_runs" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."agent_action_runs" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR (conversation_id IN ( SELECT conversas_que_vejo() AS conversas_que_vejo)));

CREATE POLICY "ai_knowledge_faqs_admin_delete" ON "public"."ai_knowledge_faqs" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "ai_knowledge_faqs_admin_insert" ON "public"."ai_knowledge_faqs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "ai_knowledge_faqs_admin_update" ON "public"."ai_knowledge_faqs" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "ai_knowledge_faqs_select" ON "public"."ai_knowledge_faqs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "ai_knowledge_objections_admin_delete" ON "public"."ai_knowledge_objections" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "ai_knowledge_objections_admin_insert" ON "public"."ai_knowledge_objections" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "ai_knowledge_objections_admin_update" ON "public"."ai_knowledge_objections" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "ai_knowledge_objections_select" ON "public"."ai_knowledge_objections" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "ai_messaging_config_admin_delete" ON "public"."ai_messaging_config" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "ai_messaging_config_admin_insert" ON "public"."ai_messaging_config" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "ai_messaging_config_admin_update" ON "public"."ai_messaging_config" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "ai_messaging_config_select" ON "public"."ai_messaging_config" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."ai_prompt_versions" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "ai_source_profiles_org" ON "public"."ai_source_profiles" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "api_keys_admin_update" ON "public"."api_keys" AS PERMISSIVE FOR UPDATE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "api_keys_org_read" ON "public"."api_keys" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_admins_all" ON "public"."api_keys" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Org members can see which keys exist" ON "public"."api_keys_registry" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "api_keys_registry_admin_apaga" ON "public"."api_keys_registry" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "api_request_logs_org_read" ON "public"."api_request_logs" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "appointments_org" ON "public"."appointments" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."appointments" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (owner_id = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (created_by = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR (deal_id IN ( SELECT negocios_que_vejo() AS negocios_que_vejo)));

CREATE POLICY "assistente_conversas_proprias" ON "public"."assistente_conversas" AS PERMISSIVE FOR ALL TO "authenticated" USING (user_id = auth.uid() AND org_id = current_org_id()) WITH CHECK (user_id = auth.uid() AND org_id = current_org_id());

CREATE POLICY "Admin ativo da empresa vê as propostas do assistente" ON "public"."assistente_propostas" AS PERMISSIVE FOR SELECT TO "authenticated" USING (admin_ativo_da_org(org_id));

CREATE POLICY "assistente_uso_proprio" ON "public"."assistente_uso" AS PERMISSIVE FOR SELECT TO "authenticated" USING (user_id = auth.uid());

CREATE POLICY "audit_admin_read" ON "public"."audit_logs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "audit_member_insert" ON "public"."audit_logs" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."automation_logs" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR false);

CREATE POLICY "org_members_all" ON "public"."automation_logs" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."automations" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "calendar_integrations_own" ON "public"."calendar_integrations" AS PERMISSIVE FOR UPDATE TO PUBLIC USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "calendar_integrations_read" ON "public"."calendar_integrations" AS PERMISSIVE FOR SELECT TO PUBLIC USING (user_id = auth.uid() OR org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "calls_org" ON "public"."calls" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."calls" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (created_by = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR (deal_id IN ( SELECT negocios_que_vejo() AS negocios_que_vejo)));

CREATE POLICY "carteira" ON "public"."campaign_recipients" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "destinatario_so_administrador_apaga" ON "public"."campaign_recipients" AS RESTRICTIVE FOR DELETE TO "authenticated" USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "destinatario_so_administrador_cria" ON "public"."campaign_recipients" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "destinatario_so_administrador_muda" ON "public"."campaign_recipients" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "org_members_all" ON "public"."campaign_recipients" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "campanha_so_administrador_apaga" ON "public"."campaigns" AS RESTRICTIVE FOR DELETE TO "authenticated" USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "campanha_so_administrador_cria" ON "public"."campaigns" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "campanha_so_administrador_muda" ON "public"."campaigns" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "org_members_all" ON "public"."campaigns" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "capture_forms_admin_delete" ON "public"."capture_forms" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "capture_forms_admin_insert" ON "public"."capture_forms" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "capture_forms_admin_update" ON "public"."capture_forms" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "capture_forms_select" ON "public"."capture_forms" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "channel_accounts_admin_write" ON "public"."channel_accounts" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "channel_accounts_select" ON "public"."channel_accounts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "channel_dist_admin_all" ON "public"."channel_distribution_configs" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "channel_dist_read" ON "public"."channel_distribution_configs" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."companies" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."contact_group_members" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "group_members_via_group" ON "public"."contact_group_members" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM contact_groups g
  WHERE g.id = contact_group_members.group_id AND g.org_id = (( SELECT current_org_id() AS current_org_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM contact_groups g
  WHERE g.id = contact_group_members.group_id AND g.org_id = (( SELECT current_org_id() AS current_org_id)))));

CREATE POLICY "org_members_all" ON "public"."contact_groups" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "contact_merges_org" ON "public"."contact_merges" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."contact_tags" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "contact_tags_via_contact" ON "public"."contact_tags" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM contacts c
  WHERE c.id = contact_tags.contact_id AND c.org_id = (( SELECT current_org_id() AS current_org_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM contacts c
  WHERE c.id = contact_tags.contact_id AND c.org_id = (( SELECT current_org_id() AS current_org_id)))));

CREATE POLICY "carteira" ON "public"."contacts" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (owner_id = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR owner_id IS NULL AND ( SELECT ve_sem_responsavel() AS ve_sem_responsavel) OR (id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."contacts" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "imports_admin" ON "public"."conversation_imports" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "carteira" ON "public"."conversation_messages" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (conversation_id IN ( SELECT conversas_que_vejo() AS conversas_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."conversation_messages" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."conversations" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (assigned_to = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR assigned_to IS NULL AND contact_id IS NULL AND ( SELECT ve_sem_responsavel() AS ve_sem_responsavel));

CREATE POLICY "org_members_all" ON "public"."conversations" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "convites_admin_le" ON "public"."convites" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "crm_connections_admin_delete" ON "public"."crm_connections" AS PERMISSIVE FOR DELETE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "crm_connections_admin_insert" ON "public"."crm_connections" AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "crm_connections_admin_update" ON "public"."crm_connections" AS PERMISSIVE FOR UPDATE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "crm_connections_read" ON "public"."crm_connections" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."custom_field_definitions" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."deal_products" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (deal_id IN ( SELECT negocios_que_vejo() AS negocios_que_vejo)));

CREATE POLICY "deal_products_via_deal" ON "public"."deal_products" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM deals d
  WHERE d.id = deal_products.deal_id AND d.org_id = (( SELECT current_org_id() AS current_org_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM deals d
  WHERE d.id = deal_products.deal_id AND d.org_id = (( SELECT current_org_id() AS current_org_id)))));

CREATE POLICY "carteira" ON "public"."deal_tags" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (deal_id IN ( SELECT negocios_que_vejo() AS negocios_que_vejo)));

CREATE POLICY "deal_tags_via_deal" ON "public"."deal_tags" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM deals d
  WHERE d.id = deal_tags.deal_id AND d.org_id = (( SELECT current_org_id() AS current_org_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM deals d
  WHERE d.id = deal_tags.deal_id AND d.org_id = (( SELECT current_org_id() AS current_org_id)))));

CREATE POLICY "carteira" ON "public"."deals" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (owner_id = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR owner_id IS NULL AND contact_id IS NULL AND ( SELECT ve_sem_responsavel() AS ve_sem_responsavel));

CREATE POLICY "org_members_all" ON "public"."deals" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "own_email_connection" ON "public"."email_connections" AS PERMISSIVE FOR ALL TO "authenticated" USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."email_sequence_enrollments" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."email_sequence_enrollments" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."email_sequence_steps" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."email_sequences" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "email_settings_admin_delete" ON "public"."email_settings" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "email_settings_admin_insert" ON "public"."email_settings" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "email_settings_admin_update" ON "public"."email_settings" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "email_settings_select" ON "public"."email_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."email_templates" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."emails" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (user_id = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR (deal_id IN ( SELECT negocios_que_vejo() AS negocios_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."emails" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "erp_config_admin" ON "public"."erp_integration_configs" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "erp_logs_admin" ON "public"."erp_webhook_logs" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "org_admins_all" ON "public"."evolution_configs" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Admin da org altera ferramentas" ON "public"."ferramentas_da_empresa" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "Admin da org apaga ferramentas" ON "public"."ferramentas_da_empresa" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "Admin da org cadastra ferramentas" ON "public"."ferramentas_da_empresa" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "Membros da org veem as ferramentas" ON "public"."ferramentas_da_empresa" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."followup_configs" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."followup_executions" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (conversation_id IN ( SELECT conversas_que_vejo() AS conversas_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."followup_executions" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."followup_steps" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "own_google_token" ON "public"."google_oauth_tokens" AS PERMISSIVE FOR ALL TO "authenticated" USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "carteira" ON "public"."import_rows" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (import_id IN ( SELECT i.id
   FROM imports i
  WHERE i.created_by = auth.uid())));

CREATE POLICY "import_rows_org" ON "public"."import_rows" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "imports_admin_delete" ON "public"."imports" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "imports_admin_insert" ON "public"."imports" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "imports_admin_update" ON "public"."imports" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "imports_select" ON "public"."imports" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_admins_all" ON "public"."integration_configs" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "sandbox_captures_admin_delete" ON "public"."integration_sandbox_captures" AS PERMISSIVE FOR DELETE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "sandbox_captures_admin_select" ON "public"."integration_sandbox_captures" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "sandbox_sessions_admin" ON "public"."integration_sandbox_sessions" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "knowledge_chunks_org" ON "public"."knowledge_chunks" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "knowledge_documents_admin_delete" ON "public"."knowledge_documents" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "knowledge_documents_admin_insert" ON "public"."knowledge_documents" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "knowledge_documents_admin_update" ON "public"."knowledge_documents" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "knowledge_documents_select" ON "public"."knowledge_documents" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "knowledge_facts_admin_delete" ON "public"."knowledge_facts" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "knowledge_facts_admin_insert" ON "public"."knowledge_facts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "knowledge_facts_admin_update" ON "public"."knowledge_facts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "knowledge_facts_select" ON "public"."knowledge_facts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."lead_score_history" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."lead_score_history" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."lead_scoring_rules" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "library_templates_read" ON "public"."library_templates" AS PERMISSIVE FOR SELECT TO "authenticated" USING (is_active = true);

CREATE POLICY "org_members_all" ON "public"."loss_reasons" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_admins_write" ON "public"."messaging_config" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "org_members_select" ON "public"."messaging_config" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_admins_all" ON "public"."meta_configs" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "notification_deliveries_own" ON "public"."notification_deliveries" AS PERMISSIVE FOR SELECT TO PUBLIC USING (auth.uid() = user_id);

CREATE POLICY "own_notification_prefs" ON "public"."notification_preferences" AS PERMISSIVE FOR ALL TO "authenticated" USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "notification_templates_org" ON "public"."notification_templates" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "own_notifications" ON "public"."notifications" AS PERMISSIVE FOR ALL TO "authenticated" USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid() AND org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "nps_configs_org" ON "public"."nps_configs" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."nps_responses" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR (conversation_id IN ( SELECT conversas_que_vejo() AS conversas_que_vejo)));

CREATE POLICY "nps_responses_org" ON "public"."nps_responses" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "Users manage own onboarding" ON "public"."onboarding_progress" AS PERMISSIVE FOR ALL TO PUBLIC USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "org_admins_update" ON "public"."organizations" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "org_members_read" ON "public"."organizations" AS PERMISSIVE FOR SELECT TO "authenticated" USING (id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "phone_numbers_admin" ON "public"."phone_numbers" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "phone_numbers_read" ON "public"."phone_numbers" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."pipeline_stages" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."pipelines" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_members_all" ON "public"."products" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "Admins read all profiles" ON "public"."profiles" AS PERMISSIVE FOR SELECT TO PUBLIC USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Admins update all profiles" ON "public"."profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Equipe ve os colegas" ON "public"."profiles" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "Users insert own pending profile" ON "public"."profiles" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (auth.uid() = id AND is_approved = false AND org_id IS NULL AND crm_role IS NULL AND manager_id IS NULL);

CREATE POLICY "Users read own profile" ON "public"."profiles" AS PERMISSIVE FOR SELECT TO PUBLIC USING (auth.uid() = id);

CREATE POLICY "Users update own profile" ON "public"."profiles" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY "Admins insert config" ON "public"."project_config" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Admins read config" ON "public"."project_config" AS PERMISSIVE FOR SELECT TO PUBLIC USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Admins update config" ON "public"."project_config" AS PERMISSIVE FOR UPDATE TO PUBLIC USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "quick_replies_org" ON "public"."quick_replies" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."sales_goals" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR user_id IS NULL OR (user_id = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])));

CREATE POLICY "meta_da_empresa_criar" ON "public"."sales_goals" AS RESTRICTIVE FOR INSERT TO "authenticated" WITH CHECK (user_id IS NOT NULL OR ( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR NOT ( SELECT sou_vendedor() AS sou_vendedor));

CREATE POLICY "meta_da_empresa_excluir" ON "public"."sales_goals" AS RESTRICTIVE FOR DELETE TO "authenticated" USING (user_id IS NOT NULL OR ( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR NOT ( SELECT sou_vendedor() AS sou_vendedor));

CREATE POLICY "meta_da_empresa_mudar" ON "public"."sales_goals" AS RESTRICTIVE FOR UPDATE TO "authenticated" USING (user_id IS NOT NULL OR ( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR NOT ( SELECT sou_vendedor() AS sou_vendedor));

CREATE POLICY "org_members_all" ON "public"."sales_goals" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."scheduled_messages" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (created_by = ANY ((( SELECT equipe_que_vejo() AS equipe_que_vejo))::uuid[])) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "scheduled_messages_org" ON "public"."scheduled_messages" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "scheduling_policies_admin" ON "public"."scheduling_policies" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "scheduling_policies_read" ON "public"."scheduling_policies" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "setup_progress_own_org" ON "public"."setup_progress" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "sla_configs_org" ON "public"."sla_configs" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "chave do painel: administrador vê" ON "public"."subido_feed_settings" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "org_members_all" ON "public"."tags" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "team_members_via_team" ON "public"."team_members" AS PERMISSIVE FOR ALL TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM teams t
  WHERE t.id = team_members.team_id AND t.org_id = (( SELECT current_org_id() AS current_org_id))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM teams t
  WHERE t.id = team_members.team_id AND t.org_id = (( SELECT current_org_id() AS current_org_id)))));

CREATE POLICY "org_members_all" ON "public"."teams" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."tracking_events" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."tracking_events" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."unanswered_questions" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)) OR (conversation_id IN ( SELECT conversas_que_vejo() AS conversas_que_vejo)));

CREATE POLICY "unanswered_questions_admin_delete" ON "public"."unanswered_questions" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "unanswered_questions_admin_insert" ON "public"."unanswered_questions" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_admin(org_id));

CREATE POLICY "unanswered_questions_admin_update" ON "public"."unanswered_questions" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_admin(org_id)) WITH CHECK (org_admin(org_id));

CREATE POLICY "unanswered_questions_select" ON "public"."unanswered_questions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "Admins manage roles" ON "public"."user_roles" AS PERMISSIVE FOR ALL TO PUBLIC USING (( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Users read own role" ON "public"."user_roles" AS PERMISSIVE FOR SELECT TO PUBLIC USING (auth.uid() = user_id);

CREATE POLICY "voice_agents_admin" ON "public"."voice_agents" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "voice_agents_read" ON "public"."voice_agents" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "carteira" ON "public"."voice_campaign_contacts" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (contact_id IN ( SELECT contatos_que_vejo() AS contatos_que_vejo)));

CREATE POLICY "voice_campaign_contacts_admin_delete" ON "public"."voice_campaign_contacts" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "voice_campaign_contacts_admin_insert" ON "public"."voice_campaign_contacts" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "voice_campaign_contacts_admin_update" ON "public"."voice_campaign_contacts" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "voice_campaign_contacts_select" ON "public"."voice_campaign_contacts" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "voice_campaigns_admin_delete" ON "public"."voice_campaigns" AS PERMISSIVE FOR DELETE TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "voice_campaigns_admin_insert" ON "public"."voice_campaigns" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "voice_campaigns_admin_update" ON "public"."voice_campaigns" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "voice_campaigns_select" ON "public"."voice_campaigns" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "webhook_deliveries_admin_delete" ON "public"."webhook_deliveries" AS PERMISSIVE FOR DELETE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "webhook_deliveries_admin_select" ON "public"."webhook_deliveries" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "webhook_endpoints_admin" ON "public"."webhook_endpoints" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "webhook_keys_admin_delete" ON "public"."webhook_inbound_keys" AS PERMISSIVE FOR DELETE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "webhook_keys_admin_select" ON "public"."webhook_inbound_keys" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "webhook_keys_admin_update" ON "public"."webhook_inbound_keys" AS PERMISSIVE FOR UPDATE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "webhook_inbound_logs_admin_delete" ON "public"."webhook_inbound_logs" AS PERMISSIVE FOR DELETE TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "webhook_inbound_logs_admin_select" ON "public"."webhook_inbound_logs" AS PERMISSIVE FOR SELECT TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

CREATE POLICY "Admin da org vê as versões das receitas" ON "public"."webhook_recipe_versions" AS PERMISSIVE FOR SELECT TO "authenticated" USING (org_admin(org_id));

CREATE POLICY "carteira" ON "public"."whatsapp_inbound_queue" AS RESTRICTIVE FOR ALL TO "authenticated" USING (( SELECT ve_a_empresa_toda() AS ve_a_empresa_toda) OR (conversation_id IN ( SELECT conversas_que_vejo() AS conversas_que_vejo)));

CREATE POLICY "org_members_all" ON "public"."whatsapp_inbound_queue" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "whatsapp_template_drafts_org" ON "public"."whatsapp_template_drafts" AS PERMISSIVE FOR ALL TO PUBLIC USING (org_id = (( SELECT current_org_id() AS current_org_id))) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)));

CREATE POLICY "org_admins_all" ON "public"."zernio_configs" AS PERMISSIVE FOR ALL TO "authenticated" USING (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role)) WITH CHECK (org_id = (( SELECT current_org_id() AS current_org_id)) AND ( SELECT has_role(auth.uid(), 'admin'::app_role) AS has_role));

DROP POLICY IF EXISTS "Avatars são publicamente acessíveis" ON "storage"."objects";

CREATE POLICY "Avatars são publicamente acessíveis" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO PUBLIC USING (bucket_id = 'avatars'::text);

DROP POLICY IF EXISTS "Usuários podem atualizar o próprio avatar" ON "storage"."objects";

CREATE POLICY "Usuários podem atualizar o próprio avatar" ON "storage"."objects" AS PERMISSIVE FOR UPDATE TO "authenticated" USING (bucket_id = 'avatars'::text AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'avatars'::text AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Usuários podem enviar o próprio avatar" ON "storage"."objects";

CREATE POLICY "Usuários podem enviar o próprio avatar" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (bucket_id = 'avatars'::text AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "Usuários podem remover o próprio avatar" ON "storage"."objects";

CREATE POLICY "Usuários podem remover o próprio avatar" ON "storage"."objects" AS PERMISSIVE FOR DELETE TO "authenticated" USING (bucket_id = 'avatars'::text AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "voice_recordings_org_read" ON "storage"."objects";

CREATE POLICY "voice_recordings_org_read" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO "authenticated" USING (bucket_id = 'voice-recordings'::text AND user_belongs_to_org((storage.foldername(name))[1]::uuid));

DROP POLICY IF EXISTS "whatsapp_media_admin_delete" ON "storage"."objects";

CREATE POLICY "whatsapp_media_admin_delete" ON "storage"."objects" AS PERMISSIVE FOR DELETE TO "authenticated" USING (bucket_id = 'whatsapp-media'::text AND (storage.foldername(name))[1] = current_org_id()::text AND has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "whatsapp_media_org_read" ON "storage"."objects";

CREATE POLICY "whatsapp_media_org_read" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO "authenticated" USING (bucket_id = 'whatsapp-media'::text AND (storage.foldername(name))[1] = current_org_id()::text);

DROP POLICY IF EXISTS "whatsapp_media_org_write" ON "storage"."objects";

CREATE POLICY "whatsapp_media_org_write" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO "authenticated" WITH CHECK (bucket_id = 'whatsapp-media'::text AND (storage.foldername(name))[1] = current_org_id()::text);

CREATE TRIGGER conferir_vinculos_da_carteira BEFORE INSERT OR UPDATE OF contact_id, deal_id ON activities FOR EACH ROW EXECUTE FUNCTION conferir_vinculos_da_carteira();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON activities FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_alteracao BEFORE UPDATE ON activities FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION marcar_alteracao();

CREATE TRIGGER trg_erp_activity_created AFTER INSERT ON activities FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION erp_on_activity_created();

CREATE TRIGGER trg_notify_task_assigned AFTER INSERT OR UPDATE ON activities FOR EACH ROW EXECUTE FUNCTION tg_notify_task_assigned();

CREATE TRIGGER trg_webhook_activity AFTER INSERT ON activities FOR EACH ROW EXECUTE FUNCTION webhook_on_activity();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON agent_action_runs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON ai_knowledge_faqs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER so_admin_muda_conhecimento BEFORE INSERT OR DELETE OR UPDATE ON ai_knowledge_faqs FOR EACH ROW EXECUTE FUNCTION so_admin_muda_conhecimento();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON ai_knowledge_objections FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER so_admin_muda_conhecimento BEFORE INSERT OR DELETE OR UPDATE ON ai_knowledge_objections FOR EACH ROW EXECUTE FUNCTION so_admin_muda_conhecimento();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON ai_messaging_config FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON ai_prompt_versions FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON ai_source_profiles FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON api_keys FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON api_keys_registry FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON api_rate_limits FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON api_request_logs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER conferir_vinculos_da_carteira BEFORE INSERT OR UPDATE OF contact_id, deal_id, conversation_id ON appointments FOR EACH ROW EXECUTE FUNCTION conferir_vinculos_da_carteira();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON appointments FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_alteracao BEFORE UPDATE ON appointments FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION marcar_alteracao();

CREATE TRIGGER pontuar_reuniao_marcada AFTER INSERT ON appointments FOR EACH ROW WHEN (new.contact_id IS NOT NULL AND (new.status = ANY (ARRAY['scheduled'::text, 'confirmed'::text]))) EXECUTE FUNCTION pontuar_contato('meeting_booked');

CREATE TRIGGER reuniao_remarcada BEFORE UPDATE OF starts_at ON appointments FOR EACH ROW WHEN (old.starts_at IS DISTINCT FROM new.starts_at) EXECUTE FUNCTION reuniao_remarcada();

CREATE TRIGGER tg_appointment_activity BEFORE INSERT OR UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION tg_appointment_activity();

CREATE TRIGGER tg_appointment_eventos AFTER INSERT OR UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION tg_appointment_eventos();

CREATE TRIGGER assistente_conversas_teto AFTER INSERT ON assistente_conversas FOR EACH ROW EXECUTE FUNCTION tg_assistente_conversas_teto();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON assistente_conversas FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON assistente_propostas FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON assistente_uso FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON audit_logs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON automation_logs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON automations FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON calendar_integrations FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON calendar_oauth_states FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER conferir_vinculos_da_carteira BEFORE INSERT OR UPDATE OF contact_id, deal_id ON calls FOR EACH ROW EXECUTE FUNCTION conferir_vinculos_da_carteira();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON calls FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_alteracao BEFORE UPDATE ON calls FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION marcar_alteracao();

CREATE TRIGGER tg_call_activity BEFORE UPDATE ON calls FOR EACH ROW EXECUTE FUNCTION tg_call_activity();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON campaign_recipients FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON campaigns FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON capture_forms FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER estado_do_canal_so_do_servidor BEFORE INSERT OR UPDATE ON channel_accounts FOR EACH ROW EXECUTE FUNCTION estado_do_canal_so_do_servidor();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON channel_accounts FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER tg_channel_accounts_touch BEFORE UPDATE ON channel_accounts FOR EACH ROW EXECUTE FUNCTION channel_accounts_touch();

CREATE TRIGGER tg_conta_canal_config_mesma_org BEFORE INSERT OR UPDATE OF evolution_config_id, meta_config_id, org_id ON channel_accounts FOR EACH ROW EXECUTE FUNCTION conta_canal_config_mesma_org();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON channel_distribution_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON companies FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_alteracao BEFORE UPDATE ON companies FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION marcar_alteracao();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON conexao_oauth_estados FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON contact_group_members FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON contact_groups FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON contact_merges FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON contact_tags FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER trg_enqueue_tag_added AFTER INSERT ON contact_tags FOR EACH ROW EXECUTE FUNCTION tg_enqueue_tag_added();

CREATE TRIGGER conferir_troca_de_responsavel BEFORE UPDATE OF owner_id ON contacts FOR EACH ROW EXECUTE FUNCTION conferir_troca_de_responsavel('owner_id');

CREATE TRIGGER definir_responsavel_do_contato BEFORE INSERT ON contacts FOR EACH ROW EXECUTE FUNCTION definir_responsavel_do_contato();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON contacts FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER levar_o_que_e_do_cliente AFTER UPDATE OF owner_id ON contacts FOR EACH ROW WHEN (new.owner_id IS DISTINCT FROM old.owner_id) EXECUTE FUNCTION levar_o_que_e_do_cliente();

CREATE TRIGGER marcar_alteracao BEFORE UPDATE ON contacts FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION marcar_alteracao();

CREATE TRIGGER trg_enqueue_contact_created AFTER INSERT ON contacts FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION tg_enqueue_contact_created();

CREATE TRIGGER trg_erp_contact_change AFTER INSERT OR UPDATE ON contacts FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION erp_on_contact_change();

CREATE TRIGGER trg_notify_contact_assigned AFTER INSERT OR UPDATE OF owner_id ON contacts FOR EACH ROW EXECUTE FUNCTION tg_notify_contact_assigned();

CREATE TRIGGER trg_notify_new_lead AFTER INSERT ON contacts FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION tg_notify_new_lead();

CREATE TRIGGER trg_webhook_contact AFTER INSERT OR UPDATE ON contacts FOR EACH ROW EXECUTE FUNCTION webhook_on_contact();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON conversation_imports FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER conversa_fica_com_quem_responde AFTER INSERT ON conversation_messages FOR EACH ROW WHEN (new.direction = 'outbound'::text AND new.sent_by IS NOT NULL AND NOT COALESCE(new.is_internal_note, false) AND new.scheduled_message_id IS NULL) EXECUTE FUNCTION conversa_fica_com_quem_responde();

CREATE TRIGGER encerrar_followup_na_resposta AFTER INSERT ON conversation_messages FOR EACH ROW WHEN (new.direction = 'inbound'::text AND NOT COALESCE(new.is_internal_note, false)) EXECUTE FUNCTION encerrar_followup_na_resposta();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON conversation_messages FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_quem_espera AFTER INSERT ON conversation_messages FOR EACH ROW WHEN (NOT COALESCE(new.is_internal_note, false) AND (COALESCE(new.origem, ''::text) <> ALL (ARRAY['campanha'::text, 'lembrete'::text, 'automacao'::text]))) EXECUTE FUNCTION marcar_quem_espera();

CREATE TRIGGER marcar_quem_espera_na_falha AFTER UPDATE OF status ON conversation_messages FOR EACH ROW WHEN (new.direction = 'outbound'::text AND NOT COALESCE(new.is_internal_note, false) AND (COALESCE(new.origem, ''::text) <> ALL (ARRAY['campanha'::text, 'lembrete'::text, 'automacao'::text])) AND (old.status = 'failed'::text) IS DISTINCT FROM (new.status = 'failed'::text)) EXECUTE FUNCTION marcar_quem_espera();

CREATE TRIGGER on_message_record_first_response AFTER INSERT ON conversation_messages FOR EACH ROW EXECUTE FUNCTION record_first_response();

CREATE TRIGGER on_message_record_first_response_no_reenvio AFTER UPDATE OF status ON conversation_messages FOR EACH ROW WHEN (old.status = 'failed'::text AND new.status IS DISTINCT FROM 'failed'::text) EXECUTE FUNCTION record_first_response();

CREATE TRIGGER trazer_disparo_para_a_conversa AFTER INSERT ON conversation_messages FOR EACH ROW WHEN (new.direction = 'inbound'::text AND NOT COALESCE(new.is_internal_note, false)) EXECUTE FUNCTION trazer_disparo_para_a_conversa();

CREATE TRIGGER trg_capture_nps_response AFTER INSERT ON conversation_messages FOR EACH ROW EXECUTE FUNCTION capture_nps_response();

CREATE TRIGGER trg_enqueue_message_received AFTER INSERT ON conversation_messages FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION tg_enqueue_message_received();

CREATE TRIGGER trg_move_deal_on_reply AFTER INSERT ON conversation_messages FOR EACH ROW EXECUTE FUNCTION move_deal_on_reply();

CREATE TRIGGER trg_webhook_message AFTER INSERT ON conversation_messages FOR EACH ROW EXECUTE FUNCTION webhook_on_message();

CREATE TRIGGER trg_webhook_message_no_reenvio AFTER UPDATE OF status ON conversation_messages FOR EACH ROW WHEN (new.direction = 'outbound'::text AND old.status = 'failed'::text AND new.status IS DISTINCT FROM 'failed'::text) EXECUTE FUNCTION webhook_on_message();

CREATE TRIGGER cliente_fica_com_quem_atende AFTER INSERT OR UPDATE OF assigned_to, contact_id ON conversations FOR EACH ROW EXECUTE FUNCTION cliente_fica_com_quem_atende('assigned_to');

CREATE TRIGGER conferir_troca_de_responsavel BEFORE UPDATE OF assigned_to ON conversations FOR EACH ROW EXECUTE FUNCTION conferir_troca_de_responsavel('assigned_to');

CREATE TRIGGER conferir_vinculos_da_carteira BEFORE INSERT OR UPDATE OF contact_id, deal_id ON conversations FOR EACH ROW EXECUTE FUNCTION conferir_vinculos_da_carteira();

CREATE TRIGGER conversa_com_o_responsavel BEFORE INSERT ON conversations FOR EACH ROW EXECUTE FUNCTION conversa_com_o_responsavel();

CREATE TRIGGER distribuir_conversa_nova AFTER INSERT ON conversations FOR EACH ROW WHEN (new.assigned_to IS NULL AND COALESCE(new.unread_count, 0) > 0 AND new.import_id IS NULL) EXECUTE FUNCTION distribuir_conversa_que_chegou();

CREATE TRIGGER distribuir_conversa_que_chegou AFTER UPDATE OF unread_count ON conversations FOR EACH ROW WHEN (new.assigned_to IS NULL AND COALESCE(new.unread_count, 0) > COALESCE(old.unread_count, 0)) EXECUTE FUNCTION distribuir_conversa_que_chegou();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON conversations FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_alteracao BEFORE UPDATE ON conversations FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION marcar_alteracao();

CREATE TRIGGER marcar_inicio_da_ia BEFORE INSERT OR UPDATE OF status ON conversations FOR EACH ROW EXECUTE FUNCTION marcar_inicio_da_ia();

CREATE TRIGGER on_conversation_assigned_notify_capacity AFTER INSERT OR UPDATE OF assigned_to ON conversations FOR EACH ROW EXECUTE FUNCTION notify_agent_at_capacity();

CREATE TRIGGER on_conversation_created_notify_unassigned AFTER INSERT ON conversations FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION notify_unassigned_conversation();

CREATE TRIGGER on_conversation_status_record_resolution BEFORE UPDATE OF status ON conversations FOR EACH ROW EXECUTE FUNCTION record_conversation_resolution();

CREATE TRIGGER tg_conversa_conta_mesma_org BEFORE INSERT OR UPDATE OF channel_account_id, org_id ON conversations FOR EACH ROW EXECUTE FUNCTION conversa_conta_mesma_org();

CREATE TRIGGER trg_negocio_herda_atendente AFTER INSERT OR UPDATE OF assigned_to, deal_id ON conversations FOR EACH ROW EXECUTE FUNCTION negocio_herda_atendente();

CREATE TRIGGER trg_notify_conversation_assigned AFTER INSERT OR UPDATE OF assigned_to ON conversations FOR EACH ROW EXECUTE FUNCTION tg_notify_conversation_assigned();

CREATE TRIGGER trg_notify_human_takeover AFTER UPDATE ON conversations FOR EACH ROW EXECUTE FUNCTION tg_notify_human_takeover();

CREATE TRIGGER trg_webhook_conversation AFTER INSERT OR UPDATE OF status ON conversations FOR EACH ROW EXECUTE FUNCTION webhook_on_conversation();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON convites FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON crm_connections FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER tg_crm_connections_segredo BEFORE DELETE ON crm_connections FOR EACH ROW EXECUTE FUNCTION apagar_segredo_conexao_crm();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON crm_oauth_states FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON custom_field_definitions FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON deal_products FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON deal_tags FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER cliente_fica_com_quem_vende AFTER INSERT OR UPDATE OF owner_id, contact_id ON deals FOR EACH ROW WHEN (new.status = 'open'::deal_status) EXECUTE FUNCTION cliente_fica_com_quem_atende('owner_id');

CREATE TRIGGER conferir_troca_de_responsavel BEFORE UPDATE OF owner_id ON deals FOR EACH ROW EXECUTE FUNCTION conferir_troca_de_responsavel('owner_id');

CREATE TRIGGER conferir_vinculos_da_carteira BEFORE INSERT OR UPDATE OF contact_id ON deals FOR EACH ROW EXECUTE FUNCTION conferir_vinculos_da_carteira();

CREATE TRIGGER definir_responsavel_do_negocio BEFORE INSERT ON deals FOR EACH ROW EXECUTE FUNCTION definir_responsavel_do_negocio();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON deals FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_alteracao BEFORE UPDATE ON deals FOR EACH ROW WHEN (old.* IS DISTINCT FROM new.*) EXECUTE FUNCTION marcar_alteracao();

CREATE TRIGGER negocio_leva_a_origem BEFORE INSERT OR UPDATE OF contact_id ON deals FOR EACH ROW WHEN (new.contact_id IS NOT NULL AND new.is_demo IS NOT TRUE) EXECUTE FUNCTION negocio_leva_a_origem();

CREATE TRIGGER pontuar_negocio_criado AFTER INSERT ON deals FOR EACH ROW WHEN (new.contact_id IS NOT NULL AND new.is_demo IS NOT TRUE AND new.import_id IS NULL) EXECUTE FUNCTION pontuar_contato('deal_created');

CREATE TRIGGER trg_adjust_product_stock AFTER UPDATE OF status ON deals FOR EACH ROW EXECUTE FUNCTION adjust_product_stock();

CREATE TRIGGER trg_deal_closed_at BEFORE INSERT OR UPDATE OF status, closed_at ON deals FOR EACH ROW EXECUTE FUNCTION tg_deal_closed_at();

CREATE TRIGGER trg_enqueue_deal_closed AFTER UPDATE OF status ON deals FOR EACH ROW WHEN ((new.status = ANY (ARRAY['won'::deal_status, 'lost'::deal_status])) AND new.status IS DISTINCT FROM old.status) EXECUTE FUNCTION tg_enqueue_deal_closed();

CREATE TRIGGER trg_enqueue_deal_stage_changed AFTER UPDATE ON deals FOR EACH ROW EXECUTE FUNCTION tg_enqueue_deal_stage_changed();

CREATE TRIGGER trg_erp_deal_status AFTER UPDATE OF status ON deals FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION erp_on_deal_status();

CREATE TRIGGER trg_log_deal_change AFTER UPDATE OF stage_id, status ON deals FOR EACH ROW EXECUTE FUNCTION tg_log_deal_change();

CREATE TRIGGER trg_notify_deal_assigned AFTER INSERT OR UPDATE OF owner_id ON deals FOR EACH ROW EXECUTE FUNCTION tg_notify_deal_assigned();

CREATE TRIGGER trg_notify_deal_status AFTER UPDATE ON deals FOR EACH ROW EXECUTE FUNCTION tg_notify_deal_status();

CREATE TRIGGER trg_schedule_stage_message AFTER INSERT OR UPDATE OF stage_id ON deals FOR EACH ROW WHEN (new.is_demo IS NOT TRUE) EXECUTE FUNCTION schedule_stage_message();

CREATE TRIGGER trg_webhook_deal AFTER INSERT OR UPDATE ON deals FOR EACH ROW EXECUTE FUNCTION webhook_on_deal();

CREATE TRIGGER trg_webhook_deal_assigned AFTER UPDATE OF owner_id ON deals FOR EACH ROW EXECUTE FUNCTION webhook_on_deal_assigned();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON email_connections FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON email_sequence_enrollments FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON email_sequence_steps FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON email_sequences FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON email_settings FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON email_templates FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER conferir_vinculos_da_carteira BEFORE INSERT OR UPDATE OF contact_id, deal_id ON emails FOR EACH ROW EXECUTE FUNCTION conferir_vinculos_da_carteira();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON emails FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON envios_do_crm FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON erp_integration_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON erp_webhook_logs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON evolution_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER tg_evolution_configs_conta AFTER INSERT OR UPDATE OF is_active, status ON evolution_configs FOR EACH ROW EXECUTE FUNCTION sincronizar_conta_evolution();

CREATE TRIGGER ferramentas_da_empresa_antes_de_gravar BEFORE INSERT OR UPDATE ON ferramentas_da_empresa FOR EACH ROW EXECUTE FUNCTION ferramentas_da_empresa_antes_de_gravar();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON ferramentas_da_empresa FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON followup_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_ativacao BEFORE INSERT OR UPDATE ON followup_configs FOR EACH ROW EXECUTE FUNCTION marcar_ativacao();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON followup_executions FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON followup_steps FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON google_oauth_tokens FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON import_rows FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON imports FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER trg_import_concluida AFTER UPDATE OF status ON imports FOR EACH ROW EXECUTE FUNCTION tg_import_concluida();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON integration_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON integration_sandbox_captures FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON integration_sandbox_sessions FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON knowledge_chunks FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER so_admin_muda_conhecimento BEFORE INSERT OR DELETE OR UPDATE ON knowledge_chunks FOR EACH ROW EXECUTE FUNCTION so_admin_muda_conhecimento();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON knowledge_documents FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER so_admin_muda_conhecimento BEFORE INSERT OR DELETE OR UPDATE ON knowledge_documents FOR EACH ROW EXECUTE FUNCTION so_admin_muda_conhecimento();

CREATE TRIGGER tg_knowledge_documents_status BEFORE UPDATE OF status ON knowledge_documents FOR EACH ROW EXECUTE FUNCTION tg_knowledge_documents_status();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON knowledge_facts FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER so_admin_muda_conhecimento BEFORE INSERT OR DELETE OR UPDATE ON knowledge_facts FOR EACH ROW EXECUTE FUNCTION so_admin_muda_conhecimento();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON lead_score_history FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON lead_scoring_rules FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON library_templates FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON loss_reasons FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON messaging_config FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON meta_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER tg_meta_configs_conta AFTER INSERT OR UPDATE OF is_active, access_token ON meta_configs FOR EACH ROW EXECUTE FUNCTION sincronizar_conta_meta();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON notification_deliveries FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON notification_preferences FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON notification_templates FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON notifications FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON nps_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER marcar_ativacao BEFORE INSERT OR UPDATE ON nps_configs FOR EACH ROW EXECUTE FUNCTION marcar_ativacao();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON nps_responses FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER trg_webhook_nps AFTER INSERT OR UPDATE OF score ON nps_responses FOR EACH ROW EXECUTE FUNCTION webhook_on_nps();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON onboarding_progress FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON organizations FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER on_org_created_seed_scoring_rules AFTER INSERT ON organizations FOR EACH ROW EXECUTE FUNCTION seed_default_scoring_rules();

CREATE TRIGGER on_organization_created_seed_pipeline AFTER INSERT ON organizations FOR EACH ROW EXECUTE FUNCTION seed_default_pipeline();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON pedidos_de_token FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON phone_numbers FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON pipeline_stages FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER trg_etapa_com_negocio BEFORE DELETE ON pipeline_stages FOR EACH ROW EXECUTE FUNCTION tg_etapa_com_negocio();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON pipelines FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON products FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER conferir_dominio_do_cadastro BEFORE INSERT ON profiles FOR EACH ROW EXECUTE FUNCTION conferir_dominio_do_cadastro();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON profiles FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER on_profile_created_assign_org AFTER INSERT ON profiles FOR EACH ROW EXECUTE FUNCTION assign_default_org();

CREATE TRIGGER profiles_prevent_privilege_escalation BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION prevent_profile_privilege_escalation();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON project_config FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON quick_replies FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON rodizio_de_leads_vez FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON sales_goals FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER trg_sales_goal_periodo BEFORE INSERT OR UPDATE ON sales_goals FOR EACH ROW EXECUTE FUNCTION tg_sales_goal_periodo();

CREATE TRIGGER avisar_agendada_que_falhou AFTER UPDATE OF status ON scheduled_messages FOR EACH ROW WHEN (new.status = 'failed'::text AND old.status IS DISTINCT FROM 'failed'::text) EXECUTE FUNCTION avisar_agendada_que_falhou();

CREATE TRIGGER conferir_vinculos_da_carteira BEFORE INSERT OR UPDATE OF contact_id, deal_id, conversation_id ON scheduled_messages FOR EACH ROW EXECUTE FUNCTION conferir_vinculos_da_carteira();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON scheduled_messages FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON scheduling_policies FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON setup_progress FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON sla_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON subido_feed_settings FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON tags FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON team_members FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON teams FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON tracking_events FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER pontuar_formulario_enviado AFTER INSERT ON tracking_events FOR EACH ROW WHEN (new.contact_id IS NOT NULL AND new.event_type = 'form_submitted'::text) EXECUTE FUNCTION pontuar_contato('form_submitted');

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON unanswered_questions FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON user_roles FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON voice_agents FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON voice_campaign_contacts FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON voice_campaigns FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON webhook_deliveries FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON webhook_endpoints FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON webhook_inbound_keys FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON webhook_inbound_logs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON webhook_recipe_versions FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON whatsapp_inbound_queue FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON whatsapp_template_drafts FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

CREATE TRIGGER flowcrm_trava_escrita BEFORE INSERT OR DELETE OR UPDATE OR TRUNCATE ON zernio_configs FOR EACH STATEMENT EXECUTE FUNCTION _flowcrm_travar_escrita();

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES ('avatars','avatars',true,5242880,ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']::text[]) ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES ('voice-recordings','voice-recordings',false,52428800,ARRAY['audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm']::text[]) ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES ('whatsapp-media','whatsapp-media',false,104857600,NULL) ON CONFLICT (id) DO NOTHING;

