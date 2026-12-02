CREATE TABLE "account_identities" (
	"auth_user_id" uuid PRIMARY KEY NOT NULL,
	"data_owner_id" text NOT NULL,
	"previous_owner_id" text,
	"migrated_at" text,
	CONSTRAINT "account_identities_data_owner_id_unique" UNIQUE("data_owner_id"),
	CONSTRAINT "account_identities_previous_owner_id_unique" UNIQUE("previous_owner_id")
);
--> statement-breakpoint
CREATE TABLE "account_recovery_claims" (
	"email_digest" text PRIMARY KEY NOT NULL,
	"source_owner_id" text NOT NULL,
	"claimed_by" uuid,
	"claimed_at" text,
	CONSTRAINT "account_recovery_claims_source_owner_id_unique" UNIQUE("source_owner_id")
);
--> statement-breakpoint
REVOKE ALL ON TABLE account_identities, account_recovery_claims FROM PUBLIC;
ALTER TABLE account_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_recovery_claims ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- A request from an older deployment must never recreate a retired owner after cutover.
CREATE FUNCTION prevent_retired_account_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM account_identities WHERE previous_owner_id=NEW.user_id AND data_owner_id<>NEW.user_id) THEN
    RAISE EXCEPTION 'Account owner retired; reload the current application' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION prevent_retired_account_owner() FROM PUBLIC;
CREATE TRIGGER reject_retired_account_owner BEFORE INSERT OR UPDATE OF user_id ON user_states
FOR EACH ROW EXECUTE FUNCTION prevent_retired_account_owner();
