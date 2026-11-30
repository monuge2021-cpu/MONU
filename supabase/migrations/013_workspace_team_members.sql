-- Team directory and access assignments for each owner-managed workspace.
-- Only existing registered accounts can be added; this migration does not
-- create or email authentication accounts.
CREATE TABLE IF NOT EXISTS workspace_team_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workspace_owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'agent'
    CHECK (role IN ('admin', 'agent', 'campaign_manager', 'analyst', 'viewer')),
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(permissions) = 'array'),
  responsibilities TEXT NOT NULL DEFAULT '' CHECK (char_length(responsibilities) <= 2000),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_owner_id, member_user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_team_members_owner
  ON workspace_team_members(workspace_owner_id, status);
CREATE INDEX IF NOT EXISTS idx_workspace_team_members_member
  ON workspace_team_members(member_user_id);

ALTER TABLE workspace_team_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Workspace owners manage team members" ON workspace_team_members;
CREATE POLICY "Workspace owners manage team members" ON workspace_team_members
  FOR ALL
  USING (workspace_owner_id = auth.uid())
  WITH CHECK (workspace_owner_id = auth.uid());

DROP POLICY IF EXISTS "Team members can view own access" ON workspace_team_members;
CREATE POLICY "Team members can view own access" ON workspace_team_members
  FOR SELECT USING (member_user_id = auth.uid());

DROP TRIGGER IF EXISTS set_updated_at ON workspace_team_members;
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON workspace_team_members
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
